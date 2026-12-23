const { ErrorHttp } = require('../errores');
const catalogo = require('./catalogo');

const MAX_CANCIONES = 20;

const vistaPublica = (id, cancion) => ({
  id,
  idExterno: cancion.idExterno,
  fuente: cancion.fuente,
  titulo: cancion.titulo,
  artista: cancion.artista,
  thumbnail: cancion.thumbnail,
  videoId: cancion.videoId,
  uri: cancion.uri,
  previewUrl: cancion.previewUrl,
  url: cancion.url,
  estado: cancion.estado,
  votos: cancion.votos,
  agregadaEn: cancion.agregadaEn,
});

// Las claves de push() son cronológicas: el orden por clave es el orden de la cola.
function listar(snap) {
  const lista = [];
  snap.forEach(c => { lista.push(vistaPublica(c.key, c.val())); });
  return lista;
}

function crearCola(db) {
  const refCola = salaId => db.ref(`salas/${salaId}/cola`);

  // Firebase llama a `cambiar` primero con null si no tiene datos locales y la repite con los reales.
  // El false final evita que los listeners reciban ese intento intermedio.
  const transaccion = (salaId, cambiar) => refCola(salaId).transaction(cambiar, undefined, false);

  async function obtenerInfo(salaId) {
    const info = (await db.ref(`salas/${salaId}/info`).once('value')).val();
    if (!info) throw new ErrorHttp(404, 'Sala no encontrada');
    return info;
  }

  async function obtener(salaId) {
    return listar(await refCola(salaId).once('value'));
  }

  async function agregar(salaId, fuente, idExterno) {
    const { activa, configuracion } = await obtenerInfo(salaId);
    if (!activa) throw new ErrorHttp(409, 'Esta sala está pausada');

    const { id, ...datos } = await catalogo.obtener(fuente, idExterno);
    const nueva = { ...datos, idExterno: id, estado: 'en_espera', votos: 0, agregadaEn: Date.now() };
    const maximo = configuracion?.maxCancionesEnCola ?? MAX_CANCIONES;
    let clave;

    const { committed, snapshot } = await transaccion(salaId, cola => {
      if (Object.keys(cola ?? {}).length >= maximo) return undefined;
      // Se genera en cada intento para que el orden sea el de confirmación, no el de llegada de la petición.
      clave = refCola(salaId).push().key;
      return { ...cola, [clave]: nueva };
    });
    if (!committed) throw new ErrorHttp(409, 'La cola está llena');
    return { ...vistaPublica(clave, nueva), posicion: snapshot.numChildren() };
  }

  async function avanzar(salaId, actualId) {
    let siguiente;

    const { committed } = await transaccion(salaId, cola => {
      siguiente = null;
      if (!cola) return null;

      const claves = Object.keys(cola).sort();
      const actual = claves.find(c => cola[c].estado === 'reproduciendo') ?? null;
      if (actual !== actualId) return undefined;

      if (actual) delete cola[actual];
      const clave = claves.find(c => cola[c]?.estado === 'en_espera');
      if (clave) {
        cola[clave].estado = 'reproduciendo';
        siguiente = vistaPublica(clave, cola[clave]);
      }
      return cola;
    });
    if (!committed) throw new ErrorHttp(409, 'La canción actual ya cambió');
    return siguiente;
  }

  async function eliminar(salaId, id) {
    const ref = refCola(salaId).child(id);
    if (!(await ref.once('value')).exists()) throw new ErrorHttp(404, 'Canción no encontrada');
    await ref.remove();
  }

  function observar(salaId, alCambiar) {
    const ref = refCola(salaId);
    const listener = ref.on(
      'value',
      snap => alCambiar(listar(snap)),
      e => console.error(`Cola de ${salaId}: ${e.message}`)
    );
    return () => ref.off('value', listener);
  }

  return { obtenerInfo, obtener, agregar, avanzar, eliminar, observar };
}

module.exports = { crearCola };
