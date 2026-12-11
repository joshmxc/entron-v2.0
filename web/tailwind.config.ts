import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        sage: {
          50: "#F2F5F1",
          100: "#E3EAE3",
          200: "#C7D6C8",
          300: "#A0BBA3",
          400: "#7A9C7E",
          500: "#5C8061",
          600: "#476649",
          700: "#3A5239",
          800: "#304230",
          900: "#283629",
        },
        gold: {
          50: "#FBF6EC",
          100: "#F6EAD0",
          200: "#EDD4A1",
          300: "#E2BB6E",
          400: "#D4A247",
          500: "#C28C32",
          600: "#A67026",
          700: "#855522",
          800: "#6E4522",
          900: "#5E3B22",
        },
        stone: {
          50: "#FAF9F7",
          100: "#F2F0EB",
          200: "#E4E1D9",
          300: "#D0CAC0",
          400: "#A8A298",
          500: "#837E74",
          600: "#635F57",
          700: "#4A473F",
          800: "#332F2A",
          900: "#1F1C18",
        },
        cream: "#FAF6EF",
        ivory: "#FDFBF7",
        entron: {
          blue:         "#1e3a8a",
          "blue-dark":  "#172e70",
          gold:         "#d97706",
          "gold-dark":  "#b45309",
          dark:         "#0f172a",
          "dark-card":  "#1e293b",
          "dark-border":"#334155",
        },
      },
      fontFamily: {
        sans: ["-apple-system", "BlinkMacSystemFont", "SF Pro Display", "SF Pro Text", "Helvetica Neue", "Arial", "sans-serif"],
      },
      screens: { xs: "375px" },
      animation: {
        "fade-in": "fadeIn 0.2s ease-in-out",
        "slide-up": "slideUp 0.3s ease-out",
      },
      keyframes: {
        fadeIn: { "0%": { opacity: "0" }, "100%": { opacity: "1" } },
        slideUp: { "0%": { transform: "translateY(20px)", opacity: "0" }, "100%": { transform: "translateY(0)", opacity: "1" } },
      },
    },
  },
  plugins: [],
};

export default config;
