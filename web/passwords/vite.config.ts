import { defineConfig } from "vite";

// Enforced by the browser: scripts cannot make any requests, only the files that belong to the app can be loaded,
// and text cannot be turned into HTML or code. (A policy cannot forbid opening other pages, but there are no links.)
const CONTENT_SECURITY_POLICY = [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self'",
    "manifest-src 'self'",
    "connect-src 'none'",
    "form-action 'none'",
    "base-uri 'none'",
    "require-trusted-types-for 'script'",
    "trusted-types 'none'",
].join("; ");

export default defineConfig({
    // relative asset paths, so the app works no matter which folder it is served from
    base: "./",
    build: {
        // inlined files would be blocked by the policy
        assetsInlineLimit: 0,
        modulePreload: { polyfill: false },
    },
    plugins: [
        {
            name: "content-security-policy",
            // the dev server needs a connection for live reload
            apply: "build",
            transformIndexHtml: () => [
                {
                    tag: "meta",
                    attrs: { "http-equiv": "Content-Security-Policy", content: CONTENT_SECURITY_POLICY },
                    injectTo: "head-prepend",
                },
            ],
        },
    ],
});
