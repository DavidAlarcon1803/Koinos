const http = require('./http');
const { ErrorHttp } = require('../errores');

const BASE = 'https://api.spotify.com/v1';
const MERCADO = 'CO';

let cache = { token: null, expira: 0 };
let tokenEnCurso = null;

async function pedirToken() {
  const { SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: secreto } = process.env;
  if (!id || !secreto) throw new ErrorHttp(503, 'Spotify no está configurado', 'sin credenciales');

  const res = await http.post(
    'https://accounts.spotify.com/api/token',
    'grant_type=client_credentials',
    { headers: { Authorization: `Basic ${Buffer.from(`${id}:${secreto}`).toString('base64')}` } }
  );
  cache = { token: res.data.access_token, expira: Date.now() + (res.data.expires_in - 60) * 1000 };
  return cache.token;
}

async function obtenerToken() {
  if (Date.now() < cache.expira) return cache.token;
  tokenEnCurso ??= pedirToken().finally(() => { tokenEnCurso = null; });
  return tokenEnCurso;
}

async function consultar(ruta, params) {
  const token = await obtenerToken();
  try {
    const res = await http.get(`${BASE}/${ruta}`, {
      headers: { Authorization: `Bearer ${token}` },
      params: { market: MERCADO, ...params },
    });
    return res.data;
  } catch (e) {
    if (e.detalle === 401) cache.expira = 0;
    throw e;
  }
}

const aCancion = t => ({
  id: t.id,
  fuente: 'spotify',
  titulo: t.name,
  artista: t.artists.map(a => a.name).join(', '),
  thumbnail: t.album.images?.[1]?.url ?? null,
  uri: t.uri,
  previewUrl: t.preview_url ?? null,
  url: t.external_urls.spotify,
});

async function buscar(query, max) {
  const { tracks } = await consultar('search', { q: query, type: 'track', limit: max });
  return tracks.items.map(aCancion);
}

async function obtener(id) {
  try {
    return aCancion(await consultar(`tracks/${id}`));
  } catch (e) {
    if (e.detalle === 404) return null;
    throw e;
  }
}

module.exports = { formatoId: /^[A-Za-z0-9]{22}$/, buscar, obtener };
