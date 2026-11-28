module.exports = async function handler(req, res) {
  const title = (req.body && req.body.title) || (req.query && req.query.title);
  const action = (req.body && req.body.action) || (req.query && req.query.title ? 'chapters' : '');

  if (action === 'chapters' && title) {
    let muStatus = null;

    // 1. MangaUpdates (بحث ثم جلب تفاصيل العمل بالـ series_id)
    try {
      const searchRes = await fetch('https://api.mangaupdates.com/v1/series/search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'User-Agent': 'Mozilla/5.0'
        },
        body: JSON.stringify({ search: title, perpage: 10 })
      });
      muStatus = searchRes.status;

      if (searchRes.ok) {
        const searchData = await searchRes.json();
        const results = searchData?.results || [];
        const pick =
          results.find((x) => x?.record?.type !== 'Novel' && x?.record?.series_id) ||
          results.find((x) => x?.record?.series_id);

        if (pick?.record?.latest_chapter > 0) {
          return res.status(200).json({
            chapters: Number(pick.record.latest_chapter),
            completed: Boolean(pick.record.completed),
            source: 'MangaUpdates'
          });
        }

        if (pick?.record?.series_id) {
          const detailRes = await fetch(`https://api.mangaupdates.com/v1/series/${pick.record.series_id}`, {
            headers: { 'Accept': 'application/json', 'User-Agent': 'Mozilla/5.0' }
          });
          if (detailRes.ok) {
            const detail = await detailRes.json();
            const ch = Number(detail?.latest_chapter || 0);
            if (ch > 0) {
              return res.status(200).json({
                chapters: ch,
                completed: Boolean(detail?.completed),
                source: 'MangaUpdates-Detail'
              });
            }
          }
        }
      }
    } catch (_) {}

    // 2. احتياطي: MangaDex API
    try {
      const mdRes = await fetch(
        `https://api.mangadex.org/manga?title=${encodeURIComponent(title)}&limit=3&order[relevance]=desc`,
        { headers: { 'User-Agent': 'ManhwaPro/1.0' } }
      );
      if (mdRes.ok) {
        const mdData = await mdRes.json();
        const manga = mdData?.data?.[0];
        if (manga) {
          const lastCh = parseFloat(manga.attributes?.lastChapter);
          if (lastCh > 0) {
            return res.status(200).json({
              chapters: Math.floor(lastCh),
              completed: manga.attributes?.status === 'completed',
              source: 'MangaDex'
            });
          }
          const feedRes = await fetch(
            `https://api.mangadex.org/manga/${manga.id}/feed?limit=1&order[chapter]=desc`,
            { headers: { 'User-Agent': 'ManhwaPro/1.0' } }
          );
          if (feedRes.ok) {
            const feedData = await feedRes.json();
            const feedCh = parseFloat(feedData?.data?.[0]?.attributes?.chapter);
            if (feedCh > 0) {
              return res.status(200).json({
                chapters: Math.floor(feedCh),
                completed: manga.attributes?.status === 'completed',
                source: 'MangaDex-Feed'
              });
            }
          }
        }
      }
    } catch (_) {}

    return res.status(200).json({ chapters: 0, completed: false, muStatus });
  }

  return res.status(400).json({ error: 'Invalid request' });
};
