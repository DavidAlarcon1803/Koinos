const { db } = require('../config/firebase');

async function obtenerCola(salaId) {
  const snap = await db.ref(`salas/${salaId}/cola`).orderByChild('orden').once('value');
  if (!snap.exists()) return [];
  const lista = [];
  snap.forEach(c => lista.push({ id: c.key, ...c.val() }));
  return lista;
}

async function agregarCancion(salaId, cancion, ip) {
  const sala = (await db.ref(`salas/${salaId}/info`).once('value')).val();
  if (!sala) throw new Error('Sala no encontrada');
  if (!sala.activa) throw new Error('Esta sala está pausada');

  const colaSnap = await db.ref(`salas/${salaId}/cola`).once('value');
  const total = colaSnap.numChildren();
  if (total >= (sala.configuracion?.maxCancionesEnCola || 20))
    throw new Error('La cola está llena');

  const ref = db.ref(`salas/${salaId}/cola`).push();
  const nueva = { ...cancion, orden: total, ipUsuario: ip, agregadaEn: Date.now(), votos: 0, estado: 'en_espera' };
  await ref.set(nueva);
  return { id: ref.key, posicion: total + 1, ...nueva };
}

async function siguienteCancion(salaId) {
  const snap = await db.ref(`salas/${salaId}/cola`).orderByChild('orden').once('value');
  if (!snap.exists()) return null;
  const lista = [];
  snap.forEach(c => lista.push({ key: c.key, ...c.val() }));
  const actual = lista.find(c => c.estado === 'reproduciendo');
  const siguiente = lista.filter(c => c.estado === 'en_espera').sort((a,b) => a.orden - b.orden)[0];
  if (actual) await db.ref(`salas/${salaId}/cola/${actual.key}`).remove();
  if (siguiente) {
    await db.ref(`salas/${salaId}/cola/${siguiente.key}/estado`).set('reproduciendo');
    return siguiente;
  }
  return null;
}

async function eliminarCancion(salaId, id) {
  await db.ref(`salas/${salaId}/cola/${id}`).remove();
}

module.exports = { obtenerCola, agregarCancion, siguienteCancion, eliminarCancion };