import type { Config } from "tailwindcss";
import colors from "tailwindcss/colors";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        sage: {
          50: "#f2f7f4",
          100: "#e1ece6",
          200: "#c5dbd0",
          300: "#a4c4b5",
          400: "#86ab9b",
          500: "#6b9484",
          600: "#55796a",
          700: "#446256",
          800: "#354d43",
        },
        paper: "#f7f6f2",
        ink: "#2e3a37",
        ivory: "#faf8f4",
        navy: "#102033",
        turquoise: "#14b8a6",
        violet: { ...colors.violet, DEFAULT: "#7c3aed" },
        // لون الشاشات الجديدة + درجات Tailwind يلي بتستعملها باقي الصفحات
        amber: { ...colors.amber, DEFAULT: "#d97706" },
      },
      fontFamily: {
        sans: ["Tahoma", "Segoe UI", "Noto Sans Arabic", "sans-serif"],
        arabic: ["Tahoma", "Segoe UI", "Noto Sans Arabic", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
