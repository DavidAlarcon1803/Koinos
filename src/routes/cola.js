const router = require('express').Router({ mergeParams: true });
const { soloAdmin, extraerIP } = require('../middleware/auth');
const { obtenerCola, agregarCancion, siguienteCancion, eliminarCancion } = require('../services/queue');

router.get('/', async (req, res) => {
  try {
    const cola = await obtenerCola(req.params.salaId);
    res.json({ cola, total: cola.length });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

router.post('/', extraerIP, async (req, res) => {
  const { fuente, id, titulo, artista, thumbnail, videoId, uri, previewUrl } = req.body;
  if (!fuente || !id || !titulo || !artista)
    return res.status(400).json({ error: 'Faltan campos requeridos' });
  try {
    const cancion = await agregarCancion(req.params.salaId,
      { fuente, id, titulo, artista, thumbnail, videoId, uri, previewUrl },
      req.ipCliente);
    res.status(201).json({ mensaje: 'Canción agregada', cancion });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

router.post('/siguiente', soloAdmin, async (req, res) => {
  try {
    const sig = await siguienteCancion(req.params.salaId);
    res.json({ cancion: sig });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

router.delete('/:cancionId', soloAdmin, async (req, res) => {
  try {
    await eliminarCancion(req.params.salaId, req.params.cancionId);
    res.json({ mensaje: 'Eliminada' });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

module.exports = router;