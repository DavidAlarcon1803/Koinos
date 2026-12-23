const http = require('./http');
const { ErrorHttp } = require('../errores');

const BASE = 'https://www.googleapis.com/youtube/v3';

async function consultar(recurso, params) {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) throw new ErrorHttp(503, 'YouTube no está configurado', 'sin clave');
  const res = await http.get(`${BASE}/${recurso}`, { params: { key, part: 'snippet', ...params } });
  return res.data.items;
}

async function obtenerVideos(ids) {
  const videos = await consultar('videos', { id: ids.join(','), part: 'snippet,status' });
  return videos.filter(v => v.status.embeddable).map(v => ({
    id: v.id,
    fuente: 'youtube',
    titulo: v.snippet.title,
    artista: v.snippet.channelTitle,
    thumbnail: v.snippet.thumbnails?.medium?.url ?? null,
    videoId: v.id,
    url: `https://www.youtube.com/watch?v=${v.id}`,
  }));
}

async function buscar(query, max) {
  const encontrados = await consultar('search', {
    q: `${query} music`,
    type: 'video',
    videoCategoryId: '10',
    videoEmbeddable: 'true',
    maxResults: max,
  });
  if (encontrados.length === 0) return [];
  // La búsqueda devuelve los títulos con entidades HTML; el detalle del video no.
  return obtenerVideos(encontrados.map(v => v.id.videoId));
}

async function obtener(id) {
  const [video] = await obtenerVideos([id]);
  return video ?? null;
}

module.exports = { formatoId: /^[\w-]{11}$/, buscar, obtener };
