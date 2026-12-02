/* Google and Discord sign-in: OAuth 2.0 authorization code with PKCE. Each provider gives us its stable
   account number, a display name and the address of their picture; we ask for nothing else (no email,
   no friends, no servers). The picture is shown only if the player picks it as their avatar. */

const trim = (v) => String(v || '').trim(); // pasted settings often carry a stray space or line break

export const PROVIDERS = {
  google: {
    label: 'Google',
    configured: (env) => !!(trim(env.GOOGLE_CLIENT_ID) && trim(env.GOOGLE_CLIENT_SECRET)),
    authorizeUrl(env, { redirectUri, state, challenge }) {
      const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      u.search = new URLSearchParams({
        client_id: trim(env.GOOGLE_CLIENT_ID),
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'openid profile',
        state,
        code_challenge: challenge,
        code_challenge_method: 'S256',
        prompt: 'select_account',
      });
      return u.toString();
    },
    async profile(env, { code, verifier, redirectUri }) {
      const tok = await form('https://oauth2.googleapis.com/token', {
        client_id: trim(env.GOOGLE_CLIENT_ID),
        client_secret: trim(env.GOOGLE_CLIENT_SECRET),
        code,
        code_verifier: verifier,
        grant_type: 'authorization_code',
        redirect_uri: redirectUri,
      });
      const me = await bearer('https://openidconnect.googleapis.com/v1/userinfo', tok.access_token);
      if (!me.sub) throw new Error('Google did not say who you are');
      return { subject: String(me.sub), name: me.given_name || me.name || '', picture: me.picture || null };
    },
  },
  discord: {
    label: 'Discord',
    configured: (env) => !!(trim(env.DISCORD_CLIENT_ID) && trim(env.DISCORD_CLIENT_SECRET)),
    authorizeUrl(env, { redirectUri, state, challenge }) {
      const u = new URL('https://discord.com/oauth2/authorize');
      u.search = new URLSearchParams({
        client_id: trim(env.DISCORD_CLIENT_ID),
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'identify',
        state,
        code_challenge: challenge,
        code_challenge_method: 'S256',
        prompt: 'none',
      });
      return u.toString();
    },
    async profile(env, { code, verifier, redirectUri }) {
      const tok = await form('https://discord.com/api/oauth2/token', {
        client_id: trim(env.DISCORD_CLIENT_ID),
        client_secret: trim(env.DISCORD_CLIENT_SECRET),
        code,
        code_verifier: verifier,
        grant_type: 'authorization_code',
        redirect_uri: redirectUri,
      });
      const me = await bearer('https://discord.com/api/users/@me', tok.access_token);
      if (!me.id) throw new Error('Discord did not say who you are');
      const picture = /^[a-z0-9_]{1,64}$/i.test(me.avatar || '')
        ? `https://cdn.discordapp.com/avatars/${me.id}/${me.avatar}.png?size=128`
        : null;
      return { subject: String(me.id), name: me.global_name || me.username || '', picture };
    },
  },
  /**
   * Cosmic Shore's account (Shombith, 2026-12-02): the player signs in to Tumult with the username and
   * password they use in Cosmic Shore, Unity Authentication's username and password sign-in. The Worker
   * passes them to Unity once and keeps neither; the account's player id (project-scoped) is the subject,
   * which is how Cosmic Shore finds this player's pilots (src/cosmicshore.js). Needs UGS_PROJECT_ID
   * (and UGS_ENVIRONMENT when it is not the project's default).
   */
  cosmicshore: {
    label: 'Cosmic Shore',
    configured: (env) => /^[0-9a-f-]{36}$/i.test(trim(env.UGS_PROJECT_ID)),
    async signIn(env, username, password) {
      const headers = { 'Content-Type': 'application/json', ProjectId: trim(env.UGS_PROJECT_ID) };
      if (trim(env.UGS_ENVIRONMENT)) headers.UnityEnvironment = trim(env.UGS_ENVIRONMENT);
      const res = await fetch('https://player-auth.services.api.unity.com/v1/authentication/usernamepassword/sign-in', {
        method: 'POST',
        headers,
        body: JSON.stringify({ username, password }),
      });
      if (res.status === 400 || res.status === 401 || res.status === 404) return { wrong: true };
      if (res.status === 429) return { slow: true };
      const data = await res.json().catch(() => ({}));
      const id = data.userId || (data.user && data.user.id);
      if (!res.ok || !id) throw new Error('Cosmic Shore did not answer (' + res.status + ')');
      return { subject: String(id), name: (data.user && data.user.username) || username };
    },
  },
};

async function form(url, fields) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams(fields),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token)
    throw new Error(data.error_description || data.error || 'sign-in refused (' + res.status + ')');
  return data;
}

async function bearer(url, token) {
  const res = await fetch(url, { headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' } });
  if (!res.ok) throw new Error('profile read failed (' + res.status + ')');
  return res.json();
}
