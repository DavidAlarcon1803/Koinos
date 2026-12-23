const { crearServidor } = require('../../src/servidor');
const { crearBase, auth } = require('./firebase');

async function iniciar(t, datos) {
  const db = crearBase(datos);
  const servidor = crearServidor({ db, auth });
  await new Promise(resolve => servidor.listen(0, '127.0.0.1', resolve));
  t.after(() => servidor.close());
  const url = `http://127.0.0.1:${servidor.address().port}`;

  async function pedir(metodo, ruta, { cuerpo, uid, headers } = {}) {
    const res = await fetch(url + ruta, {
      method: metodo,
      headers: {
        ...(cuerpo !== undefined && { 'Content-Type': 'application/json' }),
        ...(uid && { Authorization: `Bearer token-${uid}` }),
        ...headers,
      },
      body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo),
    });
    return { estado: res.status, datos: await res.json() };
  }

  return { db, url, pedir };
}

module.exports = { iniciar };
