const crypto = require('crypto');

const API_KEY = process.env.NOMERIN_API_KEY || 'nmr_iFXx9ddtpzVCGlgFDxzlCmd1DDTgWRmM2phHQpu5';
const WEBHOOK_SECRET = process.env.NOMERIN_WEBHOOK_SECRET || '7b3ed0cc5922bf7fbee6338acd4bc4bd77051313aadd4184';
const BASE_URL = process.env.NOMERIN_BASE_URL || 'https://api.nomerin.id';

function verifySignature(secret, header, rawBody, tolerance = 300) {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(',').map(p => p.split('=')));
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
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Idempotency-Key');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // Extract sub-path from query or URL
  const rawUrl = req.url || '';
  const urlObj = new URL(rawUrl, 'http://localhost');
  let subPath = urlObj.searchParams.get('path') || '';
  if (!subPath) {
    subPath = urlObj.pathname.replace(/^\/api\/?/, '');
  }
  subPath = subPath.replace(/^\/+/, '');

  // Handle Webhook endpoint: /api/webhook
  if (subPath === 'webhook' && req.method === 'POST') {
    const signature = req.headers['x-nomerin-signature'];
    const rawBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
    if (!verifySignature(WEBHOOK_SECRET, signature, rawBody)) {
      return res.status(401).json({ success: false, error: 'Invalid webhook signature' });
    }
    return res.status(200).json({ received: true });
  }

  // Build query string excluding internal 'path' param
  const forwardParams = new URLSearchParams();
  for (const [key, value] of urlObj.searchParams.entries()) {
    if (key !== 'path') forwardParams.append(key, value);
  }
  const qs = forwardParams.toString() ? `?${forwardParams.toString()}` : '';
  const targetUrl = `${BASE_URL}/v1/${subPath}${qs}`;

  try {
    const headers = {
      'Authorization': `Bearer ${API_KEY}`,
      'Accept': 'application/json'
    };

    if (req.headers['idempotency-key']) {
      headers['Idempotency-Key'] = req.headers['idempotency-key'];
    }

    let bodyPayload = undefined;
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.body) {
      headers['Content-Type'] = 'application/json';
      bodyPayload = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
    }

    const upstream = await fetch(targetUrl, {
      method: req.method,
      headers,
      body: bodyPayload
    });

    const text = await upstream.text();
    res.setHeader('Content-Type', 'application/json');
    return res.status(upstream.status).send(text);
  } catch (err) {
    return res.status(502).json({
      success: false,
      error: {
        code: 'UPSTREAM_ERROR',
        message: `Gagal menghubungi server Nomerin: ${err.message}`
      }
    });
  }
};
