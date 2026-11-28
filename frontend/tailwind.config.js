/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#0D121C",
        ink: { DEFAULT: "#F8FAFC", soft: "#A8B3C5", faint: "#748197" },
        brand: { DEFAULT: "#FFD21F", dark: "#080B12", tint: "#2B2818" },
        marker: "#FFD21F",
        line: "#263244",
        danger: "#F87171",
      },
      fontFamily: {
        display: ['"Space Grotesk"', "system-ui", "sans-serif"],
        sans: ['"Inter"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};
