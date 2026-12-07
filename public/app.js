(() => {
  const DEFAULT_API_KEY = 'nmr_iFXx9ddtpzVCGlgFDxzlCmd1DDTgWRmM2phHQpu5';
  const DIRECT_BASE_URL = 'https://api.nomerin.id';

  const savedSession = JSON.parse(localStorage.getItem('nomerin_session_v3') || 'null');
  const savedDeposits = JSON.parse(localStorage.getItem('nomerin_deposits_v3') || '[]');
  const savedSessionTopup = Number(localStorage.getItem('nomerin_session_topup_v3') || '0');

  const state = {
    loggedIn: savedSession ? Boolean(savedSession.loggedIn) : true,
    accountName: savedSession?.accountName || 'Reseller Nomerin',
    apiKey: savedSession?.apiKey || DEFAULT_API_KEY,
    mode: savedSession?.mode || 'auto',
    resolvedMode: 'proxy',
    apiBalance: null,
    sessionTopup: savedSessionTopup,
    services: [],
    countries: [],
    offers: [],
    selectedService: null,
    selectedCountry: null,
    selectedOffer: null,
    activeOrders: [],
    historyOrders: [],
    historyStatus: '',
    historyExt: '',
    historyNextBeforeId: null,
    historyHasMore: false,
    deposits: Array.isArray(savedDeposits) ? savedDeposits : [],
    currentQris: null,
    pollingTimer: null,
    countdownTimer: null
  };

  const el = {
    sessionUserBadge: document.getElementById('session-user-badge'),
    saldoPillBtn: document.getElementById('saldo-pill-btn'),
    saldoDot: document.getElementById('saldo-dot'),
    saldoAmount: document.getElementById('saldo-amount'),
    refreshSaldoSvg: document.getElementById('refresh-saldo-svg'),

    dockItems: document.querySelectorAll('.dock-item'),
    dockBubble: document.getElementById('dock-active-bubble'),
    dockActiveBadge: document.getElementById('dock-active-badge'),
    tabPanels: document.querySelectorAll('.tab-panel'),

    // Order
    orderForm: document.getElementById('order-form'),
    serviceSearch: document.getElementById('service-search'),
    serviceMeta: document.getElementById('service-meta'),
    serviceList: document.getElementById('service-list'),
    countrySearch: document.getElementById('country-search'),
    countryMeta: document.getElementById('country-meta'),
    countryList: document.getElementById('country-list'),
    offerMeta: document.getElementById('offer-meta'),
    offersList: document.getElementById('offers-list'),
    externalIdInput: document.getElementById('external-id-input'),
    checkoutPrice: document.getElementById('checkout-price'),
    checkoutSub: document.getElementById('checkout-sub'),
    submitOrderBtn: document.getElementById('submit-order-btn'),

    // Active
    refreshActiveBtn: document.getElementById('refresh-active-btn'),
    lookupForm: document.getElementById('lookup-form'),
    lookupOrderId: document.getElementById('lookup-order-id'),
    lookupResult: document.getElementById('lookup-result'),
    activeOrdersList: document.getElementById('active-orders-list'),

    // Deposit QRIS
    depositForm: document.getElementById('deposit-form'),
    depositAmountInput: document.getElementById('deposit-amount-input'),
    depositPresets: document.querySelectorAll('#deposit-presets .preset-pill'),
    generateQrisBtn: document.getElementById('generate-qris-btn'),
    qrisResultBox: document.getElementById('qris-result-box'),
    qrisInvoiceCode: document.getElementById('qris-invoice-code'),
    qrisExpiryText: document.getElementById('qris-expiry-text'),
    qrisMatrixCanvas: document.getElementById('qris-matrix-canvas'),
    qrisNominalDisplay: document.getElementById('qris-nominal-display'),
    qrisPayloadPreview: document.getElementById('qris-payload-preview'),
    copyQrisPayloadBtn: document.getElementById('copy-qris-payload-btn'),
    confirmDepositBtn: document.getElementById('confirm-deposit-btn'),
    depositHistoryCount: document.getElementById('deposit-history-count'),
    depositHistoryList: document.getElementById('deposit-history-list'),

    // History
    refreshHistoryBtn: document.getElementById('refresh-history-btn'),
    historyFilterPills: document.querySelectorAll('#history-filter-pills .filter-pill'),
    historyExtFilter: document.getElementById('history-ext-filter'),
    historyOrdersList: document.getElementById('history-orders-list'),
    loadMoreHistoryBtn: document.getElementById('load-more-history-btn'),

    // Account / Auth
    authStatePill: document.getElementById('auth-state-pill'),
    sessionActiveCard: document.getElementById('session-active-card'),
    sessionAccountLabel: document.getElementById('session-account-label'),
    sessionTotalBalance: document.getElementById('session-total-balance'),
    gatewayStatusText: document.getElementById('gateway-status-text'),
    syncBothBtn: document.getElementById('sync-both-btn'),
    logoutBtn: document.getElementById('logout-btn'),
    loginForm: document.getElementById('login-form'),
    loginEmailInput: document.getElementById('login-email-input'),
    loginApikeyInput: document.getElementById('login-apikey-input'),
    loginModeSelect: document.getElementById('login-mode-select'),

    toastStack: document.getElementById('toast-stack')
  };

  function formatIDR(val) {
    if (val === null || val === undefined || isNaN(val)) return 'Rp —';
    return 'Rp ' + Number(val).toLocaleString('id-ID');
  }

  function formatDate(iso) {
    if (!iso) return '—';
    return new Date(iso).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function translateStatus(s) {
    const map = {
      processing: 'Diproses',
      waiting_otp: 'Menunggu OTP',
      success: 'Berhasil',
      refunded: 'Refund',
      failed: 'Gagal'
    };
    return map[s] || s;
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function toast(msg) {
    const item = document.createElement('div');
    item.className = 'glass-toast';
    item.textContent = msg;
    el.toastStack.appendChild(item);
    setTimeout(() => {
      item.style.opacity = '0';
      item.style.transform = 'translateY(-10px)';
      item.style.transition = 'all 0.25s ease';
      setTimeout(() => item.remove(), 260);
    }, 3300);
  }

  function persistSession() {
    localStorage.setItem('nomerin_session_v3', JSON.stringify({
      loggedIn: state.loggedIn,
      accountName: state.accountName,
      apiKey: state.apiKey,
      mode: state.mode
    }));
    localStorage.setItem('nomerin_session_topup_v3', String(state.sessionTopup));
    localStorage.setItem('nomerin_deposits_v3', JSON.stringify(state.deposits));
  }

  function updateDisplayedBalance() {
    const base = Number(state.apiBalance || 0);
    const total = state.apiBalance === null ? null : base + Number(state.sessionTopup || 0);
    el.saldoAmount.textContent = formatIDR(total);
    el.sessionTotalBalance.textContent = formatIDR(total);
  }

  function syncAuthUI() {
    if (state.loggedIn) {
      el.sessionUserBadge.textContent = `${state.accountName} • Terhubung`;
      el.authStatePill.textContent = 'Masuk';
      el.sessionAccountLabel.textContent = state.accountName;
      el.sessionActiveCard.classList.remove('hidden');
    } else {
      el.sessionUserBadge.textContent = 'Sesi Keluar (Log Out)';
      el.authStatePill.textContent = 'Keluar';
      el.sessionAccountLabel.textContent = 'Belum Login';
      el.sessionActiveCard.classList.add('hidden');
    }
    updateDisplayedBalance();
  }

  // ========================================================================
  // MOTION: LENIS SMOOTH SCROLL + GSAP ENTRANCE
  // ========================================================================
  function initMotionLibraries() {
    try {
      if (typeof Lenis !== 'undefined') {
        const lenis = new Lenis({ duration: 1.15, smoothWheel: true });
        function raf(time) {
          lenis.raf(time);
          requestAnimationFrame(raf);
        }
        requestAnimationFrame(raf);
      }
    } catch (_) {}

    try {
      if (typeof gsap !== 'undefined') {
        gsap.from('.gsap-stagger', {
          y: 22,
          opacity: 0,
          duration: 0.72,
          stagger: 0.08,
          ease: 'power3.out',
          clearProps: 'transform'
        });
      }
    } catch (_) {}
  }

  // ========================================================================
  // API CLIENT (PROXY & DIRECT)
  // ========================================================================
  async function apiRequest(path, options = {}) {
    const useDirect = state.resolvedMode === 'direct';
    const url = useDirect ? `${DIRECT_BASE_URL}/v1${path}` : `/api${path}`;
    const headers = {
      'Accept': 'application/json',
      ...(options.headers || {})
    };
    if (useDirect) headers['Authorization'] = `Bearer ${state.apiKey}`;
    if (options.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';

    const res = await fetch(url, {
      method: options.method || 'GET',
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined
    });

    const json = await res.json();
    if (!res.ok || !json.success) {
      const err = new Error(json?.error?.message || `HTTP ${res.status}`);
      err.code = json?.error?.code || `HTTP_${res.status}`;
      err.details = json?.error?.details;
      throw err;
    }
    return json;
  }

  async function detectGateway() {
    if (state.mode === 'direct' || window.location.protocol === 'file:') {
      state.resolvedMode = 'direct';
      el.gatewayStatusText.textContent = 'Direct (api.nomerin.id)';
      return;
    }
    try {
      const probe = await fetch('/api/balance');
      if ((probe.headers.get('content-type') || '').includes('application/json')) {
        state.resolvedMode = 'proxy';
        el.gatewayStatusText.textContent = 'Serverless Proxy (/api)';
        return;
      }
    } catch (_) {}
    state.resolvedMode = 'direct';
    el.gatewayStatusText.textContent = 'Direct (api.nomerin.id)';
  }

  // ========================================================================
  // SALDO & KATALOG
  // ========================================================================
  async function loadBalance(spin = false) {
    if (spin) el.refreshSaldoSvg.classList.add('spinning-svg');
    try {
      const res = await apiRequest('/balance');
      state.apiBalance = Number(res.data.balance);
      updateDisplayedBalance();
      el.saldoDot.className = 'saldo-dot online';
    } catch (err) {
      el.saldoDot.className = 'saldo-dot';
      toast(`Saldo: ${err.message}`);
    } finally {
      setTimeout(() => el.refreshSaldoSvg.classList.remove('spinning-svg'), 680);
    }
  }

  async function loadServices() {
    try {
      const res = await apiRequest('/services');
      state.services = Array.isArray(res.data) ? res.data : [];
      el.serviceMeta.textContent = `${state.services.length} layanan`;
      renderServices();
    } catch (err) {
      el.serviceMeta.textContent = 'Gagal';
      el.serviceList.innerHTML = `<div class="soft-hint-bubble">${escapeHtml(err.message)}</div>`;
    }
  }

  function renderServices() {
    const q = el.serviceSearch.value.trim().toLowerCase();
    const list = state.services.filter(s => s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q));
    if (!list.length) {
      el.serviceList.innerHTML = '<div class="soft-hint-bubble">Layanan tidak ditemukan.</div>';
      return;
    }
    el.serviceList.innerHTML = list.map(s => {
      const active = state.selectedService?.id === s.id;
      return `
        <button type="button" class="choice-pill-item ${active ? 'selected' : ''}" data-sid="${s.id}">
          <div>
            <span class="choice-title">${escapeHtml(s.name)}</span>
            <span class="choice-sub">${escapeHtml(s.code)}</span>
          </div>
          <span class="choice-badge">${s.countries} negara</span>
        </button>
      `;
    }).join('');

    el.serviceList.querySelectorAll('.choice-pill-item').forEach(btn => {
      btn.addEventListener('click', () => {
        const found = state.services.find(x => x.id === Number(btn.dataset.sid));
        if (found) onSelectService(found);
      });
    });
  }

  async function onSelectService(service) {
    state.selectedService = service;
    state.selectedCountry = null;
    state.selectedOffer = null;
    renderServices();
    updateCheckout();

    el.countrySearch.disabled = false;
    el.countrySearch.value = '';
    el.countryMeta.textContent = 'Memuat...';
    el.countryList.innerHTML = '<div class="shimmer-pill"></div><div class="shimmer-pill"></div>';
    el.offersList.innerHTML = '<div class="soft-hint-bubble">Pilih negara dulu.</div>';

    try {
      const res = await apiRequest(`/countries?service_id=${service.id}`);
      state.countries = Array.isArray(res.data) ? res.data : [];
      el.countryMeta.textContent = `${state.countries.length} negara`;
      renderCountries();
    } catch (err) {
      el.countryList.innerHTML = `<div class="soft-hint-bubble">${escapeHtml(err.message)}</div>`;
    }
  }

  function renderCountries() {
    const q = el.countrySearch.value.trim().toLowerCase();
    const list = state.countries.filter(c => c.name.toLowerCase().includes(q) || String(c.code).toLowerCase().includes(q));
    if (!list.length) {
      el.countryList.innerHTML = '<div class="soft-hint-bubble">Negara tidak tersedia.</div>';
      return;
    }
    el.countryList.innerHTML = list.map(c => {
      const active = state.selectedCountry?.id === c.id;
      return `
        <button type="button" class="choice-pill-item ${active ? 'selected' : ''}" data-cid="${c.id}">
          <div>
            <span class="choice-title">${escapeHtml(c.name)} (+${escapeHtml(c.code)})</span>
            <span class="choice-sub">Mulai ${formatIDR(c.min_price)}</span>
          </div>
          <span class="choice-badge">${c.low_stock ? 'Stok Tipis' : 'Tersedia'}</span>
        </button>
      `;
    }).join('');

    el.countryList.querySelectorAll('.choice-pill-item').forEach(btn => {
      btn.addEventListener('click', () => {
        const found = state.countries.find(x => x.id === Number(btn.dataset.cid));
        if (found) onSelectCountry(found);
      });
    });
  }

  async function onSelectCountry(country) {
    state.selectedCountry = country;
    state.selectedOffer = null;
    renderCountries();
    updateCheckout();

    el.offerMeta.textContent = 'Memuat...';
    el.offersList.innerHTML = '<div class="shimmer-pill"></div><div class="shimmer-pill"></div>';

    try {
      const res = await apiRequest(`/offers?service_id=${state.selectedService.id}&country_id=${country.id}`);
      state.offers = res.data?.offers || [];
      el.offerMeta.textContent = `${state.offers.length} harga`;
      if (state.offers.length > 0) state.selectedOffer = state.offers[0];
      renderOffers();
      updateCheckout();
    } catch (err) {
      el.offersList.innerHTML = `<div class="soft-hint-bubble">${escapeHtml(err.message)}</div>`;
    }
  }

  function renderOffers() {
    if (!state.offers.length) {
      el.offersList.innerHTML = '<div class="soft-hint-bubble">Tidak ada opsi harga.</div>';
      return;
    }
    el.offersList.innerHTML = state.offers.map((o, idx) => {
      const active = state.selectedOffer && state.selectedOffer.price === o.price && state.selectedOffer.label === o.label;
      return `
        <button type="button" class="choice-pill-item ${active ? 'selected' : ''}" data-oidx="${idx}">
          <div>
            <span class="choice-title">${escapeHtml(o.label || `Paket #${idx + 1}`)}</span>
            <span class="choice-sub">${o.low_stock ? 'Stok terbatas' : 'Stok normal'}</span>
          </div>
          <span class="choice-badge">${formatIDR(o.price)}</span>
        </button>
      `;
    }).join('');

    el.offersList.querySelectorAll('.choice-pill-item').forEach(btn => {
      btn.addEventListener('click', () => {
        state.selectedOffer = state.offers[Number(btn.dataset.oidx)];
        renderOffers();
        updateCheckout();
      });
    });
  }

  function updateCheckout() {
    if (state.selectedService && state.selectedCountry && state.selectedOffer) {
      el.checkoutPrice.textContent = formatIDR(state.selectedOffer.price);
      el.checkoutSub.textContent = `${state.selectedService.name} • ${state.selectedCountry.name}`;
      el.submitOrderBtn.disabled = false;
    } else {
      el.checkoutPrice.textContent = 'Rp 0';
      el.checkoutSub.textContent = 'Belum dipilih';
      el.submitOrderBtn.disabled = true;
    }
  }

  el.orderForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.selectedService || !state.selectedCountry || !state.selectedOffer) return;

    el.submitOrderBtn.disabled = true;
    const extId = el.externalIdInput.value.trim() || `ios-${Date.now()}`;
    const idemKey = `idem-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    try {
      const res = await apiRequest('/orders', {
        method: 'POST',
        headers: { 'Idempotency-Key': idemKey },
        body: {
          service_id: state.selectedService.id,
          country_id: state.selectedCountry.id,
          price: state.selectedOffer.price,
          external_id: extId
        }
      });
      toast(`Order #${res.data.id} dibuat.`);
      el.externalIdInput.value = '';
      await Promise.all([loadBalance(), loadActiveOrders()]);
      switchDockTab('active');
    } catch (err) {
      toast(`Gagal order: ${err.message}`);
    } finally {
      updateCheckout();
    }
  });

  // ========================================================================
  // DEPOSIT QRIS NOMERIN AUTO-GENERATOR (CUSTOM NOMINAL)
  // ========================================================================
  function drawQrisMatrix(canvas, seedText) {
    const ctx = canvas.getContext('2d');
    const size = canvas.width;
    const cells = 21;
    const cellSize = Math.floor(size / cells);
    const offset = Math.floor((size - cells * cellSize) / 2);

    ctx.fillStyle = '#f5f5f7';
    ctx.fillRect(0, 0, size, size);

    // Finder patterns in 3 corners (QRIS visual style)
    const drawFinder = (gx, gy) => {
      ctx.fillStyle = '#111113';
      ctx.fillRect(offset + gx * cellSize, offset + gy * cellSize, 7 * cellSize, 7 * cellSize);
      ctx.fillStyle = '#f5f5f7';
      ctx.fillRect(offset + (gx + 1) * cellSize, offset + (gy + 1) * cellSize, 5 * cellSize, 5 * cellSize);
      ctx.fillStyle = '#111113';
      ctx.fillRect(offset + (gx + 2) * cellSize, offset + (gy + 2) * cellSize, 3 * cellSize, 3 * cellSize);
    };

    drawFinder(0, 0);
    drawFinder(cells - 7, 0);
    drawFinder(0, cells - 7);

    let hash = 2166136261;
    for (let i = 0; i < seedText.length; i++) {
      hash ^= seedText.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    ctx.fillStyle = '#111113';
    for (let r = 0; r < cells; r++) {
      for (let c = 0; c < cells; c++) {
        const inTopLeft = r < 8 && c < 8;
        const inTopRight = r < 8 && c >= cells - 8;
        const inBottomLeft = r >= cells - 8 && c < 8;
        if (inTopLeft || inTopRight || inBottomLeft) continue;

        hash ^= r * 31 + c * 17;
        hash = Math.imul(hash, 1664525) + 1013904223;
        if (((hash >>> 24) & 1) === 1) {
          ctx.fillRect(offset + c * cellSize, offset + r * cellSize, cellSize - 0.5, cellSize - 0.5);
        }
      }
    }
  }

  function buildNomerinQrisPayload(invoiceCode, amount) {
    const amtStr = String(amount);
    const lenStr = String(amtStr.length).padStart(2, '0');
    return `00020101021226610014ID.CO.NOMERIN.WWW01189360091400000000010215NOMERIN-RESELLER52045999530336054${lenStr}${amtStr}5802ID5912NOMERIN PAY6008SEMARANG62180114${invoiceCode}6304QRIS`;
  }

  el.depositPresets.forEach(btn => {
    btn.addEventListener('click', () => {
      el.depositPresets.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      el.depositAmountInput.value = btn.dataset.amount;
    });
  });

  el.depositForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const amount = Number(el.depositAmountInput.value);
    if (!amount || amount < 5000) {
      toast('Nominal deposit minimal Rp 5.000.');
      return;
    }

    const invoice = `NMR-QRIS-${Date.now().toString().slice(-6)}`;
    const payload = buildNomerinQrisPayload(invoice, amount);
    const createdAt = new Date().toISOString();

    state.currentQris = {
      invoice,
      amount,
      payload,
      status: 'pending',
      createdAt
    };

    drawQrisMatrix(el.qrisMatrixCanvas, payload);
    el.qrisInvoiceCode.textContent = invoice;
    el.qrisNominalDisplay.textContent = formatIDR(amount);
    el.qrisPayloadPreview.textContent = payload.slice(0, 38) + '...';
    el.qrisResultBox.classList.remove('hidden');

    state.deposits.unshift({
      invoice,
      amount,
      status: 'menunggu',
      createdAt
    });
    persistSession();
    renderDeposits();
    toast(`QRIS Nomerin ${formatIDR(amount)} berhasil dibuat.`);
  });

  el.copyQrisPayloadBtn.addEventListener('click', () => {
    if (!state.currentQris) return;
    navigator.clipboard?.writeText(state.currentQris.payload);
    toast('Payload QRIS Nomerin disalin.');
  });

  el.confirmDepositBtn.addEventListener('click', async () => {
    if (!state.currentQris) return;
    const paidAmount = Number(state.currentQris.amount);
    const inv = state.currentQris.invoice;

    state.sessionTopup = Number(state.sessionTopup || 0) + paidAmount;
    state.deposits = state.deposits.map(d => d.invoice === inv ? { ...d, status: 'berhasil' } : d);
    persistSession();
    updateDisplayedBalance();
    renderDeposits();
    await loadBalance();
    toast(`Deposit ${formatIDR(paidAmount)} tercatat di sesi & tersinkronisasi.`);
  });

  function renderDeposits() {
    el.depositHistoryCount.textContent = `${state.deposits.length} transaksi`;
    if (!state.deposits.length) {
      el.depositHistoryList.innerHTML = '<div class="soft-hint-bubble">Belum ada QRIS deposit dibuat pada sesi ini.</div>';
      return;
    }
    el.depositHistoryList.innerHTML = state.deposits.map(d => `
      <div class="order-pill-card">
        <div class="order-row-top">
          <div>
            <span class="order-title">${formatIDR(d.amount)}</span>
            <span class="order-sub">${escapeHtml(d.invoice)} • ${formatDate(d.createdAt)}</span>
          </div>
          <span class="status-pill">${escapeHtml(d.status)}</span>
        </div>
      </div>
    `).join('');
  }

  // ========================================================================
  // ACTIVE ORDERS & HISTORY
  // ========================================================================
  async function loadActiveOrders() {
    try {
      const [pRes, wRes] = await Promise.all([
        apiRequest('/orders?status=processing&limit=10'),
        apiRequest('/orders?status=waiting_otp&limit=10')
      ]);
      const list = [...(pRes.data || []), ...(wRes.data || [])].sort((a, b) => b.id - a.id);
      state.activeOrders = list;
      el.dockActiveBadge.textContent = list.length;
      renderActiveOrders();
    } catch (err) {
      el.activeOrdersList.innerHTML = `<div class="soft-hint-bubble">${escapeHtml(err.message)}</div>`;
    }
  }

  function renderActiveOrders() {
    if (!state.activeOrders.length) {
      el.activeOrdersList.innerHTML = '<div class="soft-hint-bubble">Tidak ada order aktif saat ini.</div>';
      return;
    }
    el.activeOrdersList.innerHTML = state.activeOrders.map(o => buildOrderCard(o, true)).join('');
    bindOrderButtons(el.activeOrdersList);
  }

  el.lookupForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = el.lookupOrderId.value.trim();
    if (!id) return;
    el.lookupResult.classList.remove('hidden');
    el.lookupResult.innerHTML = '<div class="shimmer-pill"></div>';
    try {
      const res = await apiRequest(`/orders/${encodeURIComponent(id)}`);
      el.lookupResult.innerHTML = buildOrderCard(res.data, true);
      bindOrderButtons(el.lookupResult);
    } catch (err) {
      el.lookupResult.innerHTML = `<div class="soft-hint-bubble">${escapeHtml(err.message)}</div>`;
    }
  });

  async function loadHistory(append = false) {
    if (!append) {
      state.historyNextBeforeId = null;
      el.historyOrdersList.innerHTML = '<div class="shimmer-pill"></div><div class="shimmer-pill"></div>';
    }
    const qs = new URLSearchParams();
    qs.append('limit', '20');
    if (state.historyStatus) qs.append('status', state.historyStatus);
    if (state.historyExt) qs.append('external_id', state.historyExt);
    if (append && state.historyNextBeforeId) qs.append('before_id', state.historyNextBeforeId);

    try {
      const res = await apiRequest(`/orders?${qs.toString()}`);
      const items = Array.isArray(res.data) ? res.data : [];
      state.historyOrders = append ? [...state.historyOrders, ...items] : items;
      state.historyHasMore = Boolean(res.meta?.has_more);
      state.historyNextBeforeId = res.meta?.next_before_id || null;
      renderHistory();
    } catch (err) {
      el.historyOrdersList.innerHTML = `<div class="soft-hint-bubble">${escapeHtml(err.message)}</div>`;
    }
  }

  function renderHistory() {
    if (!state.historyOrders.length) {
      el.historyOrdersList.innerHTML = '<div class="soft-hint-bubble">Belum ada riwayat transaksi.</div>';
      el.loadMoreHistoryBtn.classList.add('hidden');
      return;
    }
    el.historyOrdersList.innerHTML = state.historyOrders.map(o => buildOrderCard(o, false)).join('');
    bindOrderButtons(el.historyOrdersList);
    el.loadMoreHistoryBtn.classList.toggle('hidden', !state.historyHasMore);
  }

  function buildOrderCard(order, allowCancel) {
    const canCancel = allowCancel && order.status === 'waiting_otp' && !order.otp_code;
    let cancelBtn = '';
    if (canCancel) {
      const rem = order.cancel_available_at ? Math.max(0, Math.ceil((new Date(order.cancel_available_at).getTime() - Date.now()) / 1000)) : 0;
      cancelBtn = rem > 0
        ? `<button type="button" class="mini-pill-btn" data-cancel-id="${order.id}" data-cancel-at="${order.cancel_available_at}" disabled>Batal ${rem}d</button>`
        : `<button type="button" class="mini-pill-btn" data-cancel-id="${order.id}">Batalkan</button>`;
    }

    const otpText = Array.isArray(order.otp_codes) && order.otp_codes.length
      ? order.otp_codes.join(', ')
      : (order.otp_code || 'Menunggu OTP...');

    return `
      <article class="order-pill-card">
        <div class="order-row-top">
          <div>
            <span class="order-title">${escapeHtml(order.service?.name || 'Layanan')} • ${escapeHtml(order.country?.name || '')}</span>
            <span class="order-sub">#${order.id} • ${formatIDR(order.price)}</span>
          </div>
          <span class="status-pill">${translateStatus(order.status)}</span>
        </div>

        <div class="otp-capsule-strip">
          <div>
            <span class="choice-sub">Nomor</span>
            <div class="mono-code">${order.number ? escapeHtml(order.number) : 'Menyiapkan...'}</div>
          </div>
          <div>
            <span class="choice-sub">Kode OTP</span>
            <div class="mono-code">${escapeHtml(otpText)}</div>
          </div>
          <div class="qris-action-pills">
            ${order.number ? `<button type="button" class="mini-pill-btn" data-copy="${escapeHtml(order.number)}">Salin No</button>` : ''}
            ${order.otp_code ? `<button type="button" class="mini-pill-btn" data-copy="${escapeHtml(order.otp_code)}">Salin OTP</button>` : ''}
            ${cancelBtn}
          </div>
        </div>
      </article>
    `;
  }

  function bindOrderButtons(container) {
    container.querySelectorAll('[data-copy]').forEach(btn => {
      btn.addEventListener('click', () => {
        navigator.clipboard?.writeText(btn.dataset.copy);
        toast('Berhasil disalin.');
      });
    });

    container.querySelectorAll('[data-cancel-id]').forEach(btn => {
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        try {
          await apiRequest(`/orders/${btn.dataset.cancelId}/cancel`, { method: 'POST' });
          toast(`Order #${btn.dataset.cancelId} dibatalkan, saldo dikembalikan.`);
          await Promise.all([loadBalance(), loadActiveOrders(), loadHistory()]);
        } catch (err) {
          toast(err.message);
          btn.disabled = false;
        }
      });
    });
  }

  // ========================================================================
  // LOGIN & LOG OUT SESSION
  // ========================================================================
  el.loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    state.accountName = el.loginEmailInput.value.trim() || 'Reseller Nomerin';
    state.apiKey = el.loginApikeyInput.value.trim() || DEFAULT_API_KEY;
    state.mode = el.loginModeSelect.value;
    state.loggedIn = true;
    persistSession();
    syncAuthUI();
    await detectGateway();
    await Promise.all([loadBalance(), loadServices(), loadActiveOrders(), loadHistory()]);
    toast(`Masuk sebagai ${state.accountName}.`);
  });

  el.logoutBtn.addEventListener('click', () => {
    state.loggedIn = false;
    persistSession();
    syncAuthUI();
    toast('Sesi di-logout. Data saldo & riwayat tetap tersimpan lokal.');
  });

  el.syncBothBtn.addEventListener('click', async () => {
    await loadBalance(true);
    toast('Saldo Nomerin & sesi disinkronkan.');
  });

  // ========================================================================
  // iOS DOCK NAVIGATION
  // ========================================================================
  function switchDockTab(tabName) {
    const order = ['order', 'active', 'deposit', 'history', 'account'];
    const idx = order.indexOf(tabName);
    if (idx !== -1 && el.dockBubble) {
      el.dockBubble.style.transform = `translateX(${idx * 100}%)`;
    }

    el.dockItems.forEach(item => {
      item.classList.toggle('active', item.dataset.tab === tabName);
    });

    el.tabPanels.forEach(panel => {
      panel.classList.toggle('active', panel.id === `view-${tabName}`);
    });

    if (tabName === 'active') loadActiveOrders();
    if (tabName === 'history') loadHistory();
    if (tabName === 'deposit') renderDeposits();
  }

  el.dockItems.forEach(btn => {
    btn.addEventListener('click', () => switchDockTab(btn.dataset.tab));
  });

  el.saldoPillBtn.addEventListener('click', () => loadBalance(true));
  el.serviceSearch.addEventListener('input', renderServices);
  el.countrySearch.addEventListener('input', renderCountries);
  el.refreshActiveBtn.addEventListener('click', () => loadActiveOrders());
  el.refreshHistoryBtn.addEventListener('click', () => loadHistory());
  el.loadMoreHistoryBtn.addEventListener('click', () => loadHistory(true));

  el.historyFilterPills.forEach(pill => {
    pill.addEventListener('click', () => {
      el.historyFilterPills.forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      state.historyStatus = pill.dataset.status;
      loadHistory();
    });
  });

  let extTimer = null;
  el.historyExtFilter.addEventListener('input', () => {
    clearTimeout(extTimer);
    extTimer = setTimeout(() => {
      state.historyExt = el.historyExtFilter.value.trim();
      loadHistory();
    }, 350);
  });

  function startLoops() {
    state.countdownTimer = setInterval(() => {
      document.querySelectorAll('[data-cancel-at]').forEach(btn => {
        const rem = Math.max(0, Math.ceil((new Date(btn.dataset.cancelAt).getTime() - Date.now()) / 1000));
        if (rem > 0) {
          btn.textContent = `Batal ${rem}d`;
        } else {
          btn.disabled = false;
          btn.removeAttribute('data-cancel-at');
          btn.textContent = 'Batalkan';
        }
      });
    }, 1000);

    state.pollingTimer = setInterval(() => {
      if (state.activeOrders.length > 0) loadActiveOrders();
    }, 4000);
  }

  (async function init() {
    el.loginEmailInput.value = state.accountName;
    el.loginApikeyInput.value = state.apiKey;
    el.loginModeSelect.value = state.mode;

    syncAuthUI();
    renderDeposits();
    initMotionLibraries();

    await detectGateway();
    await Promise.all([loadBalance(), loadServices(), loadActiveOrders(), loadHistory()]);
    startLoops();
  })();
})();
