const { ErrorHttp } = require('../errores');
const youtube = require('./youtube');
const spotify = require('./spotify');

const proveedores = { youtube, spotify };
const FUENTES = Object.keys(proveedores);

const RESULTADOS = 6;
const CACHE_MS = 6 * 60 * 60 * 1000;
const CACHE_MAX = 500;
const cache = new Map();

// Guarda la promesa, no el resultado: dos búsquedas iguales a la vez gastan una sola llamada.
async function buscar(fuente, consulta) {
  const clave = `${fuente}:${consulta.toLowerCase().replace(/\s+/g, ' ')}`;
  const guardada = cache.get(clave);
  if (guardada && Date.now() < guardada.expira) return guardada.resultado;

  const entrada = {
    resultado: proveedores[fuente].buscar(consulta, RESULTADOS),
    expira: Date.now() + CACHE_MS,
  };
  cache.delete(clave);
  cache.set(clave, entrada);
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);

  try {
    return await entrada.resultado;
  } catch (e) {
    if (cache.get(clave) === entrada) cache.delete(clave);
    throw e;
  }
}

async function obtener(fuente, id) {
  if (!FUENTES.includes(fuente)) throw new ErrorHttp(400, 'La fuente debe ser youtube o spotify');
  const { formatoId, obtener: consultar } = proveedores[fuente];
  if (typeof id !== 'string' || !formatoId.test(id))
    throw new ErrorHttp(400, `El id no es válido para ${fuente}`);

  const cancion = await consultar(id);
  if (!cancion) throw new ErrorHttp(404, 'Canción no encontrada');
  return cancion;
}

module.exports = { FUENTES, buscar, obtener };
