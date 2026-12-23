const { Router } = require('express');
const { ErrorHttp } = require('../errores');
const { limitePorMinuto } = require('../middleware/limite');
const { soloPropietario } = require('../middleware/propietario');
const { esIdValido } = require('../validacion');

function validarId(req, res, next, id) {
  if (!esIdValido(id)) throw new ErrorHttp(400, 'Identificador no válido');
  next();
}

function rutasCola({ cola, auth }) {
  const router = Router();
  const autorizar = soloPropietario({ cola, auth });

  router.param('salaId', validarId);
  router.param('cancionId', validarId);

  router.get('/:salaId/cola', async (req, res) => {
    const canciones = await cola.obtener(req.params.salaId);
    res.json({ cola: canciones, total: canciones.length });
  });

  router.post('/:salaId/cola', limitePorMinuto(20), async (req, res) => {
    const { fuente, id } = req.body ?? {};
    const cancion = await cola.agregar(req.params.salaId, fuente, id);
    res.status(201).json({ mensaje: 'Canción agregada', cancion });
  });

  router.post('/:salaId/cola/siguiente', autorizar, async (req, res) => {
    const actualId = req.body?.actualId ?? null;
    if (actualId !== null && !esIdValido(actualId))
      throw new ErrorHttp(400, 'Identificador no válido');
    res.json({ cancion: await cola.avanzar(req.params.salaId, actualId) });
  });

  router.delete('/:salaId/cola/:cancionId', autorizar, async (req, res) => {
    await cola.eliminar(req.params.salaId, req.params.cancionId);
    res.json({ mensaje: 'Eliminada' });
  });

  return router;
}

module.exports = rutasCola;
