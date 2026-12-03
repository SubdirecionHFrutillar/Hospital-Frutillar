// Título, descripción y áreas de la página de trámites y documentos (los documentos se cargan en vivo desde /api/documentos).
module.exports = async () => (await import("../netlify/lib/documentos-base.mjs")).default;
