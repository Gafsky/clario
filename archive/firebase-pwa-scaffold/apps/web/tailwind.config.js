/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        primary: "#0F766E",   // deep emerald/teal
        accent: "#D4A94E",    // warm amber/gold
        critical: "#DC2626",
        warning: "#D97706",
        info: "#2563EB"
      },
      borderRadius: {
        xl: "1rem"
      }
    }
  },
  plugins: []
};
