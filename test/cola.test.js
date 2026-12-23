const { test } = require('node:test');
const assert = require('node:assert/strict');
const { VIDEO, PISTA, INEXISTENTE, NO_INCRUSTABLE, peticiones, fallos } = require('./dobles/proveedores');
const { iniciar } = require('./dobles/servidor');

const RUTA = '/api/salas/bar/cola';
const conSala = (info = {}, cola = {}) => ({ salas: { bar: { info: { activa: true, propietario: 'ana', ...info }, cola } } });
const enEspera = titulo => ({ titulo, estado: 'en_espera' });
const titulos = ({ datos }) => datos.cola.map(c => c.titulo);

test('agrega canciones de las dos fuentes aunque falten campos opcionales', async t => {
  const { pedir } = await iniciar(t, conSala());

  const primera = await pedir('POST', RUTA, { cuerpo: { fuente: 'youtube', id: VIDEO } });
  const segunda = await pedir('POST', RUTA, { cuerpo: { fuente: 'spotify', id: PISTA } });
  assert.equal(primera.estado, 201);
  assert.equal(segunda.estado, 201);
  assert.equal(segunda.datos.cancion.posicion, 2);

  const { datos } = await pedir('GET', RUTA);
  assert.equal(datos.total, 2);
  assert.deepEqual(datos.cola.map(c => c.idExterno), [VIDEO, PISTA]);
  assert.equal(datos.cola[1].artista, 'Una, Dos');
});

test('toma los datos de la canción del proveedor, no del cliente', async t => {
  const { pedir } = await iniciar(t, conSala());
  const cuerpo = { fuente: 'youtube', id: VIDEO, titulo: 'Falso', thumbnail: 'https://malo.example/x.png' };
  const { datos } = await pedir('POST', RUTA, { cuerpo });
  assert.equal(datos.cancion.titulo, `Video ${VIDEO}`);
  assert.equal(datos.cancion.thumbnail, 'https://i.ytimg.com/a.jpg');
});

test('no guarda ni publica la IP', async t => {
  const { db, pedir } = await iniciar(t, conSala({}, { '-a': { ...enEspera('Antigua'), ipUsuario: '10.0.0.1' } }));
  await pedir('POST', RUTA, { cuerpo: { fuente: 'youtube', id: VIDEO } });

  const { datos } = await pedir('GET', RUTA);
  assert.ok(datos.cola.every(c => !('ipUsuario' in c)));
  const guardada = (await db.ref(`salas/bar/cola/${datos.cola[1].id}`).once('value')).val();
  assert.ok(!('ipUsuario' in guardada));
});

test('elimina con el id que devuelve la API y responde 404 si no existe', async t => {
  const { pedir } = await iniciar(t, conSala());
  const alta = await pedir('POST', RUTA, { cuerpo: { fuente: 'youtube', id: VIDEO } });
  const { datos } = await pedir('GET', RUTA);
  assert.equal(datos.cola[0].id, alta.datos.cancion.id);
  const ruta = `${RUTA}/${datos.cola[0].id}`;

  assert.equal((await pedir('DELETE', ruta, { uid: 'ana' })).estado, 200);
  assert.equal((await pedir('GET', RUTA)).datos.total, 0);
  assert.equal((await pedir('DELETE', ruta, { uid: 'ana' })).estado, 404);
});

test('una canción nueva queda al final aunque la cola haya avanzado', async t => {
  const { pedir } = await iniciar(t, conSala({}, {
    '-a': enEspera('A'), '-b': enEspera('B'), '-c': enEspera('C'),
  }));
  const avanzar = actualId => pedir('POST', `${RUTA}/siguiente`, { uid: 'ana', cuerpo: { actualId } });

  await avanzar(null);
  const { datos } = await avanzar('-a');
  assert.equal(datos.cancion.titulo, 'B');
  assert.equal(datos.cancion.estado, 'reproduciendo');

  await pedir('POST', RUTA, { cuerpo: { fuente: 'youtube', id: VIDEO } });
  assert.deepEqual(titulos(await pedir('GET', RUTA)), ['B', 'C', `Video ${VIDEO}`]);
});

test('dos avances simultáneos no saltan una canción', async t => {
  const { pedir } = await iniciar(t, conSala({}, {
    '-a': { titulo: 'A', estado: 'reproduciendo' }, '-b': enEspera('B'), '-c': enEspera('C'),
  }));
  const avanzar = () => pedir('POST', `${RUTA}/siguiente`, { uid: 'ana', cuerpo: { actualId: '-a' } });

  const estados = (await Promise.all([avanzar(), avanzar()])).map(r => r.estado).sort();
  assert.deepEqual(estados, [200, 409]);
  assert.deepEqual(titulos(await pedir('GET', RUTA)), ['B', 'C']);
});

test('avanzar la última canción deja la cola vacía', async t => {
  const { pedir } = await iniciar(t, conSala({}, { '-a': { titulo: 'A', estado: 'reproduciendo' } }));
  const respuesta = await pedir('POST', `${RUTA}/siguiente`, { uid: 'ana', cuerpo: { actualId: '-a' } });
  assert.deepEqual(respuesta, { estado: 200, datos: { cancion: null } });
  assert.equal((await pedir('GET', RUTA)).datos.total, 0);
});

test('altas simultáneas no superan el máximo de la sala', async t => {
  const { pedir } = await iniciar(t, conSala({ configuracion: { maxCancionesEnCola: 2 } }, { '-a': enEspera('A') }));
  const agregar = () => pedir('POST', RUTA, { cuerpo: { fuente: 'youtube', id: VIDEO } });

  const estados = (await Promise.all([agregar(), agregar(), agregar()])).map(r => r.estado).sort();
  assert.deepEqual(estados, [201, 409, 409]);
  assert.equal((await pedir('GET', RUTA)).datos.total, 2);
});

test('solo el propietario de la sala avanza o elimina', async t => {
  const { pedir } = await iniciar(t, {
    salas: {
      bar: { info: { activa: true, propietario: 'ana' }, cola: { '-a': enEspera('A') } },
      antigua: { info: { activa: true }, cola: { '-a': enEspera('A') } },
    },
  });

  assert.equal((await pedir('DELETE', `${RUTA}/-a`)).estado, 401);
  assert.equal((await pedir('DELETE', `${RUTA}/-a`, { headers: { Authorization: 'Bearer falso' } })).estado, 401);
  assert.equal((await pedir('DELETE', `${RUTA}/-a`, { uid: 'luis' })).estado, 403);
  assert.equal((await pedir('POST', `${RUTA}/siguiente`, { uid: 'luis' })).estado, 403);
  assert.equal((await pedir('DELETE', '/api/salas/antigua/cola/-a', { uid: 'ana' })).estado, 403);
  assert.equal((await pedir('DELETE', '/api/salas/otra/cola/-a', { uid: 'ana' })).estado, 404);
  assert.equal((await pedir('GET', RUTA)).datos.total, 1);
});

test('rechaza ids que apuntarían a otro nodo de la base', async t => {
  const { pedir } = await iniciar(t, conSala({}, { '-a': enEspera('A') }));
  for (const ruta of [`${RUTA}/%2F`, `${RUTA}/-a%2Ftitulo`, '/api/salas/bar%2Fcola/cola/-a', `${RUTA}/a.b`])
    assert.equal((await pedir('DELETE', ruta, { uid: 'ana' })).estado, 400, ruta);
  assert.equal((await pedir('GET', RUTA)).datos.total, 1);
});

test('responde 4xx, no 500, a los datos incorrectos', async t => {
  const { pedir } = await iniciar(t, conSala());
  const casos = [
    [undefined, 400],
    ['{mal', 400],
    [{ fuente: 'constructor', id: VIDEO }, 400],
    [{ fuente: 'youtube', id: { info: 1 } }, 400],
    [{ fuente: 'spotify', id: '../search' }, 400],
    [{ fuente: 'youtube', id: INEXISTENTE }, 404],
    [{ fuente: 'youtube', id: NO_INCRUSTABLE }, 404],
    [{ fuente: 'spotify', id: 'x'.repeat(22) }, 404],
  ];
  for (const [cuerpo, estado] of casos)
    assert.equal((await pedir('POST', RUTA, { cuerpo })).estado, estado, JSON.stringify(cuerpo));
  assert.equal((await pedir('POST', `${RUTA}/siguiente`, { uid: 'ana', cuerpo: { actualId: {} } })).estado, 400);
});

test('no consulta al proveedor si la sala no existe o está pausada', async t => {
  const { pedir } = await iniciar(t, conSala({ activa: false }));
  const antes = peticiones.length;
  const cuerpo = { fuente: 'youtube', id: VIDEO };
  assert.equal((await pedir('POST', '/api/salas/otra/cola', { cuerpo })).estado, 404);
  assert.equal((await pedir('POST', RUTA, { cuerpo })).estado, 409);
  assert.equal(peticiones.length, antes);
});

test('responde 502 si el proveedor falla al agregar', async t => {
  const { pedir } = await iniciar(t, conSala());
  t.mock.method(console, 'error', () => {});
  fallos.set('www.googleapis.com', 403);
  t.after(() => fallos.clear());
  assert.equal((await pedir('POST', RUTA, { cuerpo: { fuente: 'youtube', id: VIDEO } })).estado, 502);
});

test('limita las altas por IP e ignora X-Forwarded-For', async t => {
  const { pedir } = await iniciar(t, conSala());
  t.mock.method(console, 'error', () => {});
  const estados = [];
  for (let i = 0; i < 21; i++)
    estados.push((await pedir('POST', RUTA, { cuerpo: {}, headers: { 'X-Forwarded-For': `10.0.0.${i}` } })).estado);
  assert.deepEqual([estados[19], estados[20]], [400, 429]);
});
