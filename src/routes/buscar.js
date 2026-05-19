const router = require('express').Router();
const { buscarEnYoutube } = require('../services/youtube');
const { buscarEnSpotify } = require('../services/spotify');

router.get('/', async (req, res) => {
  const { q, fuente = 'ambas' } = req.query;
  if (!q || q.trim().length < 2)
    return res.status(400).json({ error: 'Escribe al menos 2 caracteres' });

  const resultado = { youtube: [], spotify: [] };
  const tareas = [];
  if (fuente === 'youtube' || fuente === 'ambas')
    tareas.push(buscarEnYoutube(q, 6).then(r => resultado.youtube = r).catch(() => {}));
  if (fuente === 'spotify' || fuente === 'ambas')
    tareas.push(buscarEnSpotify(q, 6).then(r => resultado.spotify = r).catch(() => {}));

  await Promise.all(tareas);
  res.json({ query: q, resultados: resultado });
});

module.exports = router;