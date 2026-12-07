require('dotenv').config();
const express = require('express');
const crypto = require('crypto');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const API_KEY = process.env.NOMERIN_API_KEY || 'nmr_iFXx9ddtpzVCGlgFDxzlCmd1DDTgWRmM2phHQpu5';
const WEBHOOK_SECRET = process.env.NOMERIN_WEBHOOK_SECRET || '7b3ed0cc5922bf7fbee6338acd4bc4bd77051313aadd4184';
const BASE_URL = process.env.NOMERIN_BASE_URL || 'https://api.nomerin.id';

app.use(cors());

// Raw body capture for Webhook HMAC verification
app.use('/api/webhook', express.raw({ type: 'application/json' }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// In-memory store for recent webhook events (for live UI updates if webhook is configured)
const recentWebhooks = [];
const processedDeliveries = new Set();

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

// Webhook endpoint: POST /api/webhook
app.post('/api/webhook', (req, res) => {
  const signature = req.headers['x-nomerin-signature'];
  const deliveryId = req.headers['x-nomerin-delivery'];
  const eventType = req.headers['x-nomerin-event'];
  const rawBody = req.body;

  if (!verifySignature(WEBHOOK_SECRET, signature, rawBody)) {
    return res.status(401).json({ success: false, error: 'Invalid webhook signature' });
  }

  // Reply 200 immediately per documentation
  res.status(200).json({ received: true });

  // Async processing & deduplication
  setImmediate(() => {
    try {
      if (deliveryId && processedDeliveries.has(deliveryId)) return;
      if (deliveryId) processedDeliveries.add(deliveryId);

      const payload = JSON.parse(rawBody.toString('utf8'));
      const dedupeKey = payload.order
        ? `${payload.order.id}-${payload.order.status}-${payload.order.otp_code || ''}`
        : deliveryId;

      if (dedupeKey && processedDeliveries.has(dedupeKey)) return;
      if (dedupeKey) processedDeliveries.add(dedupeKey);

      recentWebhooks.unshift({
        event: eventType || payload.event,
        received_at: new Date().toISOString(),
        data: payload
      });
      if (recentWebhooks.length > 50) recentWebhooks.pop();
    } catch (err) {
      console.error('Webhook parse error:', err.message);
    }
  });
});

// Helper to forward requests to Nomerin API
async function forwardToNomerin(endpoint, options = {}) {
  const url = `${BASE_URL}${endpoint}`;
  const headers = {
    'Authorization': `Bearer ${API_KEY}`,
    'Accept': 'application/json',
    ...(options.headers || {})
  };

  const response = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined
  });

  const data = await response.json();
  return {
    status: response.status,
    rateLimit: {
      limit: response.headers.get('x-ratelimit-limit'),
      remaining: response.headers.get('x-ratelimit-remaining'),
      reset: response.headers.get('x-ratelimit-reset'),
      retryAfter: response.headers.get('retry-after')
    },
    data
  };
}

// 1. GET Balance
app.get('/api/balance', async (req, res) => {
  try {
    const result = await forwardToNomerin('/v1/balance');
    res.status(result.status).json(result.data);
  } catch (err) {
    res.status(500).json({ success: false, error: { code: 'PROXY_ERROR', message: err.message } });
  }
});

// 2. GET Services
app.get('/api/services', async (req, res) => {
  try {
    const result = await forwardToNomerin('/v1/services');
    res.status(result.status).json(result.data);
  } catch (err) {
    res.status(500).json({ success: false, error: { code: 'PROXY_ERROR', message: err.message } });
  }
});

// 3. GET Countries
app.get('/api/countries', async (req, res) => {
  try {
    const { service_id } = req.query;
    const result = await forwardToNomerin(`/v1/countries?service_id=${encodeURIComponent(service_id)}`);
    res.status(result.status).json(result.data);
  } catch (err) {
    res.status(500).json({ success: false, error: { code: 'PROXY_ERROR', message: err.message } });
  }
});

// 4. GET Offers
app.get('/api/offers', async (req, res) => {
  try {
    const { service_id, country_id } = req.query;
    const result = await forwardToNomerin(
      `/v1/offers?service_id=${encodeURIComponent(service_id)}&country_id=${encodeURIComponent(country_id)}`
    );
    res.status(result.status).json(result.data);
  } catch (err) {
    res.status(500).json({ success: false, error: { code: 'PROXY_ERROR', message: err.message } });
  }
});

// 5. POST Create Order
app.post('/api/orders', async (req, res) => {
  try {
    const idempotencyKey = req.headers['idempotency-key'] || `web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const result = await forwardToNomerin('/v1/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey
      },
      body: req.body
    });
    res.status(result.status).json(result.data);
  } catch (err) {
    res.status(500).json({ success: false, error: { code: 'PROXY_ERROR', message: err.message } });
  }
});

// 6. GET Single Order
app.get('/api/orders/:id', async (req, res) => {
  try {
    const result = await forwardToNomerin(`/v1/orders/${encodeURIComponent(req.params.id)}`);
    res.status(result.status).json(result.data);
  } catch (err) {
    res.status(500).json({ success: false, error: { code: 'PROXY_ERROR', message: err.message } });
  }
});

// 7. GET Orders History
app.get('/api/orders', async (req, res) => {
  try {
    const params = new URLSearchParams();
    if (req.query.status) params.append('status', req.query.status);
    if (req.query.external_id) params.append('external_id', req.query.external_id);
    if (req.query.before_id) params.append('before_id', req.query.before_id);
    if (req.query.limit) params.append('limit', req.query.limit);
    const qs = params.toString() ? `?${params.toString()}` : '';
    const result = await forwardToNomerin(`/v1/orders${qs}`);
    res.status(result.status).json(result.data);
  } catch (err) {
    res.status(500).json({ success: false, error: { code: 'PROXY_ERROR', message: err.message } });
  }
});

// 8. POST Cancel Order
app.post('/api/orders/:id/cancel', async (req, res) => {
  try {
    const result = await forwardToNomerin(`/v1/orders/${encodeURIComponent(req.params.id)}/cancel`, {
      method: 'POST'
    });
    res.status(result.status).json(result.data);
  } catch (err) {
    res.status(500).json({ success: false, error: { code: 'PROXY_ERROR', message: err.message } });
  }
});

// 9. GET Recent Webhooks
app.get('/api/webhooks/recent', (req, res) => {
  res.json({ success: true, data: recentWebhooks });
});

app.listen(PORT, () => {
  console.log(`Nomerin Liquid Glass Web running at http://localhost:${PORT}`);
});
