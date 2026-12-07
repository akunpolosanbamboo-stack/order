const API_KEY = process.env.NOMERIN_API_KEY || '';
const BASE_URL = process.env.NOMERIN_BASE_URL || 'https://api.nomerin.id';

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Idempotency-Key');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    const rawUrl = req.url || '';
    const parsedUrl = new URL(rawUrl, 'http://localhost');

    let subPath = parsedUrl.searchParams.get('path') || '';
    if (!subPath) {
      subPath = parsedUrl.pathname
        .replace(/^\/api\/proxy\/?/, '')
        .replace(/^\/api\/?/, '')
        .replace(/^\/+/, '');
    }

    const forwardParams = new URLSearchParams(parsedUrl.searchParams);
    forwardParams.delete('path');
    const qs = forwardParams.toString();
    const targetUrl = `${BASE_URL}/v1/${subPath}${qs ? `?${qs}` : ''}`;

    const authHeader = req.headers['authorization'] || (API_KEY ? `Bearer ${API_KEY}` : '');
    const headers = {
      ...(authHeader ? { 'Authorization': authHeader } : {}),
      'Accept': 'application/json'
    };

    const idem = req.headers['idempotency-key'];
    if (idem) {
      headers['Idempotency-Key'] = idem;
    }

    let bodyPayload;
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      headers['Content-Type'] = 'application/json';
      if (typeof req.body === 'string') {
        bodyPayload = req.body;
      } else if (req.body && Object.keys(req.body).length > 0) {
        bodyPayload = JSON.stringify(req.body);
      } else {
        bodyPayload = await new Promise((resolve) => {
          let chunks = '';
          req.on('data', (c) => { chunks += c; });
          req.on('end', () => resolve(chunks));
          req.on('error', () => resolve(''));
        });
      }
    }

    const upstream = await fetch(targetUrl, {
      method: req.method,
      headers,
      body: bodyPayload || undefined
    });

    const text = await upstream.text();
    res.status(upstream.status);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.send(text);
  } catch (err) {
    res.status(502);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.json({
      success: false,
      error: {
        code: 'VERCEL_PROXY_ERROR',
        message: err.message || 'Gagal menghubungi server API'
      }
    });
  }
};
