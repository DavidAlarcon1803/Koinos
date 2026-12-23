const { test } = require('node:test');
const assert = require('node:assert/strict');
const { VIDEO, PISTA, peticiones, fallos } = require('./dobles/proveedores');
const { iniciar } = require('./dobles/servidor');

const busquedas = () => peticiones.filter(p => p.pathname.endsWith('/search')).length;

test('busca en las dos fuentes', async t => {
  const { pedir } = await iniciar(t);
  const { estado, datos } = await pedir('GET', '/api/buscar?q=salsa');
  assert.equal(estado, 200);
  assert.equal(datos.resultados.youtube[0].id, VIDEO);
  assert.equal(datos.resultados.spotify[0].id, PISTA);
  assert.deepEqual(datos.errores, {});
  assert.ok(peticiones.every(p => p.timeout === 5000));
});

test('no repite la llamada para una búsqueda equivalente', async t => {
  const { pedir } = await iniciar(t);
  const antes = busquedas();
  await Promise.all([
    pedir('GET', '/api/buscar?q=joe%20arroyo&fuente=youtube'),
    pedir('GET', '/api/buscar?q=Joe%20%20Arroyo&fuente=youtube'),
  ]);
  await pedir('GET', '/api/buscar?q=%20JOE%20arroyo&fuente=youtube');
  assert.equal(busquedas() - antes, 1);
});

test('informa del proveedor que falla sin exponer la clave', async t => {
  const { pedir } = await iniciar(t);
  const registro = t.mock.method(console, 'error', () => {});
  fallos.set('www.googleapis.com', 403);
  t.after(() => fallos.clear());

  const parcial = await pedir('GET', '/api/buscar?q=cumbia');
  assert.equal(parcial.estado, 200);
  assert.deepEqual(parcial.datos.errores, { youtube: 'no_disponible' });
  assert.equal(parcial.datos.resultados.spotify.length, 1);

  const total = await pedir('GET', '/api/buscar?q=cumbia&fuente=youtube');
  assert.equal(total.estado, 502);

  const lineas = registro.mock.calls.map(c => c.arguments.join(' '));
  assert.match(lineas[0], /youtube.*403/);
  assert.ok(lineas.every(l => !l.includes('clave-secreta')));

  fallos.clear();
  assert.equal((await pedir('GET', '/api/buscar?q=cumbia&fuente=youtube')).estado, 200);
});

test('valida la consulta y la fuente', async t => {
  const { pedir } = await iniciar(t);
  for (const consulta of ['', '?q=a', '?q=ab&q=cd', `?q=${'a'.repeat(101)}`, '?q=salsa&fuente=otra'])
    assert.equal((await pedir('GET', `/api/buscar${consulta}`)).estado, 400, consulta);
});
