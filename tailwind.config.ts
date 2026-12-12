import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        sage: {
          50: "#f2f7f4",
          100: "#e1ece6",
          200: "#c5dbd0",
          400: "#86ab9b",
          500: "#6b9484",
          600: "#55796a",
          700: "#446256",
        },
        paper: "#f7f6f2",
        ink: "#2e3a37",
      },
      fontFamily: {
        arabic: ["Tahoma", "'Segoe UI'", "'Noto Sans Arabic'", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
