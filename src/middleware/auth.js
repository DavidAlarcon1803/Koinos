const { auth } = require('../config/firebase');

async function soloAdmin(req, res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token requerido' });
  }
  try {
    const decoded = await auth.verifyIdToken(header.split('Bearer ')[1]);
    req.usuario = decoded;
    next();
  } catch {
    return res.status(403).json({ error: 'Token inválido' });
  }
}

function extraerIP(req, res, next) {
  req.ipCliente =
    req.headers['x-forwarded-for']?.split(',')[0].trim() ||
    req.socket?.remoteAddress || 'unknown';
  next();
}

module.exports = { soloAdmin, extraerIP };