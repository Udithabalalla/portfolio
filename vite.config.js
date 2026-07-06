import { defineConfig } from "vite";

// Honor the port the preview harness assigns via the PORT env var
// (Vite otherwise always tries 5173 and collides with a stale process).
export default defineConfig({
  server: {
    port: process.env.PORT ? Number(process.env.PORT) : 5173,
    strictPort: false, // fall forward to the next free port if taken
  },
});
