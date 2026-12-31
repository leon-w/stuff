#!/usr/bin/env python3
"""Installs the apps in this folder on the Apple TV, again and again.

Apps signed with a free Apple ID stop opening after 7 days. Every folder next to this
script with an Xcode project in it is an app, so new ones need no setup here.
"""

import json
import os
import plistlib
import re
import shutil
import subprocess
import sys
import tempfile
import termios
import threading
import time
import tty
from argparse import ArgumentParser
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CACHE = Path.home() / "Library/Caches/tvos-install"
PROFILES = Path.home() / "Library/Developer/Xcode/UserData/Provisioning Profiles"
# apps with less time left are chosen from the start
SOON = timedelta(days=2)


class Problem(Exception):
    """Something the user has to fix. The hint says how."""

    def __init__(self, message, hint=""):
        super().__init__(message)
        self.hint = hint


# --- Output

COLORS = {"bold": 1, "dim": 2, "red": 31, "green": 32, "yellow": 33, "cyan": 36}


def paint(text, *styles):
    if not sys.stdout.isatty() or "NO_COLOR" in os.environ:
        return text
    return "".join(f"\033[{COLORS[style]}m" for style in styles) + text + "\033[0m"


@contextmanager
def step(doing, done):
    """Shows a spinner while something runs and a check mark or a cross afterwards."""
    start = time.monotonic()
    stop = threading.Event()

    def spin():
        for index in range(10**9):
            seconds = int(time.monotonic() - start)
            print(f"\r  {paint('⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏'[index % 10], 'cyan')} {doing} {paint(f'{seconds} s', 'dim')}", end="", flush=True)
            if stop.wait(0.1):
                return

    spinner = threading.Thread(target=spin, daemon=True) if sys.stdout.isatty() else None
    if spinner:
        print("\033[?25l", end="")
        spinner.start()
    mark, text = paint("✗", "red"), doing
    try:
        yield
        mark, text = paint("✓", "green"), done
    finally:
        stop.set()
        if spinner:
            spinner.join()
            print("\r\033[K\033[?25h", end="")
        print(f"  {mark} {text} {paint(f'{time.monotonic() - start:.0f} s', 'dim')}")


def describe(expiry):
    if expiry is None:
        return paint("time left unknown", "dim")
    left = expiry - datetime.now(timezone.utc)
    if left <= timedelta(0):
        return paint("expired", "red")
    hours = int(left.total_seconds() // 3600)
    text = f"{round(hours / 24)} days left" if hours >= 48 else f"{hours} h left"
    return paint(text, "yellow" if left < SOON else "green")


# --- Xcode


def find_xcode():
    """The active developer folder can also be the command line tools, which can't build apps."""
    active = subprocess.run(["xcode-select", "-p"], capture_output=True, text=True).stdout.strip()
    folders = [os.environ.get("DEVELOPER_DIR", ""), active]
    folders += [str(app / "Contents/Developer") for app in sorted(Path("/Applications").glob("Xcode*.app"))]
    for folder in folders:
        if folder and (Path(folder) / "Platforms/AppleTVOS.platform").exists():
            os.environ["DEVELOPER_DIR"] = folder
            return
    raise Problem("Xcode with tvOS was not found", "Install Xcode and add tvOS under Settings → Components.")


def devicectl(*arguments):
    """Runs devicectl and returns its result, or None if it failed, together with its output."""
    with tempfile.NamedTemporaryFile(suffix=".json") as file:
        run = subprocess.run(["xcrun", "devicectl", *arguments, "--json-output", file.name], capture_output=True, text=True)
        try:
            result = json.loads(Path(file.name).read_text()).get("result")
        except ValueError:
            result = None
    return (result or {}) if run.returncode == 0 else None, run.stdout + run.stderr


# --- Apps


class App:
    def __init__(self, project):
        self.project = project
        self.folder = project.parent.name
        self.cache = CACHE / self.folder
        # the scheme has the name of the project, like Xcode does it for new projects
        command = [*self.xcodebuild(), "-showBuildSettings", "-json"]
        run = subprocess.run(command, capture_output=True, text=True)
        try:
            settings = [target["buildSettings"] for target in json.loads(run.stdout)]
            settings = next(s for s in settings if s.get("PRODUCT_TYPE") == "com.apple.product-type.application")
        except (ValueError, StopIteration):
            raise Problem(f"{self.folder}: Xcode can't read the project", last_errors(run.stderr)) from None
        self.bundle = settings["PRODUCT_BUNDLE_IDENTIFIER"]
        self.name = settings.get("INFOPLIST_KEY_CFBundleDisplayName") or settings["PRODUCT_NAME"]
        self.team = settings.get("DEVELOPMENT_TEAM")
        self.product = self.cache / "Build/Products/Release-appletvos" / settings["FULL_PRODUCT_NAME"]

    def xcodebuild(self, destination="generic/platform=tvOS"):
        return [
            "xcodebuild", "-project", str(self.project), "-scheme", self.project.stem, "-configuration", "Release",
            "-destination", destination, "-derivedDataPath", str(self.cache),
        ]  # fmt: skip

    def build(self, tv):
        if not self.team:
            raise Problem("No team is chosen", f"Write DEVELOPMENT_TEAM = <your team ID> into {ROOT / 'Team.xcconfig'}")
        self.cache.mkdir(parents=True, exist_ok=True)
        log = self.cache / "build.log"
        with fresh_profiles(self), log.open("w") as file:
            command = [*self.xcodebuild(f"platform=tvOS,id={tv.id}"), "-allowProvisioningUpdates", "build"]
            code = subprocess.run(command, stdout=file, stderr=subprocess.STDOUT).returncode
            if code != 0:
                text = log.read_text(errors="replace")
                hint = last_errors(text) or f"See {log}"
                if re.search(r"No Accounts?\b|No signing certificate|session has expired|Unable to log in", text):
                    hint += "\nSign in again in Xcode under Settings → Apple Accounts."
                raise Problem("The build failed", hint)

    def expiry(self):
        """When the built app stops opening. Extensions have their own profiles."""
        profiles = [read_profile(path) for path in self.product.rglob("embedded.mobileprovision")]
        return min((end_of(profile) for profile in profiles if profile), default=None)


def last_errors(text):
    errors = dict.fromkeys(line.split("error:", 1)[1].strip() for line in text.splitlines() if "error:" in line)
    return "\n".join(list(errors)[:4])


def find_apps():
    """The apps, and the problems of those that can't be read."""

    def load(project):
        try:
            return App(project)
        except Problem as problem:
            return problem

    with ThreadPoolExecutor() as pool:
        found = list(pool.map(load, sorted(ROOT.glob("*/*.xcodeproj"))))
    return [item for item in found if isinstance(item, App)], [item for item in found if isinstance(item, Problem)]


# --- Signing


def read_profile(path):
    run = subprocess.run(["security", "cms", "-D", "-i", str(path)], capture_output=True)
    try:
        return plistlib.loads(run.stdout)
    except plistlib.InvalidFileException:
        return None


def end_of(profile):
    return profile["ExpirationDate"].replace(tzinfo=timezone.utc)


def bundle_of(profile):
    return profile["Entitlements"].get("application-identifier", "").split(".", 1)[-1]


def profiles_of(app):
    """The profiles Xcode keeps for an app and its extensions."""
    for path in PROFILES.glob("*.mobileprovision"):
        profile = read_profile(path)
        if not profile or "tvOS" not in profile.get("Platform", []):
            continue
        if bundle_of(profile) == app.bundle or bundle_of(profile).startswith(app.bundle + "."):
            yield path, profile


@contextmanager
def fresh_profiles(app):
    """Xcode uses a profile until it expires. Without the old one it gets a new one with the full time."""
    aside = app.cache / "old-profiles"
    aside.mkdir(exist_ok=True)
    for path, profile in list(profiles_of(app)):
        used = datetime.now(timezone.utc) - profile["CreationDate"].replace(tzinfo=timezone.utc)
        if used > timedelta(days=profile["TimeToLive"]) / 10:
            shutil.move(str(path), str(aside / path.name))
    try:
        yield
    finally:
        # without a new one, for example when offline, the old one may still be good
        renewed = {bundle_of(profile) for _, profile in profiles_of(app)}
        for path in aside.iterdir():
            profile = read_profile(path)
            if profile and bundle_of(profile) not in renewed:
                shutil.move(str(path), str(PROFILES / path.name))
        shutil.rmtree(aside)


# --- Apple TV


class AppleTV:
    def __init__(self, device):
        self.id = device["hardwareProperties"]["udid"]
        self.name = device["deviceProperties"].get("name", "Apple TV")
        self.model = device["hardwareProperties"].get("marketingName", "")
        self.records = CACHE / "installed.json"

    def installed(self):
        """The bundle identifiers of the installed apps, or None if the Apple TV doesn't answer."""
        result, _ = devicectl("device", "info", "apps", "--device", self.id, "--timeout", "15")
        return None if result is None else {app["bundleIdentifier"] for app in result.get("apps", [])}

    def install(self, app):
        result, output = devicectl("device", "install", "app", "--device", self.id, str(app.product))
        if result is None:
            raise Problem("The app could not be installed", self.explain(output))
        records = self.read_records()
        records.setdefault(self.id, {})[app.bundle] = app.expiry().isoformat()
        self.records.write_text(json.dumps(records, indent=2))

    def open(self, app):
        result, output = devicectl("device", "process", "launch", "--terminate-existing", "--device", self.id, app.bundle)
        if result is None:
            raise Problem("The app is installed but did not open", self.explain(output))

    def explain(self, output):
        errors = [line.split("ERROR:", 1)[1].strip() for line in output.splitlines() if "ERROR:" in line]
        return "\n".join(errors[:2] + ["Is the Apple TV on and in the same network?"])

    def read_records(self):
        try:
            return json.loads(self.records.read_text())
        except (OSError, ValueError):
            return {}

    def expiry(self, app):
        """The Apple TV doesn't tell, so this is what was noted when the app was installed.

        If it was installed with Xcode after that, it runs longer than this says.
        """
        if noted := self.read_records().get(self.id, {}).get(app.bundle):
            return datetime.fromisoformat(noted)
        # only installed with Xcode so far
        return max((end_of(profile) for _, profile in profiles_of(app) if bundle_of(profile) == app.bundle), default=None)


def find_tv(name):
    result, output = devicectl("list", "devices", "--timeout", "10")
    if result is None:
        raise Problem("Xcode can't list the devices", output.strip())
    tvs = [
        AppleTV(device) for device in result.get("devices", [])
        if device["hardwareProperties"].get("platform") == "tvOS"
        and device["hardwareProperties"].get("reality") == "physical"
        and device["connectionProperties"].get("pairingState") == "paired"
    ]  # fmt: skip
    if name:
        exact = [tv for tv in tvs if name.lower() in (tv.name.lower(), tv.id.lower())]
        tvs = exact or [tv for tv in tvs if name.lower() in tv.name.lower()]
    if not tvs:
        raise Problem(
            f"No Apple TV named “{name}” is paired" if name else "No Apple TV is paired",
            "On the TV: Settings → Remotes and Devices → Remote App and Devices.\nIn Xcode: Window → Devices and Simulators.",
        )
    if len(tvs) > 1:
        raise Problem("There is more than one Apple TV", "Choose one with --tv and its name or ID:\n" + "\n".join(f"{tv.name}  {tv.id}" for tv in tvs))
    return tvs[0]


# --- Choosing


def read_key():
    key = os.read(sys.stdin.fileno(), 8).decode(errors="ignore")
    return {"\033[A": "up", "\033[B": "down", "\033OA": "up", "\033OB": "down", "k": "up", "j": "down", "\r": "enter", "\n": "enter", "\033": "q"}.get(key, key)


def choose(apps, states, chosen):
    """A list to pick from with the arrow keys. Returns nothing if the user quits."""
    cursor = next((index for index, app in enumerate(apps) if app in chosen), 0)
    chosen = set(chosen)
    width = max(len(app.name) for app in apps)
    before = termios.tcgetattr(sys.stdin)
    print("\033[?25l", end="")
    try:
        tty.setcbreak(sys.stdin)
        while True:
            for index, app in enumerate(apps):
                pointer = paint("›", "cyan") if index == cursor else " "
                box = paint("●", "cyan") if app in chosen else paint("○", "dim")
                print(f"\033[K{pointer} {box} {app.name:<{width}}   {states[app]}")
            print("\n\033[K" + paint("  ↑↓ move   space select   ⏎ install   q quit", "dim"), end="", flush=True)
            key = read_key()
            print(f"\r\033[{len(apps) + 1}A", end="")
            if key == "up":
                cursor = (cursor - 1) % len(apps)
            elif key == "down":
                cursor = (cursor + 1) % len(apps)
            elif key == " ":
                chosen ^= {apps[cursor]}
            elif key == "enter":
                return [app for app in apps if app in chosen] or [apps[cursor]]
            elif key in ("q", ""):
                return []
    finally:
        termios.tcsetattr(sys.stdin, termios.TCSADRAIN, before)
        print("\033[J\033[?25h", end="", flush=True)


def install(app, tv, open_after):
    print(paint(app.name, "bold"))
    with step("Building", "Built"):
        app.build(tv)
    with step("Installing", "Installed"):
        tv.install(app)
    if open_after:
        with step("Opening", "Opened"):
            tv.open(app)
    print(f"  Runs until {app.expiry().astimezone():%A, %-d %B %Y, %H:%M}\n")


def show(problem):
    print(f"  {paint(str(problem), 'red')}")
    for line in filter(None, problem.hint.splitlines()):
        print(f"  {line}")
    print()


def main():
    parser = ArgumentParser(description="Installs the apps in this folder on the Apple TV. Without arguments, you can choose them.")
    parser.add_argument("apps", nargs="*", metavar="app", type=lambda name: Path(name).name, help="folder of an app")
    parser.add_argument("-a", "--all", action="store_true", help="install all apps")
    parser.add_argument("-l", "--list", action="store_true", help="only show how long the apps still run")
    parser.add_argument("--tv", metavar="NAME", help="name or ID of the Apple TV, if there are several")
    args = parser.parse_args()

    find_xcode()
    apps, problems = find_apps()
    for problem in problems:
        show(problem)
    if not apps:
        raise Problem(f"There is no app to install in {ROOT}")
    if unknown := set(args.apps) - {app.folder for app in apps}:
        raise Problem(f"There is no app “{sorted(unknown)[0]}”", "Apps: " + ", ".join(app.folder for app in apps))
    tv = find_tv(args.tv)
    print(f"\n{paint(tv.name, 'bold')} {paint(tv.model, 'dim')}\n")

    if args.apps:
        apps = [app for app in apps if app.folder in args.apps]
    if (args.all or args.apps) and not args.list:
        chosen = apps
    else:
        installed = tv.installed()
        if installed is None:
            print(paint("The Apple TV doesn't answer. Is it on and in the same network?\n", "yellow"))
        expiries = {app: tv.expiry(app) for app in apps if installed is None or app.bundle in installed}
        states = {app: describe(expiries[app]) if app in expiries else paint("not installed", "dim") for app in apps}
        if args.list or not (sys.stdin.isatty() and sys.stdout.isatty()):
            width = max(len(app.name) for app in apps)
            for app in apps:
                print(f"  {app.name:<{width}}   {states[app]}")
            print()
            return 0
        soon = datetime.now(timezone.utc) + SOON
        chosen = choose(apps, states, [app for app in apps if expiries.get(app) and expiries[app] < soon])

    failed = args.all and bool(problems)
    for app in chosen:
        try:
            install(app, tv, open_after=len(chosen) == 1)
        except Problem as problem:
            failed = True
            show(problem)
    return int(failed)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Problem as problem:
        print()
        show(problem)
        sys.exit(1)
    except KeyboardInterrupt:
        print("\n")
        sys.exit(130)
