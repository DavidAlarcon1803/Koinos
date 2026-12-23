const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { setTimeout: esperar } = require('node:timers/promises');
const { io } = require('socket.io-client');
const { iniciar } = require('./dobles/servidor');

const datos = () => ({
  salas: {
    bar: { info: { activa: true, propietario: 'ana' }, cola: { '-a': { titulo: 'A', estado: 'en_espera', ipUsuario: '10.0.0.1' } } },
    cafe: { info: { activa: true, propietario: 'luis' }, cola: { '-b': { titulo: 'B', estado: 'en_espera' } } },
  },
});

async function conectar(t, url) {
  const socket = io(url, { transports: ['websocket'], reconnection: false });
  t.after(() => socket.disconnect());
  await once(socket, 'connect');
  return socket;
}

async function unirse(socket, salaId) {
  const recibido = once(socket, 'cola:actualizada');
  socket.emit('unirse:sala', salaId);
  return (await recibido)[0];
}

async function hasta(condicion) {
  for (let i = 0; i < 100 && !condicion(); i++) await esperar(10);
  assert.ok(condicion());
}

test('recibe la cola al unirse y con cada cambio', async t => {
  const { url, pedir } = await iniciar(t, datos());
  const primero = await conectar(t, url);
  const segundo = await conectar(t, url);

  const inicial = await unirse(primero, 'bar');
  assert.equal(inicial.salaId, 'bar');
  assert.deepEqual(inicial.cola.map(c => [c.id, c.titulo]), [['-a', 'A']]);
  assert.ok(!('ipUsuario' in inicial.cola[0]));
  assert.deepEqual(await unirse(segundo, 'bar'), inicial);

  const cambio = once(segundo, 'cola:actualizada');
  await pedir('DELETE', '/api/salas/bar/cola/-a', { uid: 'ana' });
  assert.deepEqual((await cambio)[0], { salaId: 'bar', cola: [] });
});

test('solo observa las salas que tienen a alguien conectado', async t => {
  const { db, url } = await iniciar(t, datos());
  assert.deepEqual(db.rutasObservadas(), []);

  const primero = await conectar(t, url);
  const segundo = await conectar(t, url);
  await unirse(primero, 'bar');
  await unirse(segundo, 'bar');
  assert.deepEqual(db.rutasObservadas(), ['salas/bar/cola']);

  await unirse(primero, 'cafe');
  assert.deepEqual(db.rutasObservadas(), ['salas/bar/cola', 'salas/cafe/cola']);

  segundo.disconnect();
  await hasta(() => db.rutasObservadas().length === 1);
  primero.disconnect();
  await hasta(() => db.rutasObservadas().length === 0);
});

test('un id de sala incorrecto no afecta al servidor', async t => {
  const { db, url, pedir } = await iniciar(t, datos());
  const socket = await conectar(t, url);
  for (const id of [{ toString: 1 }, null, 7, ['bar'], 'bar/info', '', 'a'.repeat(65)]) socket.emit('unirse:sala', id);
  socket.emit('unirse:sala');

  await unirse(socket, 'bar');
  assert.deepEqual(db.rutasObservadas(), ['salas/bar/cola']);
  assert.equal((await pedir('GET', '/health')).estado, 200);
});
