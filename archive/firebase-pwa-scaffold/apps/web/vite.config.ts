import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      manifest: {
        name: "Clario",
        short_name: "Clario",
        description: "Your business. Smarter every day.",
        theme_color: "#0F766E",
        background_color: "#FAFAF9",
        display: "standalone",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" }
        ]
      },
      workbox: {
        // Enables offline app-shell caching; data offline-persistence is handled by Firestore itself
        globPatterns: ["**/*.{js,css,html,ico,png,svg}"]
      }
    })
  ]
});
