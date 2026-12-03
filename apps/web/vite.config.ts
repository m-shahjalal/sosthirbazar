import { cloudflare } from "@cloudflare/vite-plugin"
import tailwindcss from "@tailwindcss/vite"
import { tanstackStart } from "@tanstack/react-start/plugin/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

export default defineConfig(({ command }) => ({
  server: { port: 3000 },
  // Finding every dependency at start avoids a reload with a second copy of React mid-session.
  optimizeDeps: { entries: ["src/**/*.tsx", "../../packages/ui/src/**/*.tsx"] },
  plugins: [
    // Only the production build targets Cloudflare Workers; `vite dev` keeps the plain Node SSR server.
    ...(command === "build" ? [cloudflare({ viteEnvironment: { name: "ssr" } })] : []),
    tailwindcss(),
    tanstackStart(),
    react(),
  ],
}))
