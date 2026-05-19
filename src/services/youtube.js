const axios = require('axios');
const BASE = 'https://www.googleapis.com/youtube/v3';

async function buscarEnYoutube(query, max = 8) {
  const search = await axios.get(`${BASE}/search`, {
    params: {
      key: process.env.YOUTUBE_API_KEY,
      q: `${query} music`,
      part: 'snippet',
      type: 'video',
      videoCategoryId: '10',
      maxResults: max,
    },
  });
  const ids = search.data.items.map(i => i.id.videoId).join(',');
  if (!ids) return [];

  const details = await axios.get(`${BASE}/videos`, {
    params: { key: process.env.YOUTUBE_API_KEY, id: ids, part: 'contentDetails,snippet' },
  });

  return details.data.items.map(v => ({
    id: v.id, fuente: 'youtube',
    titulo: v.snippet.title,
    artista: v.snippet.channelTitle,
    thumbnail: v.snippet.thumbnails?.medium?.url,
    videoId: v.id,
    url: `https://www.youtube.com/watch?v=${v.id}`,
  }));
}

module.exports = { buscarEnYoutube };