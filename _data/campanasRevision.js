// Campañas de la portada con su fecha "hasta", para el aviso del Portal Funcionarios
// ("Campañas de la portada por revisar", visible para Comunicaciones y Administración).
const campanas = require("./campanas.json");
const Vigencia = require("../assets/js/vigencia.js");

module.exports = function () {
  const fila = (donde, titulo, c) => ({ nombre: `${Vigencia.conAnio(titulo)} (${donde})`, hasta: c.hasta || "", apagada: !!c.apagada });
  return [
    ...campanas.rotativo.map((l) => fila("banner rotativo", l.titulo, l)),
    ...campanas.campanas.map((c) => fila("campañas del Minsal", c.titular, c)),
  ];
};
