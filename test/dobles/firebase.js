// Imita en memoria la parte de Realtime Database que usa el backend.

function comprobar(valor) {
  if (valor === undefined) throw new Error('El valor contiene undefined');
  if (valor && typeof valor === 'object') Object.values(valor).forEach(comprobar);
}

// Firebase no guarda nulos ni nodos vacíos.
function podar(valor) {
  if (valor === null || typeof valor !== 'object') return valor;
  const hijos = Object.entries(valor).map(([k, v]) => [k, podar(v)]).filter(([, v]) => v !== null);
  return hijos.length > 0 ? Object.fromEntries(hijos) : null;
}

function crearSnapshot(key, valor) {
  return {
    key,
    val: () => structuredClone(valor),
    exists: () => valor !== null,
    numChildren: () => Object.keys(valor ?? {}).length,
    forEach: visitar => Object.keys(valor ?? {}).sort().forEach(k => visitar(crearSnapshot(k, valor[k]))),
  };
}

function crearBase(datos = {}) {
  let raiz = structuredClone(datos);
  let contador = 0;
  const listeners = new Set();

  const leer = partes => partes.reduce((nodo, parte) => nodo?.[parte] ?? null, raiz);

  function escribir(partes, valor) {
    comprobar(valor);
    const reemplazar = (nodo, [parte, ...resto]) =>
      parte === undefined ? valor : { ...nodo, [parte]: reemplazar(nodo?.[parte], resto) };
    raiz = podar(reemplazar(raiz, partes)) ?? {};
    listeners.forEach(l => l.avisar());
  }

  function ref(ruta) {
    const partes = ruta.split('/').filter(Boolean);
    const key = partes.at(-1);
    const snapshot = () => crearSnapshot(key, leer(partes));

    return {
      key,
      child: hija => ref(`${ruta}/${hija}`),
      push: () => ref(`${ruta}/-clave${String(++contador).padStart(4, '0')}`),
      once: async () => snapshot(),
      remove: async () => escribir(partes, null),

      // Como el SDK, prueba primero con null y repite con el valor real si no coincidía.
      async transaction(cambiar) {
        let nuevo = cambiar(null);
        if (nuevo !== undefined && leer(partes) !== null) nuevo = cambiar(snapshot().val());
        if (nuevo === undefined) return { committed: false, snapshot: snapshot() };
        escribir(partes, nuevo);
        return { committed: true, snapshot: snapshot() };
      },

      on(evento, alCambiar) {
        const listener = { ruta: partes.join('/'), alCambiar, avisar: () => alCambiar(snapshot()) };
        listeners.add(listener);
        setImmediate(() => listeners.has(listener) && listener.avisar());
        return alCambiar;
      },
      off(evento, alCambiar) {
        listeners.forEach(l => { if (l.alCambiar === alCambiar) listeners.delete(l); });
      },
    };
  }

  return { ref, rutasObservadas: () => [...listeners].map(l => l.ruta) };
}

// Los tokens de prueba tienen la forma "token-<uid>".
const auth = {
  async verifyIdToken(token) {
    if (!token.startsWith('token-')) throw new Error('Token inválido');
    return { uid: token.slice('token-'.length) };
  },
};

module.exports = { crearBase, auth };
