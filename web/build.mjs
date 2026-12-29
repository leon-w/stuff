// Builds every app into dist/<app>/ and generates a landing page that links to all of them.
//
// Every folder that contains an index.html is an app:
//   - with a package.json:    `npm run build` is run and its dist/ folder is published
//   - without a package.json: the folder is published as is

import { execFileSync } from "node:child_process";
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = import.meta.dirname;
const OUT = join(ROOT, "dist");

const apps = readdirSync(ROOT, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && !["dist", "node_modules"].includes(entry.name))
    .map(entry => entry.name)
    .filter(name => existsSync(join(ROOT, name, "index.html")))
    .sort();

rmSync(OUT, { recursive: true, force: true });

const links = apps.map(name => {
    const dir = join(ROOT, name);
    const hasBuild = existsSync(join(dir, "package.json"));
    console.log(`\n=== ${name} (${hasBuild ? "build" : "static"})`);

    if (hasBuild) {
        execFileSync("npm", ["run", "build"], { cwd: dir, stdio: "inherit" });
    }
    cpSync(hasBuild ? join(dir, "dist") : dir, join(OUT, name), { recursive: true });

    const html = readFileSync(join(OUT, name, "index.html"), "utf8");
    const title = html.match(/<title>([^<]*)<\/title>/i)?.[1].trim() || name;
    const description = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i)?.[1] ?? "";
    return `            <li><a href="./${name}/">${title}</a> ${description}</li>`;
});

writeFileSync(
    join(OUT, "index.html"),
    `<!DOCTYPE html>
<html lang="en">
    <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Web apps</title>
        <style>
            :root { color-scheme: light dark; }
            body { font-family: system-ui, sans-serif; line-height: 1.8; max-width: 40rem; margin: 4rem auto; padding: 0 1rem; }
        </style>
    </head>
    <body>
        <h1>Web apps</h1>
        <ul>
${links.join("\n")}
        </ul>
    </body>
</html>
`
);

console.log(`\nBuilt ${apps.length} apps into ${OUT}`);
