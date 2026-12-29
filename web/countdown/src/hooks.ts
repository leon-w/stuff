import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import dayjs from "dayjs";

const currentSecond = () => dayjs(Math.floor(Date.now() / 1000) * 1000);

/** The current time, updated exactly when a new second begins. */
export function useNow() {
    const [now, setNow] = useState(currentSecond);

    useEffect(() => {
        let timeout: number;
        const tick = () => {
            clearTimeout(timeout);
            setNow(currentSecond());
            timeout = window.setTimeout(tick, 1005 - (Date.now() % 1000));
        };
        tick();
        // timers are slowed down in background tabs, so catch up right away
        document.addEventListener("visibilitychange", tick);
        return () => {
            clearTimeout(timeout);
            document.removeEventListener("visibilitychange", tick);
        };
    }, []);

    return now;
}

export type Route =
    | { page: "list" }
    | { page: "new" }
    | { page: "focus"; id: string }
    | { page: "edit"; id: string }
    | { page: "shared"; data: string };

function parseRoute(): Route {
    const [, page, value] = location.hash.split("/");
    if (page === "new") return { page };
    if ((page === "focus" || page === "edit") && value) return { page, id: value };
    if (page === "shared" && value) return { page, data: value };
    return { page: "list" };
}

export function navigate(path = "") {
    location.hash = `/${path}`;
}

export function useRoute() {
    const [route, setRoute] = useState(parseRoute);

    useEffect(() => {
        const update = () => {
            if (document.startViewTransition) {
                const transition = document.startViewTransition(() => flushSync(() => setRoute(parseRoute())));
                // rejects when the next navigation interrupts the animation, which is fine
                transition.ready.catch(() => {});
            } else {
                setRoute(parseRoute());
            }
        };
        window.addEventListener("hashchange", update);
        return () => window.removeEventListener("hashchange", update);
    }, []);

    return route;
}

const IDLE_AFTER_MS = 3000;

/** While in full screen, keeps the display awake and reports when the controls can be hidden. */
export function useFullscreen() {
    const [fullscreen, setFullscreen] = useState(document.fullscreenElement !== null);
    const [idle, setIdle] = useState(false);

    useEffect(() => {
        const update = () => setFullscreen(document.fullscreenElement !== null);
        document.addEventListener("fullscreenchange", update);
        return () => document.removeEventListener("fullscreenchange", update);
    }, []);

    useEffect(() => {
        if (!fullscreen) return;

        let lock: WakeLockSentinel | undefined;
        let ended = false;
        // the browser releases the lock whenever the page is hidden
        const keepAwake = async () => {
            if (document.visibilityState !== "visible") return;
            try {
                lock = await navigator.wakeLock?.request("screen");
                if (ended) lock?.release();
            } catch {
                // not allowed right now, e.g. because of low battery
            }
        };
        keepAwake();
        document.addEventListener("visibilitychange", keepAwake);

        let timeout: number;
        const wake = () => {
            clearTimeout(timeout);
            setIdle(false);
            timeout = window.setTimeout(() => setIdle(true), IDLE_AFTER_MS);
        };
        wake();
        const events = ["pointermove", "pointerdown", "keydown"];
        events.forEach(event => window.addEventListener(event, wake));

        return () => {
            ended = true;
            lock?.release();
            document.removeEventListener("visibilitychange", keepAwake);
            clearTimeout(timeout);
            events.forEach(event => window.removeEventListener(event, wake));
            setIdle(false);
        };
    }, [fullscreen]);

    return { fullscreen, idle };
}

export function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.fullscreenEnabled) document.documentElement.requestFullscreen();
}
