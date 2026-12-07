(() => {
  const DEFAULT_API_KEY = 'nmr_iFXx9ddtpzVCGlgFDxzlCmd1DDTgWRmM2phHQpu5';
  const DIRECT_BASE_URL = 'https://api.nomerin.id';

  const state = {
    mode: localStorage.getItem('nomerin_mode') || 'auto', // 'auto' | 'proxy' | 'direct'
    resolvedMode: 'proxy',
    apiKey: localStorage.getItem('nomerin_api_key') || DEFAULT_API_KEY,
    balance: null,
    services: [],
    countries: [],
    offers: [],
    selectedService: null,
    selectedCountry: null,
    selectedOffer: null,
    activeOrders: [],
    historyOrders: [],
    historyStatusFilter: '',
    historyExternalFilter: '',
    historyNextBeforeId: null,
    historyHasMore: false,
    pollingTimer: null,
    countdownTimer: null
  };

  // DOM References
  const el = {
    statusDot: document.getElementById('api-status-dot'),
    balanceValue: document.getElementById('balance-value'),
    balanceCard: document.getElementById('balance-card'),
    refreshBalanceBtn: document.getElementById('refresh-balance-btn'),
    segmentBtns: document.querySelectorAll('.segment-btn'),
    segmentIndicator: document.getElementById('segment-indicator'),
    tabViews: document.querySelectorAll('.tab-view'),
    activeCountBadge: document.getElementById('active-count-badge'),

    // Order form
    orderForm: document.getElementById('order-form'),
    serviceSearch: document.getElementById('service-search'),
    clearServiceBtn: document.getElementById('clear-service-btn'),
    serviceCount: document.getElementById('service-count'),
    serviceList: document.getElementById('service-list'),

    countrySearch: document.getElementById('country-search'),
    countryCount: document.getElementById('country-count'),
    countryList: document.getElementById('country-list'),

    offerStatus: document.getElementById('offer-status'),
    offersList: document.getElementById('offers-list'),
    externalIdInput: document.getElementById('external-id-input'),
    selectedPriceDisplay: document.getElementById('selected-price-display'),
    selectedSummaryText: document.getElementById('selected-summary-text'),
    submitOrderBtn: document.getElementById('submit-order-btn'),

    // Active orders
    refreshActiveBtn: document.getElementById('refresh-active-btn'),
    lookupOrderForm: document.getElementById('lookup-order-form'),
    lookupOrderId: document.getElementById('lookup-order-id'),
    lookupResultContainer: document.getElementById('lookup-result-container'),
    activeOrdersList: document.getElementById('active-orders-list'),

    // History
    refreshHistoryBtn: document.getElementById('refresh-history-btn'),
    historyStatusFilters: document.querySelectorAll('#history-status-filters .filter-chip'),
    historyExternalSearch: document.getElementById('history-external-search'),
    historyOrdersList: document.getElementById('history-orders-list'),
    loadMoreHistoryBtn: document.getElementById('load-more-history-btn'),

    // Footer & Settings
    connectionModeLabel: document.getElementById('connection-mode-label'),
    toggleConfigBtn: document.getElementById('toggle-config-btn'),
    gatewayDrawer: document.getElementById('gateway-drawer'),
    gatewayModeSelect: document.getElementById('gateway-mode-select'),
    customApiKey: document.getElementById('custom-api-key'),
    saveGatewayBtn: document.getElementById('save-gateway-btn'),
    toastStack: document.getElementById('toast-stack')
  };

  // Formatters
  function formatIDR(amount) {
    if (amount === null || amount === undefined || isNaN(amount)) return 'Rp —';
    return 'Rp ' + Number(amount).toLocaleString('id-ID');
  }

  function formatDateTime(isoString) {
    if (!isoString) return '—';
    const d = new Date(isoString);
    return d.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  }

  function translateStatus(status) {
    const map = {
      processing: 'Diproses',
      waiting_otp: 'Menunggu OTP',
      success: 'Berhasil',
      refunded: 'Refund',
      failed: 'Gagal'
    };
    return map[status] || status;
  }

  function showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'glass-toast';
    toast.textContent = message;
    el.toastStack.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(-10px)';
      toast.style.transition = 'all 0.25s ease';
      setTimeout(() => toast.remove(), 260);
    }, 3400);
  }

  function copyText(text, label = 'Teks') {
    if (!text) return;
    navigator.clipboard.writeText(String(text)).then(() => {
      showToast(`${label} berhasil disalin ke papan klip.`);
    }).catch(() => {
      showToast(`Gagal menyalin ${label}.`);
    });
  }

  // Unified API Client (Supports Proxy Server & Direct Fallback)
  async function apiRequest(path, options = {}) {
    const useDirect = state.resolvedMode === 'direct';
    const url = useDirect ? `${DIRECT_BASE_URL}/v1${path}` : `/api${path}`;

    const headers = {
      'Accept': 'application/json',
      ...(options.headers || {})
    };

    if (useDirect) {
      headers['Authorization'] = `Bearer ${state.apiKey}`;
    }

    if (options.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    const res = await fetch(url, {
      method: options.method || 'GET',
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined
    });

    const json = await res.json();
    if (!res.ok || !json.success) {
      const errCode = json?.error?.code || `HTTP_${res.status}`;
      const errMsg = json?.error?.message || 'Terjadi kesalahan pada permintaan API.';
      const err = new Error(errMsg);
      err.code = errCode;
      err.details = json?.error?.details;
      throw err;
    }
    return json;
  }

  async function detectGatewayMode() {
    if (state.mode === 'direct') {
      state.resolvedMode = 'direct';
      el.connectionModeLabel.textContent = 'Mode Koneksi: Langsung (api.nomerin.id)';
      return;
    }

    if (window.location.protocol === 'file:') {
      state.resolvedMode = 'direct';
      el.connectionModeLabel.textContent = 'Mode Koneksi: Langsung (File Lokal)';
      return;
    }

    try {
      const probe = await fetch('/api/balance');
      const contentType = probe.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        state.resolvedMode = 'proxy';
        el.connectionModeLabel.textContent = 'Mode Koneksi: Server Proxy Lokal Aktif';
        return;
      }
    } catch (_) {
      // Fallback to direct
    }

    state.resolvedMode = 'direct';
    el.connectionModeLabel.textContent = 'Mode Koneksi: Langsung (api.nomerin.id)';
  }

  // ========================================================================
  // 1. SALDO (GET /v1/balance)
  // ========================================================================
  async function loadBalance(animate = false) {
    if (animate) el.refreshBalanceBtn.classList.add('spinning');
    try {
      const res = await apiRequest('/balance');
      state.balance = res.data.balance;
      el.balanceValue.textContent = formatIDR(state.balance);
      el.statusDot.className = 'status-dot online';
    } catch (err) {
      el.statusDot.className = 'status-dot error';
      showToast(`Gagal memuat saldo: ${err.message}`);
    } finally {
      setTimeout(() => el.refreshBalanceBtn.classList.remove('spinning'), 650);
    }
  }

  // ========================================================================
  // 2. KATALOG LAYANAN, NEGARA & HARGA
  // ========================================================================
  async function loadServices() {
    el.serviceCount.textContent = 'Memuat...';
    try {
      const res = await apiRequest('/services');
      state.services = Array.isArray(res.data) ? res.data : [];
      el.serviceCount.textContent = `${state.services.length} layanan tersedia`;
      renderServiceList();
    } catch (err) {
      el.serviceCount.textContent = 'Gagal memuat';
      el.serviceList.innerHTML = `<div class="empty-placeholder-box">${err.message}</div>`;
    }
  }

  function renderServiceList() {
    const query = el.serviceSearch.value.trim().toLowerCase();
    el.clearServiceBtn.classList.toggle('hidden', query.length === 0);

    const filtered = state.services.filter(s =>
      s.name.toLowerCase().includes(query) || s.code.toLowerCase().includes(query)
    );

    if (filtered.length === 0) {
      el.serviceList.innerHTML = '<div class="empty-placeholder-box">Layanan tidak ditemukan.</div>';
      return;
    }

    el.serviceList.innerHTML = filtered.map(service => {
      const isSelected = state.selectedService && state.selectedService.id === service.id;
      return `
        <button type="button" class="select-option-item ${isSelected ? 'selected' : ''}" data-service-id="${service.id}">
          <div class="option-main">
            <span class="option-title">${escapeHtml(service.name)}</span>
            <span class="option-sub">Kode: ${escapeHtml(service.code)}</span>
          </div>
          <div class="option-right">
            <span class="stock-pill">${service.countries} negara</span>
          </div>
        </button>
      `;
    }).join('');

    el.serviceList.querySelectorAll('.select-option-item').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.serviceId);
        const found = state.services.find(s => s.id === id);
        if (found) selectService(found);
      });
    });
  }

  async function selectService(service) {
    state.selectedService = service;
    state.selectedCountry = null;
    state.selectedOffer = null;
    state.countries = [];
    state.offers = [];

    renderServiceList();
    updateOrderSummary();

    el.countrySearch.disabled = false;
    el.countrySearch.value = '';
    el.countryCount.textContent = 'Memuat negara...';
    el.countryList.innerHTML = '<div class="empty-placeholder-box">Mengambil daftar negara...</div>';
    el.offersList.innerHTML = '<div class="empty-placeholder-box">Pilih negara untuk melihat opsi harga.</div>';
    el.offerStatus.textContent = 'Menunggu pilihan negara';

    try {
      const res = await apiRequest(`/countries?service_id=${service.id}`);
      state.countries = Array.isArray(res.data) ? res.data : [];
      el.countryCount.textContent = `${state.countries.length} negara tersedia`;
      renderCountryList();
    } catch (err) {
      el.countryCount.textContent = 'Gagal memuat';
      el.countryList.innerHTML = `<div class="empty-placeholder-box">${err.message}</div>`;
    }
  }

  function renderCountryList() {
    const query = el.countrySearch.value.trim().toLowerCase();
    const filtered = state.countries.filter(c =>
      c.name.toLowerCase().includes(query) || String(c.code).toLowerCase().includes(query)
    );

    if (filtered.length === 0) {
      el.countryList.innerHTML = '<div class="empty-placeholder-box">Negara tidak tersedia untuk layanan ini.</div>';
      return;
    }

    el.countryList.innerHTML = filtered.map(country => {
      const isSelected = state.selectedCountry && state.selectedCountry.id === country.id;
      return `
        <button type="button" class="select-option-item ${isSelected ? 'selected' : ''}" data-country-id="${country.id}">
          <div class="option-main">
            <span class="option-title">${escapeHtml(country.name)} (+${escapeHtml(country.code)})</span>
            <span class="option-sub">Mulai ${formatIDR(country.min_price)} — ${country.offers} pilihan</span>
          </div>
          <div class="option-right">
            <span class="stock-pill ${country.low_stock ? 'low' : ''}">
              ${country.low_stock ? 'Stok Tipis' : 'Tersedia'}
            </span>
          </div>
        </button>
      `;
    }).join('');

    el.countryList.querySelectorAll('.select-option-item').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.countryId);
        const found = state.countries.find(c => c.id === id);
        if (found) selectCountry(found);
      });
    });
  }

  async function selectCountry(country) {
    state.selectedCountry = country;
    state.selectedOffer = null;
    state.offers = [];

    renderCountryList();
    updateOrderSummary();

    el.offerStatus.textContent = 'Memuat harga...';
    el.offersList.innerHTML = '<div class="empty-placeholder-box">Mengambil daftar harga terbaru...</div>';

    try {
      const res = await apiRequest(`/offers?service_id=${state.selectedService.id}&country_id=${country.id}`);
      state.offers = res.data?.offers || [];
      el.offerStatus.textContent = `${state.offers.length} paket harga`;
      renderOffersList();
    } catch (err) {
      el.offerStatus.textContent = 'Gagal memuat harga';
      el.offersList.innerHTML = `<div class="empty-placeholder-box">${err.message}</div>`;
    }
  }

  function renderOffersList() {
    if (state.offers.length === 0) {
      el.offersList.innerHTML = '<div class="empty-placeholder-box">Tidak ada paket harga tersedia saat ini.</div>';
      return;
    }

    el.offersList.innerHTML = state.offers.map((offer, idx) => {
      const isSelected = state.selectedOffer && state.selectedOffer.price === offer.price && state.selectedOffer.label === offer.label;
      const labelText = offer.label ? offer.label : `Paket Standar #${idx + 1}`;
      return `
        <div class="offer-row-card ${isSelected ? 'selected' : ''}" data-offer-index="${idx}" role="radio" aria-checked="${isSelected}">
          <div class="offer-left">
            <div class="radio-circle"></div>
            <div class="option-main">
              <span class="option-title">${escapeHtml(labelText)}</span>
              <span class="option-sub">${offer.low_stock ? 'Stok terbatas — segera pesan' : 'Stok normal siap pakai'}</span>
            </div>
          </div>
          <div class="option-right">
            <span class="offer-price-tag">${formatIDR(offer.price)}</span>
          </div>
        </div>
      `;
    }).join('');

    el.offersList.querySelectorAll('.offer-row-card').forEach(card => {
      card.addEventListener('click', () => {
        const idx = Number(card.dataset.offerIndex);
        state.selectedOffer = state.offers[idx];
        renderOffersList();
        updateOrderSummary();
      });
    });

    // Auto-select cheapest offer for smooth UX
    if (!state.selectedOffer && state.offers.length > 0) {
      state.selectedOffer = state.offers[0];
      renderOffersList();
      updateOrderSummary();
    }
  }

  function updateOrderSummary() {
    if (state.selectedService && state.selectedCountry && state.selectedOffer) {
      el.selectedPriceDisplay.textContent = formatIDR(state.selectedOffer.price);
      el.selectedSummaryText.textContent = `${state.selectedService.name} — ${state.selectedCountry.name}`;
      el.submitOrderBtn.disabled = false;
    } else {
      el.selectedPriceDisplay.textContent = 'Rp 0';
      el.selectedSummaryText.textContent = 'Belum ada paket dipilih';
      el.submitOrderBtn.disabled = true;
    }
  }

  // ========================================================================
  // 3. BUAT ORDER NOMOR (POST /v1/orders)
  // ========================================================================
  el.orderForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.selectedService || !state.selectedCountry || !state.selectedOffer) return;

    const btnLabel = el.submitOrderBtn.querySelector('.btn-label');
    const originalText = btnLabel.textContent;
    el.submitOrderBtn.disabled = true;
    btnLabel.textContent = 'Memproses Order...';

    const customExtId = el.externalIdInput.value.trim();
    const externalId = customExtId || `web-${Date.now()}`;
    const idempotencyKey = `idem-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

    try {
      const res = await apiRequest('/orders', {
        method: 'POST',
        headers: {
          'Idempotency-Key': idempotencyKey
        },
        body: {
          service_id: state.selectedService.id,
          country_id: state.selectedCountry.id,
          price: state.selectedOffer.price,
          external_id: externalId
        }
      });

      showToast(`Order #${res.data.id} berhasil dibuat. Menunggu nomor keluar.`);
      el.externalIdInput.value = '';
      await Promise.all([loadBalance(), loadActiveOrders()]);
      switchTab('active');
    } catch (err) {
      if (err.code === 'OFFER_UNAVAILABLE' && err.details?.offers) {
        state.offers = err.details.offers;
        state.selectedOffer = null;
        renderOffersList();
        updateOrderSummary();
        showToast('Harga berubah. Daftar harga terbaru telah dimuat, silakan pilih ulang.');
      } else {
        showToast(`Gagal membuat order: ${err.message}`);
      }
    } finally {
      btnLabel.textContent = originalText;
      updateOrderSummary();
    }
  });

  // ========================================================================
  // 4. CEK STATUS ORDER & POLLING AKTIF (GET /v1/orders & /v1/orders/{id})
  // ========================================================================
  async function loadActiveOrders() {
    try {
      const [procRes, waitRes] = await Promise.all([
        apiRequest('/orders?status=processing&limit=10'),
        apiRequest('/orders?status=waiting_otp&limit=10')
      ]);

      const combined = [...(procRes.data || []), ...(waitRes.data || [])];
      combined.sort((a, b) => b.id - a.id);

      state.activeOrders = combined;
      el.activeCountBadge.textContent = combined.length;
      renderActiveOrders();
    } catch (err) {
      el.activeOrdersList.innerHTML = `<div class="empty-placeholder-box">${err.message}</div>`;
    }
  }

  function renderActiveOrders() {
    if (state.activeOrders.length === 0) {
      el.activeOrdersList.innerHTML = `
        <div class="empty-placeholder-box">
          Tidak ada order aktif saat ini. Buat pesanan baru pada menu Order Nomor.
        </div>
      `;
      return;
    }

    el.activeOrdersList.innerHTML = state.activeOrders.map(order => buildOrderCardHTML(order, true)).join('');
    bindOrderCardEvents(el.activeOrdersList);
  }

  // Manual Lookup Single Order ID
  el.lookupOrderForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const orderId = el.lookupOrderId.value.trim();
    if (!orderId) return;

    el.lookupResultContainer.classList.remove('hidden');
    el.lookupResultContainer.innerHTML = '<div class="empty-placeholder-box">Mencari detail order...</div>';

    try {
      const res = await apiRequest(`/orders/${encodeURIComponent(orderId)}`);
      el.lookupResultContainer.innerHTML = buildOrderCardHTML(res.data, true);
      bindOrderCardEvents(el.lookupResultContainer);
    } catch (err) {
      el.lookupResultContainer.innerHTML = `<div class="empty-placeholder-box">${err.message}</div>`;
    }
  });

  // ========================================================================
  // 5. RIWAYAT TRANSAKSI (GET /v1/orders with Filters & Pagination)
  // ========================================================================
  async function loadHistoryOrders(append = false) {
    if (!append) {
      state.historyNextBeforeId = null;
      el.historyOrdersList.innerHTML = '<div class="empty-placeholder-box">Memuat riwayat transaksi...</div>';
    }

    const params = new URLSearchParams();
    params.append('limit', '20');
    if (state.historyStatusFilter) params.append('status', state.historyStatusFilter);
    if (state.historyExternalFilter) params.append('external_id', state.historyExternalFilter);
    if (append && state.historyNextBeforeId) params.append('before_id', state.historyNextBeforeId);

    try {
      const res = await apiRequest(`/orders?${params.toString()}`);
      const items = Array.isArray(res.data) ? res.data : [];

      if (append) {
        state.historyOrders = [...state.historyOrders, ...items];
      } else {
        state.historyOrders = items;
      }

      state.historyHasMore = Boolean(res.meta?.has_more);
      state.historyNextBeforeId = res.meta?.next_before_id || null;

      renderHistoryOrders();
    } catch (err) {
      el.historyOrdersList.innerHTML = `<div class="empty-placeholder-box">${err.message}</div>`;
    }
  }

  function renderHistoryOrders() {
    if (state.historyOrders.length === 0) {
      el.historyOrdersList.innerHTML = '<div class="empty-placeholder-box">Belum ada riwayat transaksi yang sesuai filter.</div>';
      el.loadMoreHistoryBtn.classList.add('hidden');
      return;
    }

    el.historyOrdersList.innerHTML = state.historyOrders.map(order => buildOrderCardHTML(order, false)).join('');
    bindOrderCardEvents(el.historyOrdersList);
    el.loadMoreHistoryBtn.classList.toggle('hidden', !state.historyHasMore);
  }

  // ========================================================================
  // SHARED ORDER CARD BUILDER & CANCEL ACTION
  // ========================================================================
  function buildOrderCardHTML(order, showCancelControls) {
    const canCancelState = order.status === 'waiting_otp' && !order.otp_code;
    let cancelButtonHTML = '';

    if (showCancelControls && canCancelState) {
      const cancelTime = order.cancel_available_at ? new Date(order.cancel_available_at).getTime() : 0;
      const now = Date.now();
      const remainingSec = Math.max(0, Math.ceil((cancelTime - now) / 1000));

      if (remainingSec > 0) {
        cancelButtonHTML = `
          <button type="button" class="cancel-btn" data-cancel-id="${order.id}" data-cancel-at="${order.cancel_available_at}" disabled>
            Batal tersedia dalam ${remainingSec}d
          </button>
        `;
      } else {
        cancelButtonHTML = `
          <button type="button" class="cancel-btn" data-cancel-id="${order.id}">
            Batalkan &amp; Refund
          </button>
        `;
      }
    }

    const allOtps = Array.isArray(order.otp_codes) && order.otp_codes.length > 0
      ? order.otp_codes.join(', ')
      : (order.otp_code || 'Menunggu kode masuk...');

    return `
      <article class="order-item-card" data-order-id="${order.id}">
        <div class="order-card-top">
          <div class="order-service-info">
            <span class="order-service-title">
              ${escapeHtml(order.service?.name || 'Layanan')} — ${escapeHtml(order.country?.name || 'Negara')}
            </span>
            <span class="order-meta-line">
              ID #${order.id} ${order.external_id ? `• Ref: ${escapeHtml(order.external_id)}` : ''} • ${formatIDR(order.price)}
            </span>
          </div>
          <span class="status-badge status-${escapeHtml(order.status)}">
            ${translateStatus(order.status)}
          </span>
        </div>

        <div class="credentials-strip">
          <div class="credential-block">
            <span class="credential-label">Nomor Virtual</span>
            <div class="credential-value-row">
              <span class="mono-value">${order.number ? escapeHtml(order.number) : 'Menyiapkan nomor...'}</span>
              ${order.number ? `<button type="button" class="copy-mini-btn" data-copy="${escapeHtml(order.number)}" data-copy-label="Nomor">Salin</button>` : ''}
            </div>
          </div>

          <div class="credential-block">
            <span class="credential-label">Kode OTP</span>
            <div class="credential-value-row">
              <span class="mono-value ${order.otp_code ? 'otp-highlight' : ''}">
                ${escapeHtml(allOtps)}
              </span>
              ${order.otp_code ? `<button type="button" class="copy-mini-btn" data-copy="${escapeHtml(order.otp_code)}" data-copy-label="Kode OTP">Salin OTP</button>` : ''}
            </div>
          </div>
        </div>

        <div class="order-card-footer">
          <span>Dibuat: ${formatDateTime(order.created_at)}${order.expires_at ? ` • Batas: ${formatDateTime(order.expires_at)}` : ''}</span>
          <div class="order-actions-row">
            <button type="button" class="copy-mini-btn" data-refresh-single="${order.id}">Cek Ulang</button>
            ${cancelButtonHTML}
          </div>
        </div>
      </article>
    `;
  }

  function bindOrderCardEvents(container) {
    container.querySelectorAll('[data-copy]').forEach(btn => {
      btn.addEventListener('click', () => {
        copyText(btn.dataset.copy, btn.dataset.copyLabel);
      });
    });

    container.querySelectorAll('[data-refresh-single]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.refreshSingle;
        btn.textContent = 'Memuat...';
        try {
          const res = await apiRequest(`/orders/${id}`);
          showToast(`Order #${id}: Status ${translateStatus(res.data.status)}`);
          await Promise.all([loadActiveOrders(), loadBalance()]);
        } catch (err) {
          showToast(err.message);
        } finally {
          btn.textContent = 'Cek Ulang';
        }
      });
    });

    container.querySelectorAll('[data-cancel-id]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.cancelId;
        btn.disabled = true;
        btn.textContent = 'Membatalkan...';
        try {
          await apiRequest(`/orders/${id}/cancel`, { method: 'POST' });
          showToast(`Order #${id} dibatalkan. Saldo telah dikembalikan penuh.`);
          await Promise.all([loadBalance(), loadActiveOrders(), loadHistoryOrders()]);
        } catch (err) {
          showToast(`Gagal membatalkan: ${err.message}`);
          btn.disabled = false;
          btn.textContent = 'Batalkan & Refund';
        }
      });
    });
  }

  // Live 1-second timer to unlock Cancel buttons smoothly when cancel_available_at is reached
  function startCancelCountdownLoop() {
    if (state.countdownTimer) clearInterval(state.countdownTimer);
    state.countdownTimer = setInterval(() => {
      document.querySelectorAll('[data-cancel-at]').forEach(btn => {
        const cancelAt = new Date(btn.dataset.cancelAt).getTime();
        const remaining = Math.max(0, Math.ceil((cancelAt - Date.now()) / 1000));
        if (remaining > 0) {
          btn.disabled = true;
          btn.textContent = `Batal tersedia dalam ${remaining}d`;
        } else {
          btn.disabled = false;
          btn.removeAttribute('data-cancel-at');
          btn.textContent = 'Batalkan & Refund';
        }
      });
    }, 1000);
  }

  // Auto-polling every 4 seconds when active orders exist
  function startAutoPolling() {
    if (state.pollingTimer) clearInterval(state.pollingTimer);
    state.pollingTimer = setInterval(async () => {
      if (state.activeOrders.length > 0) {
        const prevIdsWithOtp = new Set(
          state.activeOrders.filter(o => o.otp_code).map(o => `${o.id}:${o.otp_code}`)
        );
        await loadActiveOrders();
        const newOtpOrder = state.activeOrders.find(
          o => o.otp_code && !prevIdsWithOtp.has(`${o.id}:${o.otp_code}`)
        );
        if (newOtpOrder) {
          showToast(`OTP masuk untuk Order #${newOtpOrder.id}: ${newOtpOrder.otp_code}`);
          loadBalance();
        }
      }
    }, 4000);
  }

  // ========================================================================
  // NAVIGATION & UI INTERACTIONS
  // ========================================================================
  function switchTab(tabName) {
    const tabOrder = ['order', 'active', 'history'];
    const idx = tabOrder.indexOf(tabName);
    if (idx !== -1) {
      el.segmentIndicator.style.transform = `translateX(${idx * 100}%)`;
    }

    el.segmentBtns.forEach(btn => {
      const isTarget = btn.dataset.tab === tabName;
      btn.classList.toggle('active', isTarget);
      btn.setAttribute('aria-selected', String(isTarget));
    });

    el.tabViews.forEach(view => {
      view.classList.toggle('active', view.id === `tab-${tabName}`);
    });

    if (tabName === 'active') loadActiveOrders();
    if (tabName === 'history') loadHistoryOrders();
  }

  el.segmentBtns.forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  el.balanceCard.addEventListener('click', () => loadBalance(true));
  el.serviceSearch.addEventListener('input', renderServiceList);
  el.clearServiceBtn.addEventListener('click', () => {
    el.serviceSearch.value = '';
    renderServiceList();
  });
  el.countrySearch.addEventListener('input', renderCountryList);

  el.refreshActiveBtn.addEventListener('click', () => {
    loadActiveOrders();
    showToast('Memperbarui status order aktif...');
  });

  el.refreshHistoryBtn.addEventListener('click', () => {
    loadHistoryOrders();
    showToast('Memuat ulang riwayat transaksi...');
  });

  el.historyStatusFilters.forEach(chip => {
    chip.addEventListener('click', () => {
      el.historyStatusFilters.forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      state.historyStatusFilter = chip.dataset.status;
      loadHistoryOrders();
    });
  });

  let extSearchDebounce = null;
  el.historyExternalSearch.addEventListener('input', () => {
    clearTimeout(extSearchDebounce);
    extSearchDebounce = setTimeout(() => {
      state.historyExternalFilter = el.historyExternalSearch.value.trim();
      loadHistoryOrders();
    }, 380);
  });

  el.loadMoreHistoryBtn.addEventListener('click', () => {
    loadHistoryOrders(true);
  });

  // Gateway Config Drawer
  el.toggleConfigBtn.addEventListener('click', () => {
    el.gatewayDrawer.classList.toggle('hidden');
  });

  el.saveGatewayBtn.addEventListener('click', async () => {
    state.mode = el.gatewayModeSelect.value;
    state.apiKey = el.customApiKey.value.trim() || DEFAULT_API_KEY;
    localStorage.setItem('nomerin_mode', state.mode);
    localStorage.setItem('nomerin_api_key', state.apiKey);

    await detectGatewayMode();
    el.gatewayDrawer.classList.add('hidden');
    showToast('Pengaturan gateway disimpan.');
    bootstrapData();
  });

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  async function bootstrapData() {
    await Promise.all([
      loadBalance(),
      loadServices(),
      loadActiveOrders(),
      loadHistoryOrders()
    ]);
  }

  // Initialize App
  (async function init() {
    if (state.mode !== 'auto') {
      el.gatewayModeSelect.value = state.mode;
    }
    el.customApiKey.value = state.apiKey;

    await detectGatewayMode();
    await bootstrapData();
    startAutoPolling();
    startCancelCountdownLoop();
  })();
})();
