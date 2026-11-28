export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { action, title } = req.body || {};

  if (action === 'chapters' && title) {
    // 1. المحاولة الأولى: MangaUpdates (مع استبعاد الروايات)
    try {
      const muRes = await fetch('https://api.mangaupdates.com/v1/series/search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'ManhwaPro/1.0'
        },
        body: JSON.stringify({
          search: title,
          type: ['Manhwa', 'Manga', 'Manhua'],
          perpage: 5
        })
      });

      if (muRes.ok) {
        const muData = await muRes.json();
        const hit = (muData?.results || []).find((x) => Number(x?.record?.latest_chapter) > 0);
        if (hit) {
          return res.status(200).json({
            chapters: Number(hit.record.latest_chapter),
            completed: Boolean(hit.record.completed),
            source: 'MangaUpdates'
          });
        }
      }
    } catch (_) {}

    // 2. المحاولة الثانية (احتياطي): ComicK API
    try {
      const ckRes = await fetch(
        `https://api.comick.fun/v1.0/search?q=${encodeURIComponent(title)}&limit=5&tachiyomi=true`,
        { headers: { 'User-Agent': 'ManhwaPro/1.0' } }
      );

      if (ckRes.ok) {
        const ckList = await ckRes.json();
        const hit = (Array.isArray(ckList) ? ckList : []).find((x) => Number(x?.last_chapter) > 0);
        if (hit) {
          return res.status(200).json({
            chapters: Math.floor(Number(hit.last_chapter)),
            completed: hit.status === 2,
            source: 'ComicK'
          });
        }
      }
    } catch (_) {}

    return res.status(200).json({ chapters: 0, completed: false });
  }

  return res.status(400).json({ error: 'Invalid request' });
}
