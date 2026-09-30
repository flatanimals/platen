import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        ink: "#0B1F2A",
        paper: "#F4F1EA",
        metal: "#D6D2C8",
        slate: "#5C6670",
        press: "#C45C26",
        proof: "#1F6B4A",
        fault: "#A33B2B",
        warn: "#A67C2D",
        surface: "#FFFFFF",
        "surface-2": "#EEEBE3",
      },
      fontFamily: {
        sans: ['"IBM Plex Sans"', "system-ui", "sans-serif"],
        mono: ['"IBM Plex Mono"', "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
