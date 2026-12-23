const { Router } = require('express');
const { ErrorHttp } = require('../errores');
const { limitePorMinuto } = require('../middleware/limite');
const { FUENTES, buscar } = require('../services/catalogo');

function rutasBuscar() {
  const router = Router();

  router.get('/', limitePorMinuto(60), async (req, res) => {
    const { q, fuente = 'ambas' } = req.query;
    const consulta = typeof q === 'string' ? q.trim() : '';
    if (consulta.length < 2 || consulta.length > 100)
      throw new ErrorHttp(400, 'La búsqueda debe tener entre 2 y 100 caracteres');
    if (fuente !== 'ambas' && !FUENTES.includes(fuente))
      throw new ErrorHttp(400, 'La fuente debe ser youtube, spotify o ambas');

    const elegidas = fuente === 'ambas' ? FUENTES : [fuente];
    const resultados = { youtube: [], spotify: [] };
    const errores = {};

    await Promise.all(elegidas.map(async f => {
      try {
        resultados[f] = await buscar(f, consulta);
      } catch (e) {
        console.error(`Búsqueda en ${f}:`, e.detalle ?? e);
        errores[f] = 'no_disponible';
      }
    }));

    if (Object.keys(errores).length === elegidas.length)
      return res.status(502).json({ error: 'No se pudo completar la búsqueda', errores });
    res.json({ query: consulta, resultados, errores });
  });

  return router;
}

module.exports = rutasBuscar;
