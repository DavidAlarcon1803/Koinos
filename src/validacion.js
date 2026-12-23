// Los ids forman parte de rutas de Firebase: una barra o un punto apuntarían a otro nodo.
const esIdValido = id => typeof id === 'string' && /^[\w-]{1,64}$/.test(id);

module.exports = { esIdValido };
