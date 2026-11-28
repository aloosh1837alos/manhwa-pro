module.exports = async function handler(req, res) {
  const title = (req.body && req.body.title) || (req.query && req.query.title);
  const action = (req.body && req.body.action) || (req.query && req.query.title ? 'chapters' : '');

  if (action === 'chapters' && title) {
    try {
      const muRes = await fetch('https://api.mangaupdates.com/v1/series/search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'ManhwaPro/1.0'
        },
        body: JSON.stringify({ search: title, perpage: 10 })
      });

      if (muRes.ok) {
        const muData = await muRes.json();
        const results = muData?.results || [];
        const hit =
          results.find((x) => x?.record?.type !== 'Novel' && Number(x?.record?.latest_chapter) > 0) ||
          results.find((x) => Number(x?.record?.latest_chapter) > 0);

        if (hit) {
          return res.status(200).json({
            chapters: Number(hit.record.latest_chapter),
            completed: Boolean(hit.record.completed),
            title: hit.record.title
          });
        }
      }
    } catch (err) {
      return res.status(200).json({ chapters: 0, error: err.message });
    }

    return res.status(200).json({ chapters: 0, completed: false });
  }

  return res.status(400).json({ error: 'Invalid request' });
};
