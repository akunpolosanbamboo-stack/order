const crypto = require('crypto');

const WEBHOOK_SECRET = process.env.NOMERIN_WEBHOOK_SECRET || '7b3ed0cc5922bf7fbee6338acd4bc4bd77051313aadd4184';

function verifySignature(secret, header, rawBody, tolerance = 300) {
  if (!header) return false;
  const parts = Object.fromEntries(
    String(header)
      .split(',')
      .map((p) => {
        const idx = p.indexOf('=');
        return [p.slice(0, idx), p.slice(idx + 1)];
      })
  );
  if (!parts.t || !parts.v1) return false;
  if (Math.abs(Date.now() / 1000 - Number(parts.t)) > tolerance) return false;

  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${parts.t}.`)
    .update(rawBody)
    .digest('hex');

  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(parts.v1));
  } catch {
    return false;
  }
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const rawBody = typeof req.body === 'string'
    ? req.body
    : JSON.stringify(req.body || {});
  const sig = req.headers['x-nomerin-signature'];

  if (!verifySignature(WEBHOOK_SECRET, sig, rawBody)) {
    return res.status(401).json({ success: false, error: 'Invalid webhook signature' });
  }

  return res.status(200).json({ received: true });
};
