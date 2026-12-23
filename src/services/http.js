const axios = require('axios');
const { ErrorHttp } = require('../errores');

const http = axios.create({ timeout: 5000 });

// El error de Axios incluye las credenciales de la petición; aquí se descarta para que no llegue a los logs.
http.interceptors.response.use(undefined, e => {
  throw new ErrorHttp(502, 'El proveedor de música no respondió', e.response?.status ?? e.code);
});

module.exports = http;
