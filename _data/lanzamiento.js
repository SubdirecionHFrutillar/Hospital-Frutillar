// ¿El sitio público sigue cerrado con clave? Lo está mientras exista la función que la pide.
const fs = require("node:fs");
const path = require("node:path");
module.exports = () => ({ conClave: fs.existsSync(path.join(__dirname, "../netlify/edge-functions/sitio-con-clave.js")) });
