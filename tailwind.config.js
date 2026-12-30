/** Tailwind compilado en el build (reemplaza el CDN de desarrollo). */
module.exports = {
  content: [
    "./*.njk",
    "./_includes/**/*.njk",
    "./_data/**/*.json",
    "./content/**/*.md",
    "./funcionarios/**/*.njk",
    "./assets/js/**/*.{js,mjs}",
  ],
  // Variantes armadas desde _data/links.json (link-min--abajo, --arriba, --ambas, --linea)
  safelist: [{ pattern: /^link-min/ }, { pattern: /^aviso/ }, { pattern: /^consulta/ }, { pattern: /^triage/ }, { pattern: /^calidad/ }, { pattern: /^lamina/ }, { pattern: /^rotativo/ }, { pattern: /^sistema-ssr/ }, { pattern: /^servicio/ }, { pattern: /^destacado/ }],
  theme: {
    extend: {
      fontFamily: {
        sans: ["gobCL", "Segoe UI", "Roboto", "Arial", "sans-serif"],
        cartel: ["gobCL", "Segoe UI", "Arial", "sans-serif"],
      },
      colors: {
        primary: {
          DEFAULT: "#0F69C4",
          light: "#6AADEB",
          pale: "#CCE3F7",
          bg: "#EEF4FB",
          dark: "#0B4F96",
          deep: "#0A2A5E",
        },
        // Un poco más oscuro que el de Tailwind (#6b7280): así cumple 4,5:1 también sobre los fondos grises y celestes
        gray: { 500: "#636A78" },
        gob: {
          rojo: "#DA291C",
          gris: "#27272a",
        },
      },
      borderRadius: { custom: "4px" },
    },
  },
  plugins: [require("@tailwindcss/forms")],
};
