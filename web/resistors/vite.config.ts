import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
    // relative asset paths, so the app works no matter which folder it is served from
    base: "./",
    plugins: [react()],
});
