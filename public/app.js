(() => {
  const DEFAULT_API_KEY = 'nmr_iFXx9ddtpzVCGlgFDxzlCmd1DDTgWRmM2phHQpu5';
  const DIRECT_BASE_URL = 'https://api.nomerin.id';

  const savedSession = JSON.parse(localStorage.getItem('zyotp_google_session_v8') || 'null');
  const savedAccounts = JSON.parse(localStorage.getItem('zyotp_saved_google_accounts_v8') || '[]');

  const state = {
    loggedIn: Boolean(savedSession?.loggedIn),
    googleUser: savedSession?.googleUser || null,
    savedAccounts: Array.isArray(savedAccounts) ? savedAccounts : [],
    googleClientId: savedSession?.googleClientId || '',
    apiKey: savedSession?.apiKey || DEFAULT_API_KEY,
    resolvedMode: 'proxy',
    apiBalance: null,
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
    currentQris: null,
    pollingTimer: null,
    countdownTimer: null
  };

  function userStorageKey(suffix) {
    const id = state.googleUser?.email || 'guest';
    return `zyotp_v8_${id}_${suffix}`;
  }

  function getUserTopup() {
    if (!state.loggedIn) return 0;
    return Number(localStorage.getItem(userStorageKey('topup')) || '0');
  }

  function setUserTopup(val) {
    if (!state.loggedIn) return;
    localStorage.setItem(userStorageKey('topup'), String(val));
  }

  function getUserDeposits() {
    if (!state.loggedIn) return [];
    return JSON.parse(localStorage.getItem(userStorageKey('deposits')) || '[]');
  }

  function setUserDeposits(list) {
    if (!state.loggedIn) return;
    localStorage.setItem(userStorageKey('deposits'), JSON.stringify(list));
  }

  const el = {
    headerAvatarBox: document.getElementById('header-avatar-box'),
    sessionUserBadge: document.getElementById('session-user-badge'),
    headerOpenLoginBtn: document.getElementById('header-open-login-btn'),
    saldoPillBtn: document.getElementById('saldo-pill-btn'),
    saldoDot: document.getElementById('saldo-dot'),
    saldoAmount: document.getElementById('saldo-amount'),
    refreshSaldoSvg: document.getElementById('refresh-saldo-svg'),

    // Google Auth Modal Sheet
    googleAuthModal: document.getElementById('google-auth-modal'),
    closeAuthModalBtn: document.getElementById('close-auth-modal-btn'),
    savedAccountsSection: document.getElementById('saved-accounts-section'),
    savedAccountsList: document.getElementById('saved-accounts-list'),
    googleSigninModalSlot: document.getElementById('g_id_signin_modal_slot'),
    modalGoogleOauthBtn: document.getElementById('modal-google-oauth-btn'),
    oauthSetupBox: document.getElementById('oauth-setup-box'),
    modalClientIdInput: document.getElementById('modal-client-id-input'),
    modalSaveClientBtn: document.getElementById('modal-save-client-btn'),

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
    qrisResultBox: document.getElementById('qris-result-box'),
    qrisInvoiceCode: document.getElementById('qris-invoice-code'),
    qrisStatusBadge: document.getElementById('qris-status-badge'),
    qrisRenderedTarget: document.getElementById('qris-rendered-target'),
    qrisNominalDisplay: document.getElementById('qris-nominal-display'),
    qrisPayloadPreview: document.getElementById('qris-payload-preview'),
    downloadQrisBtn: document.getElementById('download-qris-btn'),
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

    // Account
    authStatePill: document.getElementById('auth-state-pill'),
    sessionActiveCard: document.getElementById('session-active-card'),
    profileAvatarCircle: document.getElementById('profile-avatar-circle'),
    sessionAccountLabel: document.getElementById('session-account-label'),
    sessionEmailLabel: document.getElementById('session-email-label'),
    sessionTotalBalance: document.getElementById('session-total-balance'),
    gatewayStatusText: document.getElementById('gateway-status-text'),
    syncBothBtn: document.getElementById('sync-both-btn'),
    logoutBtn: document.getElementById('logout-btn'),
    accountOpenModalBtn: document.getElementById('account-open-modal-btn'),
    googleClientIdInput: document.getElementById('google-client-id-input'),
    loginApikeyInput: document.getElementById('login-apikey-input'),
    saveConfigBtn: document.getElementById('save-config-btn'),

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
      item.style.transition = 'all 0.22s ease';
      setTimeout(() => item.remove(), 230);
    }, 3000);
  }

  function persistSession() {
    localStorage.setItem('zyotp_google_session_v8', JSON.stringify({
      loggedIn: state.loggedIn,
      googleUser: state.googleUser,
      googleClientId: state.googleClientId,
      apiKey: state.apiKey
    }));
    localStorage.setItem('zyotp_saved_google_accounts_v8', JSON.stringify(state.savedAccounts));
  }

  function updateDisplayedBalance() {
    const base = Number(state.apiBalance || 0);
    const extra = state.loggedIn ? getUserTopup() : 0;
    const total = state.apiBalance === null ? null : base + extra;
    el.saldoAmount.textContent = formatIDR(total);
    el.sessionTotalBalance.textContent = formatIDR(total);
  }

  function syncAuthUI() {
    if (state.loggedIn && state.googleUser) {
      el.headerOpenLoginBtn.classList.add('hidden');
      el.sessionActiveCard.classList.remove('hidden');
      el.authStatePill.textContent = 'Google Terhubung';
      el.sessionUserBadge.textContent = state.googleUser.email;
      el.sessionAccountLabel.textContent = state.googleUser.name || 'Akun Google';
      el.sessionEmailLabel.textContent = state.googleUser.email;

      const initial = (state.googleUser.name || state.googleUser.email || 'Z')[0].toUpperCase();
      if (state.googleUser.picture) {
        el.profileAvatarCircle.innerHTML = `<img src="${escapeHtml(state.googleUser.picture)}" alt="Avatar" />`;
        el.headerAvatarBox.innerHTML = `<img src="${escapeHtml(state.googleUser.picture)}" alt="Avatar" />`;
      } else {
        el.profileAvatarCircle.textContent = initial;
        el.headerAvatarBox.textContent = initial;
      }
    } else {
      el.headerOpenLoginBtn.classList.remove('hidden');
      el.sessionActiveCard.classList.add('hidden');
      el.authStatePill.textContent = 'Belum Login';
      el.sessionUserBadge.textContent = 'Belum Login';
      el.headerAvatarBox.innerHTML = `
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1">
          <rect x="6" y="2" width="12" height="20" rx="4"></rect>
          <line x1="12" y1="18" x2="12.01" y2="18"></line>
        </svg>
      `;
    }
    updateDisplayedBalance();
    renderDeposits();
    renderSavedAccounts();
  }

  // ========================================================================
  // NOMERIN-STYLE GOOGLE AUTH MODAL SHEET
  // ========================================================================
  function openAuthModal() {
    renderSavedAccounts();
    initGoogleIdentity();
    el.googleAuthModal.classList.add('open');
  }

  function closeAuthModal() {
    el.googleAuthModal.classList.remove('open');
  }

  el.headerOpenLoginBtn.addEventListener('click', openAuthModal);
  el.accountOpenModalBtn.addEventListener('click', openAuthModal);
  el.closeAuthModalBtn.addEventListener('click', closeAuthModal);
  el.googleAuthModal.addEventListener('click', (e) => {
    if (e.target === el.googleAuthModal) closeAuthModal();
  });

  function renderSavedAccounts() {
    if (!state.savedAccounts.length) {
      el.savedAccountsSection.classList.add('hidden');
      return;
    }
    el.savedAccountsSection.classList.remove('hidden');
    el.savedAccountsList.innerHTML = state.savedAccounts.map((acc, idx) => {
      const init = (acc.name || acc.email || 'G')[0].toUpperCase();
      return `
        <button type="button" class="saved-account-pill" data-acc-idx="${idx}">
          <div class="saved-acc-left">
            <div class="saved-acc-avatar">
              ${acc.picture ? `<img src="${escapeHtml(acc.picture)}" alt="" />` : init}
            </div>
            <div class="saved-acc-info">
              <strong>${escapeHtml(acc.name || acc.email.split('@')[0])}</strong>
              <span>${escapeHtml(acc.email)}</span>
            </div>
          </div>
          <span class="choice-badge">Pilih</span>
        </button>
      `;
    }).join('');

    el.savedAccountsList.querySelectorAll('.saved-account-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        const acc = state.savedAccounts[Number(btn.dataset.accIdx)];
        if (acc) completeGoogleLogin(acc);
      });
    });
  }

  function completeGoogleLogin(profile) {
    const userObj = {
      name: profile.name || profile.email.split('@')[0],
      email: profile.email.toLowerCase().trim(),
      picture: profile.picture || '',
      sub: profile.sub || profile.email
    };
    state.loggedIn = true;
    state.googleUser = userObj;

    const existingIdx = state.savedAccounts.findIndex(x => x.email === userObj.email);
    if (existingIdx >= 0) {
      state.savedAccounts[existingIdx] = userObj;
    } else {
      state.savedAccounts.unshift(userObj);
    }

    persistSession();
    syncAuthUI();
    closeAuthModal();
    toast(`Berhasil masuk sebagai ${userObj.email}`);
  }

  function decodeJwtPayload(token) {
    try {
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = decodeURIComponent(
        atob(base64)
          .split('')
          .map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
      return JSON.parse(jsonPayload);
    } catch {
      return null;
    }
  }

  function initGoogleIdentity() {
    const clientId = state.googleClientId || el.googleClientIdInput.value.trim();
    if (!clientId || !window.google?.accounts?.id) return;

    try {
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: (response) => {
          const payload = decodeJwtPayload(response.credential);
          if (payload && payload.email) {
            completeGoogleLogin(payload);
          }
        }
      });

      if (el.googleSigninModalSlot) {
        el.googleSigninModalSlot.innerHTML = '';
        window.google.accounts.id.renderButton(el.googleSigninModalSlot, {
          theme: 'filled_black',
          size: 'large',
          shape: 'pill',
          text: 'continue_with'
        });
      }
    } catch (_) {}
  }

  function openGoogleOAuthPopup(clientId) {
    return new Promise((resolve, reject) => {
      if (!window.google?.accounts?.oauth2) {
        reject(new Error('Google OAuth SDK belum siap'));
        return;
      }
      const tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: 'openid profile email',
        callback: async (tokenResponse) => {
          if (tokenResponse?.error) {
            reject(new Error(tokenResponse.error));
            return;
          }
          try {
            const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
              headers: { Authorization: `Bearer ${tokenResponse.access_token}` }
            });
            const profile = await res.json();
            if (profile?.email) {
              resolve(profile);
            } else {
              reject(new Error('Profil Google tidak ditemukan'));
            }
          } catch (e) {
            reject(e);
          }
        }
      });
      tokenClient.requestAccessToken({ prompt: 'select_account' });
    });
  }

  function redirectToAccountsGoogleCom(clientId) {
    // Redirect full-page to accounts.google.com/o/oauth2/v2/auth ("Pilih akun • Lanjutkan ke ZyOTP")
    // Just like Nomerin's native Google OAuth screen!
    const redirectUri = `${window.location.origin}/`;
    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.searchParams.set('client_id', clientId);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('response_type', 'token');
    authUrl.searchParams.set('scope', 'openid email profile');
    authUrl.searchParams.set('prompt', 'select_account');
    window.location.href = authUrl.toString();
  }

  async function handleGoogleRedirectReturn() {
    // 1. Check URL hash (#access_token=...) from accounts.google.com/o/oauth2/v2/auth
    if (window.location.hash && window.location.hash.includes('access_token=')) {
      const hashParams = new URLSearchParams(window.location.hash.slice(1));
      const accessToken = hashParams.get('access_token');
      window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
      if (accessToken) {
        try {
          const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
            headers: { Authorization: `Bearer ${accessToken}` }
          });
          const profile = await res.json();
          if (profile?.email) {
            completeGoogleLogin(profile);
            return;
          }
        } catch (err) {
          toast(`Gagal memuat profil Google: ${err.message}`);
        }
      }
    }

    // 2. Check query param (?google_auth=...) from /api/auth/google server callback
    const searchParams = new URLSearchParams(window.location.search);
    const encodedAuth = searchParams.get('google_auth');
    const authErr = searchParams.get('auth_error');
    if (encodedAuth || authErr) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
    if (authErr) {
      toast(`Login Google dibatalkan: ${authErr}`);
      return;
    }
    if (encodedAuth) {
      try {
        const b64 = encodedAuth.replace(/-/g, '+').replace(/_/g, '/');
        const profile = JSON.parse(atob(b64));
        if (profile?.email) {
          completeGoogleLogin(profile);
        }
      } catch (_) {}
    }
  }

  el.modalGoogleOauthBtn.addEventListener('click', async () => {
    const clientId = (el.googleClientIdInput.value.trim() || state.googleClientId || '').trim();
    if (clientId) {
      state.googleClientId = clientId;
      persistSession();
      redirectToAccountsGoogleCom(clientId);
      return;
    }

    // Check if Vercel server already has GOOGLE_CLIENT_ID configured in Environment Variables
    try {
      const probe = await fetch('/api/auth/google', { redirect: 'manual' });
      if (probe.type === 'opaqueredirect' || probe.status === 302) {
        window.location.href = '/api/auth/google';
        return;
      }
    } catch (_) {}

    el.oauthSetupBox.classList.remove('hidden');
    el.modalClientIdInput.focus();
    toast('Masukkan Google OAuth Client ID untuk membuka halaman Pilih Akun Google.');
  });

  el.modalSaveClientBtn.addEventListener('click', () => {
    const cid = el.modalClientIdInput.value.trim();
    if (!cid || !cid.includes('.apps.googleusercontent.com')) {
      toast('Masukkan Google Client ID yang valid (akhiran .apps.googleusercontent.com).');
      el.modalClientIdInput.focus();
      return;
    }
    state.googleClientId = cid;
    el.googleClientIdInput.value = cid;
    persistSession();
    redirectToAccountsGoogleCom(cid);
  });

  el.saveConfigBtn.addEventListener('click', async () => {
    state.googleClientId = el.googleClientIdInput.value.trim();
    state.apiKey = el.loginApikeyInput.value.trim() || DEFAULT_API_KEY;
    persistSession();
    initGoogleIdentity();
    await detectGateway();
    await Promise.all([loadBalance(), loadServices(), loadActiveOrders(), loadHistory()]);
    toast('Konfigurasi ZyOTP disimpan.');
  });

  el.logoutBtn.addEventListener('click', () => {
    try {
      window.google?.accounts?.id?.disableAutoSelect();
    } catch (_) {}
    state.loggedIn = false;
    persistSession();
    syncAuthUI();
    toast('Akun Google berhasil log out.');
  });

  // ========================================================================
  // ANIMATIONS: GSAP + MOTION ONE + GPU SPRING (Zero Mobile Lag)
  // ========================================================================
  function initAllAnimations() {
    try {
      if (typeof gsap !== 'undefined') {
        gsap.from('.gsap-stagger', {
          y: 18,
          opacity: 0,
          duration: 0.55,
          stagger: 0.06,
          ease: 'power3.out',
          clearProps: 'transform'
        });

        gsap.to('.orb-alpha', {
          x: 35,
          y: 25,
          duration: 10,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut'
        });

        gsap.to('.orb-beta', {
          x: -30,
          y: -25,
          duration: 12,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut'
        });
      }
    } catch (_) {}

    document.querySelectorAll('.spring-btn, .dock-item, .preset-pill, .header-login-pill').forEach(node => {
      node.addEventListener('pointerdown', () => {
        try {
          if (window.Motion && typeof window.Motion.animate === 'function') {
            window.Motion.animate(node, { scale: 0.93 }, { duration: 0.12 });
          }
        } catch (_) {}
      }, { passive: true });

      node.addEventListener('pointerup', () => {
        try {
          if (window.Motion && typeof window.Motion.animate === 'function') {
            window.Motion.animate(node, { scale: 1 }, { type: 'spring', stiffness: 450, damping: 22 });
          }
        } catch (_) {}
      }, { passive: true });
    });
  }

  function animateStaggerList(container) {
    const items = container.children;
    if (!items || !items.length) return;
    try {
      if (typeof gsap !== 'undefined') {
        gsap.fromTo(
          items,
          { y: 10, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.32, stagger: 0.03, ease: 'power2.out', clearProps: 'transform' }
        );
      }
    } catch (_) {}
  }

  // ========================================================================
  // REAL SCANNABLE QRIS GENERATOR (CRC16-CCITT EMVCo + ISO QR MATRIX)
  // ========================================================================
  function computeCrc16Ccitt(str) {
    let crc = 0xFFFF;
    for (let i = 0; i < str.length; i++) {
      crc ^= str.charCodeAt(i) << 8;
      for (let j = 0; j < 8; j++) {
        if ((crc & 0x8000) !== 0) {
          crc = ((crc << 1) ^ 0x1021) & 0xFFFF;
        } else {
          crc = (crc << 1) & 0xFFFF;
        }
      }
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
  }

  function buildValidEmvQrisPayload(invoiceCode, amount) {
    const amtStr = String(Math.round(amount));
    const amtLen = String(amtStr.length).padStart(2, '0');
    const refLen = String(invoiceCode.length).padStart(2, '0');
    const addData = `01${refLen}${invoiceCode}`;
    const addLen = String(addData.length).padStart(2, '0');

    const unsignedPayload =
      `000201` +
      `010212` +
      `26580014ID.CO.QRIS.WWW01189360091400000000010214ZYOTP-PAY0303UMI` +
      `52045999` +
      `5303360` +
      `54${amtLen}${amtStr}` +
      `5802ID` +
      `5905ZYOTP` +
      `6008SEMARANG` +
      `62${addLen}${addData}` +
      `6304`;

    const crc = computeCrc16Ccitt(unsignedPayload);
    return `${unsignedPayload}${crc}`;
  }

  function renderRealQrCode(targetEl, text) {
    targetEl.innerHTML = '';
    if (typeof qrcode === 'function') {
      const qr = qrcode(0, 'M');
      qr.addData(text);
      qr.make();
      const canvas = document.createElement('canvas');
      const moduleCount = qr.getModuleCount();
      const scale = Math.max(4, Math.floor(200 / moduleCount));
      const size = moduleCount * scale;
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = '#09090b';
      for (let r = 0; r < moduleCount; r++) {
        for (let c = 0; c < moduleCount; c++) {
          if (qr.isDark(r, c)) {
            ctx.fillRect(c * scale, r * scale, scale, scale);
          }
        }
      }
      targetEl.appendChild(canvas);
    } else {
      const img = document.createElement('img');
      img.alt = 'QRIS ZyOTP';
      img.src = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(text)}`;
      targetEl.appendChild(img);
    }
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
    if (!state.loggedIn) {
      toast('Silakan login Akun Google terlebih dahulu.');
      openAuthModal();
      return;
    }

    const amount = Number(el.depositAmountInput.value);
    if (!amount || amount < 1000) {
      toast('Nominal deposit minimal Rp 1.000.');
      return;
    }

    const invoice = `ZYP${Date.now().toString().slice(-7)}`;
    const payload = buildValidEmvQrisPayload(invoice, amount);
    const createdAt = new Date().toISOString();

    state.currentQris = { invoice, amount, payload, createdAt };

    renderRealQrCode(el.qrisRenderedTarget, payload);
    el.qrisInvoiceCode.textContent = invoice;
    el.qrisStatusBadge.textContent = 'Siap Dipindai';
    el.qrisNominalDisplay.textContent = formatIDR(amount);
    el.qrisPayloadPreview.textContent = `QRIS EMVCo • ${invoice}`;
    el.qrisResultBox.classList.remove('hidden');

    const list = getUserDeposits();
    list.unshift({ invoice, amount, status: 'menunggu', createdAt });
    setUserDeposits(list);
    renderDeposits();
    toast(`QRIS ${formatIDR(amount)} siap dipindai.`);
  });

  el.downloadQrisBtn.addEventListener('click', () => {
    const canvas = el.qrisRenderedTarget.querySelector('canvas');
    if (!canvas) {
      toast('Buat QRIS terlebih dahulu.');
      return;
    }
    const link = document.createElement('a');
    link.download = `${state.currentQris?.invoice || 'QRIS-ZyOTP'}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    toast('Gambar QRIS disimpan.');
  });

  el.copyQrisPayloadBtn.addEventListener('click', () => {
    if (!state.currentQris) return;
    navigator.clipboard?.writeText(state.currentQris.payload);
    toast('Kode QRIS disalin ke papan klip.');
  });

  el.confirmDepositBtn.addEventListener('click', async () => {
    if (!state.currentQris || !state.loggedIn) return;
    const paid = Number(state.currentQris.amount);
    const inv = state.currentQris.invoice;

    const currentTopup = getUserTopup();
    setUserTopup(currentTopup + paid);

    const updated = getUserDeposits().map(d => d.invoice === inv ? { ...d, status: 'berhasil' } : d);
    setUserDeposits(updated);

    el.qrisStatusBadge.textContent = 'Terkonfirmasi';
    updateDisplayedBalance();
    renderDeposits();
    await loadBalance();
    toast(`Saldo ${formatIDR(paid)} ditambahkan ke akun ${state.googleUser.email}.`);
  });

  function renderDeposits() {
    const list = getUserDeposits();
    el.depositHistoryCount.textContent = `${list.length} transaksi`;
    if (!list.length) {
      el.depositHistoryList.innerHTML = '<div class="soft-hint-bubble">Belum ada transaksi deposit pada akun Google ini.</div>';
      return;
    }
    el.depositHistoryList.innerHTML = list.map(d => `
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
  // API CLIENT & ENDPOINTS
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
    if (window.location.protocol === 'file:') {
      state.resolvedMode = 'direct';
      el.gatewayStatusText.textContent = 'Direct (api.nomerin.id)';
      return;
    }
    try {
      const probe = await fetch('/api/balance', { cache: 'no-store' });
      const ct = probe.headers.get('content-type') || '';
      if (ct.includes('application/json')) {
        const body = await probe.clone().json().catch(() => null);
        if (body && body.success !== false) {
          state.resolvedMode = 'proxy';
          el.gatewayStatusText.textContent = 'Vercel Proxy (/api)';
          return;
        }
      }
    } catch (_) {}
    state.resolvedMode = 'direct';
    el.gatewayStatusText.textContent = 'Direct (api.nomerin.id)';
  }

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
      setTimeout(() => el.refreshSaldoSvg.classList.remove('spinning-svg'), 650);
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
    animateStaggerList(el.offersList);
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
    if (!state.loggedIn) {
      toast('Silakan login Akun Google terlebih dahulu sebelum membeli nomor.');
      openAuthModal();
      return;
    }
    if (!state.selectedService || !state.selectedCountry || !state.selectedOffer) return;

    el.submitOrderBtn.disabled = true;
    const extId = el.externalIdInput.value.trim() || `zy-${Date.now()}`;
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
  // iOS DOCK NAVIGATION
  // ========================================================================
  function switchDockTab(tabName) {
    const order = ['order', 'active', 'deposit', 'history', 'account'];
    const idx = order.indexOf(tabName);
    if (idx !== -1 && el.dockBubble) {
      el.dockBubble.style.transform = `translate3d(${idx * 100}%, 0, 0)`;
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
  el.syncBothBtn.addEventListener('click', async () => {
    await loadBalance(true);
    toast('Saldo Akun Google & ZyOTP disinkronkan.');
  });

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
    }, 320);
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
    if (state.googleClientId) {
      el.googleClientIdInput.value = state.googleClientId;
      if (el.modalClientIdInput) el.modalClientIdInput.value = state.googleClientId;
    }
    el.loginApikeyInput.value = state.apiKey;

    await handleGoogleRedirectReturn();
    syncAuthUI();
    initAllAnimations();
    initGoogleIdentity();

    await detectGateway();
    await Promise.all([loadBalance(), loadServices(), loadActiveOrders(), loadHistory()]);
    startLoops();
  })();
})();
