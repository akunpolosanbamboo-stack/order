const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';

module.exports = async (req, res) => {
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const proto = req.headers['x-forwarded-proto'] || 'https';
  const origin = `${proto}://${host}`;
  const redirectUri = `${origin}/api/auth/google`;

  const urlObj = new URL(req.url, origin);
  const code = urlObj.searchParams.get('code');
  const error = urlObj.searchParams.get('error');
  const clientIdOverride = urlObj.searchParams.get('client_id') || GOOGLE_CLIENT_ID;

  if (error) {
    res.writeHead(302, { Location: `${origin}/?auth_error=${encodeURIComponent(error)}` });
    return res.end();
  }

  // Step 2: Handle Google OAuth callback & exchange authorization code for user profile
  if (code) {
    try {
      if (!clientIdOverride || !GOOGLE_CLIENT_SECRET) {
        res.writeHead(302, { Location: `${origin}/?auth_code=${encodeURIComponent(code)}` });
        return res.end();
      }

      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: clientIdOverride,
          client_secret: GOOGLE_CLIENT_SECRET,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code'
        })
      });
      const tokenData = await tokenRes.json();
      if (!tokenData.access_token) {
        res.writeHead(302, { Location: `${origin}/?auth_error=${encodeURIComponent(tokenData.error || 'token_failed')}` });
        return res.end();
      }

      const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` }
      });
      const profile = await profileRes.json();

      const payload = Buffer.from(JSON.stringify({
        name: profile.name || '',
        email: profile.email || '',
        picture: profile.picture || '',
        sub: profile.sub || ''
      })).toString('base64url');

      res.writeHead(302, { Location: `${origin}/?google_auth=${payload}` });
      return res.end();
    } catch (err) {
      res.writeHead(302, { Location: `${origin}/?auth_error=${encodeURIComponent(err.message)}` });
      return res.end();
    }
  }

  // Step 1: Redirect directly to accounts.google.com/o/oauth2/v2/auth ("Pilih akun • Lanjutkan ke ZyOTP")
  if (!clientIdOverride) {
    res.status(400).json({
      success: false,
      error: 'GOOGLE_CLIENT_ID_MISSING',
      message: 'Set GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET di Vercel Environment Variables, atau isi Client ID di pengaturan.'
    });
    return;
  }

  const googleAuthUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  googleAuthUrl.searchParams.set('client_id', clientIdOverride);
  googleAuthUrl.searchParams.set('redirect_uri', redirectUri);
  googleAuthUrl.searchParams.set('response_type', 'code');
  googleAuthUrl.searchParams.set('scope', 'openid email profile');
  googleAuthUrl.searchParams.set('prompt', 'select_account');
  googleAuthUrl.searchParams.set('access_type', 'online');

  res.writeHead(302, { Location: googleAuthUrl.toString() });
  return res.end();
};
