const { rateLimit } = require('express-rate-limit');

const limitePorMinuto = limit => rateLimit({
  windowMs: 60_000,
  limit,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Demasiadas peticiones, espera un momento' },
});

module.exports = { limitePorMinuto };
