class ErrorHttp extends Error {
  constructor(estado, mensaje, detalle) {
    super(mensaje);
    this.estado = estado;
    this.detalle = detalle;
  }
}

function manejarErrores(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err instanceof ErrorHttp) {
    if (err.estado >= 500) console.error(`${req.method} ${req.path}: ${err.message} (${err.detalle})`);
    return res.status(err.estado).json({ error: err.message });
  }
  // Errores de Express y body-parser: JSON mal formado, cuerpo demasiado grande, URL inválida.
  if (err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ error: 'Petición no válida' });
  }
  console.error(err);
  res.status(500).json({ error: 'Error interno' });
}

module.exports = { ErrorHttp, manejarErrores };
