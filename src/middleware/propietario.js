const { ErrorHttp } = require('../errores');

function soloPropietario({ cola, auth }) {
  return async (req, res, next) => {
    const [, token] = req.headers.authorization?.match(/^Bearer (.+)$/) ?? [];
    if (!token) throw new ErrorHttp(401, 'Token requerido');

    const usuario = await auth.verifyIdToken(token).catch(() => {
      throw new ErrorHttp(401, 'Token inválido');
    });

    const { propietario } = await cola.obtenerInfo(req.params.salaId);
    if (propietario !== usuario.uid) throw new ErrorHttp(403, 'No administras esta sala');
    next();
  };
}

module.exports = { soloPropietario };
