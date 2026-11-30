import type { Config } from "tailwindcss";

export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        obsidian: "#07070a",
        onyx: "#0e0f13",
        rose: { DEFAULT: "#c9977e", light: "#e7c3b1", deep: "#8f5f50" },
        ivory: "#f3eee8",
        muted: "#a89e98",
      },
      fontFamily: {
        serif: ['"Cormorant Garamond"', "Georgia", "serif"],
        sans: ['"Inter"', "system-ui", "sans-serif"],
        fa: ['"Vazirmatn"', '"Cormorant Garamond"', "serif"],
      },
    },
  },
  plugins: [],
} satisfies Config;
