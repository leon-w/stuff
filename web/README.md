# web

Small web apps, deployed together to GitHub Pages. Every folder with an `index.html` is an app and is served at [leon-w.github.io/stuff](https://leon-w.github.io/stuff/)`/<folder>/`.

- [countdown](countdown): [open](https://leon-w.github.io/stuff/countdown/)
- [passwords](passwords): [open](https://leon-w.github.io/stuff/passwords/)
- [resistors](resistors): [open](https://leon-w.github.io/stuff/resistors/)
- [stadt-land-fluss](stadt-land-fluss): [open](https://leon-w.github.io/stuff/stadt-land-fluss/)

## Adding an app

- **Plain HTML:** create `my-app/index.html`. Done.
- **With a build step:** also add a `package.json` with a `build` script that writes to `my-app/dist/`, then run `npm install` here in `web/`. Use relative asset paths (`base: "./"` in Vite). `countdown` is a good starting point to copy.

The landing page is generated from each app's `<title>` and `<meta name="description">`.

## Commands

Run these in `web/`:

```sh
npm install               # install dependencies for all apps
npm run dev -w countdown  # develop an app that has a build step
npx vite my-app           # develop a plain HTML app
npm run build             # build everything into dist/
npm run preview           # serve dist/ locally
```

## Deployment

Pushing changes in `web/` to `main` builds and deploys everything ([workflow](../.github/workflows/gh-pages.yml)). Pull requests are only built. The deploy is skipped while the repository is private.

GitHub Pages has to be enabled once: Settings → Pages → Source → "GitHub Actions".
