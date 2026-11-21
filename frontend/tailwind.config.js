/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#F3F5F9",
        ink: { DEFAULT: "#0E1726", soft: "#46526A", faint: "#8A94A8" },
        brand: { DEFAULT: "#0B6E6E", dark: "#084F4F", tint: "#E3F1F1" },
        marker: "#FFD23F",
        line: "#D9DEE8",
        danger: "#B42318",
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', "system-ui", "sans-serif"],
        sans: ['"IBM Plex Sans"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};
