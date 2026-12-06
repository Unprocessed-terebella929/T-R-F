export default function handler(req, res) {
  const configured = String(process.env.INDEXNOW_PUBLIC_TOKEN || '').trim();
  const requested = String(req.query?.token || '').trim();
  if (!configured || requested !== configured) {
    return res.status(404).send('Not Found');
  }
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400');
  return res.status(200).send(configured);
}
