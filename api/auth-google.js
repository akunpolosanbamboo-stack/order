const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';
const GOOGLE_REDIRECT_URI = process.env.GOOGLE_REDIRECT_URI || '';

module.exports = async (req, res) => {
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const proto = req.headers['x-forwarded-proto'] || 'https';
  const origin = `${proto}://${host}`;
  const redirectUri = GOOGLE_REDIRECT_URI || `${origin}/api/auth/google`;

  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
    res.writeHead(302, {
      Location: `${origin}/?auth_error=${encodeURIComponent('ENV_GOOGLE_OAUTH_BELUM_DISET_DI_VERCEL')}`
    });
    return res.end();
  }

  const urlObj = new URL(req.url, origin);
  const code = urlObj.searchParams.get('code');
  const error = urlObj.searchParams.get('error');

  if (error) {
    res.writeHead(302, { Location: `${origin}/?auth_error=${encodeURIComponent(error)}` });
    return res.end();
  }

  // Step 2: Callback dari Google OAuth -> tukar authorization code dengan access_token via Client Secret
  if (code) {
    try {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: GOOGLE_CLIENT_ID,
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
        name: profile.name || profile.email.split('@')[0],
        email: profile.email,
        picture: profile.picture || '',
        sub: profile.sub || profile.email
      })).toString('base64url');

      res.writeHead(302, { Location: `${origin}/?google_auth=${encodeURIComponent(payload)}` });
      return res.end();
    } catch (err) {
      res.writeHead(302, { Location: `${origin}/?auth_error=${encodeURIComponent(err.message)}` });
      return res.end();
    }
  }

  // Step 1: Redirect user ke accounts.google.com/o/oauth2/v2/auth
  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', GOOGLE_CLIENT_ID);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', 'openid email profile');
  authUrl.searchParams.set('prompt', 'select_account');
  authUrl.searchParams.set('access_type', 'online');

  res.writeHead(302, { Location: authUrl.toString() });
  return res.end();
};
