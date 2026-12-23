const { AxiosError } = require('axios');
const http = require('../../src/services/http');

Object.assign(process.env, {
  YOUTUBE_API_KEY: 'clave-secreta',
  SPOTIFY_CLIENT_ID: 'cliente',
  SPOTIFY_CLIENT_SECRET: 'secreto',
});

const video = id => ({
  id,
  status: { embeddable: id !== NO_INCRUSTABLE },
  snippet: { title: `Video ${id}`, channelTitle: 'Canal', thumbnails: { medium: { url: 'https://i.ytimg.com/a.jpg' } } },
});

// Sin carátula ni vista previa: Spotify no siempre las envía.
const pista = id => ({
  id,
  name: `Pista ${id}`,
  artists: [{ name: 'Una' }, { name: 'Dos' }],
  album: { images: [] },
  uri: `spotify:track:${id}`,
  external_urls: { spotify: `https://open.spotify.com/track/${id}` },
});

const VIDEO = 'dQw4w9WgXcQ';
const PISTA = '4uLU6hMCjMI75M1A2tKUQC';
const INEXISTENTE = 'noExiste123';
const NO_INCRUSTABLE = 'bloqueado12';

const respuestas = {
  '/youtube/v3/search': () => ({ items: [{ id: { videoId: VIDEO } }] }),
  '/youtube/v3/videos': ({ id }) => ({ items: id === INEXISTENTE ? [] : id.split(',').map(video) }),
  '/api/token': () => ({ access_token: 'token', expires_in: 3600 }),
  '/v1/search': () => ({ tracks: { items: [pista(PISTA)] } }),
  [`/v1/tracks/${PISTA}`]: () => pista(PISTA),
};

const peticiones = [];
const fallos = new Map();

http.defaults.adapter = async config => {
  const { host, pathname } = new URL(config.url);
  peticiones.push({ pathname, timeout: config.timeout });

  const status = fallos.get(host) ?? (respuestas[pathname] ? 200 : 404);
  const respuesta = { status, config, headers: {}, data: {} };
  if (status !== 200) throw new AxiosError(`Error ${status}`, 'ERR_BAD_REQUEST', config, null, respuesta);
  return { ...respuesta, data: respuestas[pathname](config.params) };
};

module.exports = { VIDEO, PISTA, INEXISTENTE, NO_INCRUSTABLE, peticiones, fallos };
