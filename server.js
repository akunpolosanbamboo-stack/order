const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const API_KEY = process.env.NOMERIN_API_KEY || 'nmr_iFXx9ddtpzVCGlgFDxzlCmd1DDTgWRmM2phHQpu5';
const WEBHOOK_SECRET = process.env.NOMERIN_WEBHOOK_SECRET || '7b3ed0cc5922bf7fbee6338acd4bc4bd77051313aadd4184';
const BASE_URL = process.env.NOMERIN_BASE_URL || 'https://api.nomerin.id';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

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

async function handler(req, res) {
  const urlObj = new URL(req.url || '/', 'http://localhost');
  const pathname = urlObj.pathname;

  if (pathname.startsWith('/api/')) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Idempotency-Key');

    if (req.method === 'OPTIONS') {
      res.statusCode = 200;
      return res.end();
    }

    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const rawBody = Buffer.concat(chunks).toString('utf8');

    const subPath = pathname.replace(/^\/api\/?/, '').replace(/^\/+/, '');

    if (subPath === 'webhook' && req.method === 'POST') {
      const sig = req.headers['x-nomerin-signature'];
      res.setHeader('Content-Type', 'application/json');
      if (!verifySignature(WEBHOOK_SECRET, sig, rawBody)) {
        res.statusCode = 401;
        return res.end(JSON.stringify({ success: false, error: 'Invalid webhook signature' }));
      }
      res.statusCode = 200;
      return res.end(JSON.stringify({ received: true }));
    }

    const forwardParams = new URLSearchParams(urlObj.searchParams);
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
      if (req.method !== 'GET' && req.method !== 'HEAD' && rawBody) {
        headers['Content-Type'] = 'application/json';
        bodyPayload = rawBody;
      }

      const upstream = await fetch(targetUrl, {
        method: req.method,
        headers,
        body: bodyPayload
      });
      const text = await upstream.text();
      res.statusCode = upstream.status;
      res.setHeader('Content-Type', 'application/json');
      return res.end(text);
    } catch (err) {
      res.statusCode = 502;
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({
        success: false,
        error: { code: 'UPSTREAM_ERROR', message: err.message }
      }));
    }
  }

  const safeRel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  let filePath = path.join(__dirname, 'public', safeRel);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(__dirname, 'public', 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  res.statusCode = 200;
  res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
  fs.createReadStream(filePath).pipe(res);
}

if (require.main === module) {
  const port = process.env.PORT || 3000;
  http.createServer(handler).listen(port, () => {
    console.log(`Server running on http://localhost:${port}`);
  });
}

module.exports = handler;
