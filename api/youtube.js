// GET /api/youtube?q=...  Searches YouTube for vegetarian recipe videos.
// Needs YOUTUBE_API_KEY. Without it the app sends people to youtube.com instead.
const hits = new Map();
const decode = (s) => s.replace(/&(amp|quot|lt|gt|#39);/g, (_, e) => ({ amp: '&', quot: '"', lt: '<', gt: '>', '#39': "'" })[e]);

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'method' });
  const q = typeof req.query?.q === 'string' ? req.query.q.trim().slice(0, 90) : '';
  if (!q) return res.status(400).json({ error: 'empty' });
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return res.status(503).json({ error: 'nokey' });
  const ip = String(req.headers['x-forwarded-for'] ?? 'local').split(',')[0];
  const now = Date.now(); const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= 6) return res.status(429).json({ error: 'slow' });
  hits.set(ip, [...recent, now]); if (hits.size > 5000) hits.clear();
  const lang = ['en', 'hi', 'gu'].includes(req.query.lang) ? req.query.lang : null;
  const url = new URL('https://www.googleapis.com/youtube/v3/search');
  const params = { part: 'snippet', type: 'video', maxResults: '10', safeSearch: 'strict', regionCode: 'IN', q: /recipe|रेसिपी|રેસીપી/i.test(q) ? `veg ${q}` : `veg ${q} recipe`, ...(lang && { relevanceLanguage: lang }) };
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  try {
    const r = await fetch(url, { headers: { 'X-goog-api-key': key }, signal: AbortSignal.timeout(8000) });
    const body = await r.json();
    if (!r.ok) {
      const reason = body?.error?.errors?.[0]?.reason ?? '';
      console.log(JSON.stringify({ youtube: r.status, reason }));
      return res.status(r.status === 429 || /quota|rateLimit/i.test(reason) ? 429 : 502).json({ error: /quota|rateLimit/i.test(reason) || r.status === 429 ? 'quota' : 'youtube' });
    }
    res.setHeader('Cache-Control', 's-maxage=86400');
    return res.status(200).json({ items: (body.items ?? []).filter((i) => i.id?.videoId).map((i) => ({ id: i.id.videoId, title: decode(i.snippet.title), channel: decode(i.snippet.channelTitle) })) });
  } catch { return res.status(502).json({ error: 'youtube' }); }
}
