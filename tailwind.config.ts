import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-vazirmatn)", "Tahoma", "system-ui", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Monaco", "Consolas", "monospace"],
      },
      colors: {
        torob: {
          red: "#d73948",
          redDark: "#b82836",
          bg: "#f7f8fa",
          card: "#ffffff",
          ink: "#14181f",
          muted: "#5f6b7a",
          emerald: "#0f9d58",
        },
      },
    },
  },
  plugins: [],
};

export default config;
