/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        mono: ["'JetBrains Mono'", "'Fira Code'", "ui-monospace", "monospace"],
      },
      animation: {
        "slide-up":   "slideUp 0.32s cubic-bezier(0.34,1.56,0.64,1) both",
        "fade-in":    "fadeIn 0.2s ease-out both",
        "shimmer":    "shimmer 2.5s linear infinite",
      },
      keyframes: {
        slideUp:  { "0%": { transform:"translate(-50%,40px)", opacity:0 }, "100%": { transform:"translate(-50%,0)", opacity:1 } },
        fadeIn:   { "0%": { opacity:0 }, "100%": { opacity:1 } },
        shimmer:  { "0%": { transform:"translateX(-100%)" }, "100%": { transform:"translateX(200%)" } },
      },
    },
  },
  plugins: [],
};
