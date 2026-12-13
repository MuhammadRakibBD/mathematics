// ======================================================
// MATHEMATICS WEBSITE EDITOR - CLOUDFLARE WORKER (corrected)
// ======================================================
//
// Required Worker Secrets:
//   EDITOR_PASSWORD
//   GITHUB_TOKEN   (fine-grained token, Contents: Read and write)
//   SESSION_SECRET
//
// GitHub repository:  MuhammadRakibBD/mathematics
// Website:            https://muhammadrakibbd.github.io/mathematics
//
// ======================================================

const OWNER = 'MuhammadRakibBD';
const REPO = 'mathematics';
const BRANCH = 'main';

const ORIGIN = 'https://muhammadrakibbd.github.io';
const TTL = 8 * 60 * 60;

const GH = `https://api.github.com/repos/${OWNER}/${REPO}`;

// Upload limits: 20 MB of image data = about 27.9 million base64 characters
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
const MAX_UPLOAD_B64 = Math.ceil(MAX_UPLOAD_BYTES * 4 / 3);
const ALLOWED_IMAGE = /\.(png|jpe?g|gif|webp)$/;

// ======================================================
// CORS
// ======================================================

function corsHeaders(origin) {
  if (origin !== ORIGIN) return {};

  return {
    'Access-Control-Allow-Origin': ORIGIN,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  };
}

// ======================================================
// RESPONSE
// ======================================================

function out(data, status = 200, origin = ORIGIN) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders(origin),
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store'
    }
  });
}

// Parse a JSON request body; returns null if it is missing or invalid
async function readJson(req) {
  try {
    const v = await req.json();
    return v && typeof v === 'object' ? v : null;
  } catch {
    return null;
  }
}

// ======================================================
// CONSTANT-TIME STRING COMPARISON
// ======================================================

function eq(a, b) {
  const x = new TextEncoder().encode(String(a));
  const y = new TextEncoder().encode(String(b));

  let d = x.length ^ y.length;

  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    d |= (x[i] || 0) ^ (y[i] || 0);
  }

  return d === 0;
}

// ======================================================
// BASE64 URL ENCODING
// ======================================================

function b64u(bytes) {
  let s = '';

  for (const b of bytes) {
    s += String.fromCharCode(b);
  }

  return btoa(s)
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function unb64u(s) {
  const v = atob(
    s.replace(/-/g, '+').replace(/_/g, '/') +
    '='.repeat((4 - s.length % 4) % 4)
  );

  return Uint8Array.from(v, c => c.charCodeAt(0));
}

// ======================================================
// SESSION SIGNING
// ======================================================

async function sign(v, secret) {
  const k = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  return b64u(
    new Uint8Array(
      await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(v))
    )
  );
}

async function session(secret) {
  const p = b64u(
    new TextEncoder().encode(
      JSON.stringify({
        sub: 'editor',
        exp: Math.floor(Date.now() / 1000) + TTL
      })
    )
  );

  return p + '.' + await sign(p, secret);
}

// ======================================================
// SESSION AUTHENTICATION
// ======================================================

async function auth(req, env) {
  const m = (req.headers.get('Authorization') || '').match(/^Bearer (.+)$/);

  if (!m || !env.SESSION_SECRET) return false;

  const a = m[1].split('.');

  if (a.length !== 2) return false;

  if (!eq(a[1], await sign(a[0], env.SESSION_SECRET))) {
    return false;
  }

  try {
    const p = JSON.parse(new TextDecoder().decode(unb64u(a[0])));

    return p.sub === 'editor' && p.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

// ======================================================
// LOGIN ATTEMPT LIMIT (best effort, per Worker instance)
// For real protection also add a Cloudflare rate limiting
// rule on /api/login (Security > WAF > Rate limiting rules).
// ======================================================

const failedLogins = new Map();
const MAX_FAILS = 5;
const FAIL_WINDOW_MS = 15 * 60 * 1000;

function tooManyAttempts(ip) {
  const r = failedLogins.get(ip);
  if (!r) return false;

  if (Date.now() > r.reset) {
    failedLogins.delete(ip);
    return false;
  }

  return r.n >= MAX_FAILS;
}

function noteFailedLogin(ip) {
  const now = Date.now();

  if (failedLogins.size > 500) {
    for (const [k, v] of failedLogins) {
      if (now > v.reset) failedLogins.delete(k);
    }
  }

  const r = failedLogins.get(ip);

  if (!r || now > r.reset) {
    failedLogins.set(ip, { n: 1, reset: now + FAIL_WINDOW_MS });
  } else {
    r.n++;
  }
}

// ======================================================
// GITHUB AUTHENTICATION HEADERS
// ======================================================

function headers(env) {
  if (!env.GITHUB_TOKEN) {
    throw new Error('GITHUB_TOKEN is not configured.');
  }

  return {
    'Authorization': 'Bearer ' + env.GITHUB_TOKEN,
    'Accept': 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'Content-Type': 'application/json',
    'User-Agent': 'mathematics-editor-worker'   // GitHub requires a User-Agent
  };
}

// ======================================================
// GITHUB API REQUEST
// ======================================================

async function gh(path, env, init = {}) {
  return fetch(GH + path, {
    ...init,
    headers: {
      ...headers(env),
      ...(init.headers || {})
    }
  });
}

// ======================================================
// GITHUB ERROR DIAGNOSTICS
// ======================================================

async function githubError(r) {
  let detail = '';

  try {
    const e = await r.clone().json();

    detail = String(e.message || '');

    if (e.errors) {
      detail += ' | ' + JSON.stringify(e.errors);
    }
  } catch {
    try {
      detail = await r.clone().text();
    } catch {}
  }

  const permissions = r.headers.get('X-Accepted-GitHub-Permissions');
  const remaining = r.headers.get('X-RateLimit-Remaining');

  return (
    'GitHub API error (' + r.status + ')' +
    (detail ? ': ' + detail.slice(0, 800) : '') +
    (permissions ? ' | Accepted permissions: ' + permissions : '') +
    (remaining !== null ? ' | Rate limit remaining: ' + remaining : '')
  );
}

// ======================================================
// BASE64 CONTENT DECODING / ENCODING
// ======================================================

function decode(s) {
  const b = atob(s.replace(/\n/g, ''));

  return new TextDecoder().decode(
    Uint8Array.from(b, c => c.charCodeAt(0))
  );
}

function encode(s) {
  const a = new TextEncoder().encode(s);
  let b = '';

  for (let i = 0; i < a.length; i += 0x8000) {
    b += String.fromCharCode(...a.subarray(i, i + 0x8000));
  }

  return btoa(b);
}

// ======================================================
// READ EDITS FROM GITHUB
// (works for files over 1 MB too, using the raw media type)
// ======================================================

async function readEdits(env) {
  const path = '/contents/edits.json?ref=' + BRANCH;

  const r = await gh(path, env);

  if (r.status === 404) {
    return { sha: null, data: {} };
  }

  if (!r.ok) {
    throw new Error(await githubError(r));
  }

  const m = await r.json();

  let text;

  if (m.content) {
    text = decode(m.content);
  } else if (m.size === 0) {
    text = '';
  } else if (m.sha) {
    // Files over 1 MB come back without content: fetch the raw file
    const raw = await gh(path, env, {
      headers: { 'Accept': 'application/vnd.github.raw+json' }
    });

    if (!raw.ok) {
      throw new Error(await githubError(raw));
    }

    text = await raw.text();
  } else {
    throw new Error('GitHub returned empty edits.json content.');
  }

  let data;

  try {
    data = text.trim() ? (JSON.parse(text) || {}) : {};
  } catch {
    throw new Error('Could not decode or parse edits.json.');
  }

  return { sha: m.sha, data };
}

// ======================================================
// MAIN WORKER
// ======================================================

export default {

  async fetch(req, env) {

    const requestOrigin = req.headers.get('Origin');

    // --------------------------------------------------
    // PREFLIGHT REQUEST
    // --------------------------------------------------

    if (req.method === 'OPTIONS') {

      if (requestOrigin !== ORIGIN) {
        return new Response('Origin not allowed', { status: 403 });
      }

      return new Response(null, {
        status: 204,
        headers: corsHeaders(requestOrigin)
      });
    }

    // --------------------------------------------------
    // ORIGIN VALIDATION
    // --------------------------------------------------

    if (requestOrigin !== ORIGIN) {
      return new Response('Origin not allowed', { status: 403 });
    }

    const u = new URL(req.url);

    try {

      // ================================================
      // LOGIN
      // ================================================

      if (u.pathname === '/api/login' && req.method === 'POST') {

        if (!env.EDITOR_PASSWORD || !env.GITHUB_TOKEN || !env.SESSION_SECRET) {
          return out({
            error: 'Backend secrets are not configured.'
          }, 503, requestOrigin);
        }

        const ip = req.headers.get('CF-Connecting-IP') || 'unknown';

        if (tooManyAttempts(ip)) {
          return out({
            error: 'Too many failed attempts. Please try again in 15 minutes.'
          }, 429, requestOrigin);
        }

        const body = await readJson(req);

        if (!body) {
          return out({ error: 'Invalid request body.' }, 400, requestOrigin);
        }

        if (
          typeof body.password !== 'string' ||
          !eq(body.password, env.EDITOR_PASSWORD)
        ) {
          noteFailedLogin(ip);

          return out({
            error: 'Incorrect editor password.'
          }, 401, requestOrigin);
        }

        failedLogins.delete(ip);

        return out({
          token: await session(env.SESSION_SECRET),
          login: 'Editor'
        }, 200, requestOrigin);
      }

      // ================================================
      // AUTHENTICATION
      // ================================================

      if (!await auth(req, env)) {
        return out({
          error: 'Your editor session has expired. Please sign in again.'
        }, 401, requestOrigin);
      }

      // ================================================
      // READ EDITS
      // ================================================

      if (u.pathname === '/api/edits' && req.method === 'GET') {

        return out(await readEdits(env), 200, requestOrigin);
      }

      // ================================================
      // SAVE EDITS
      // ================================================

      if (u.pathname === '/api/edits' && req.method === 'PUT') {

        const body = await readJson(req);

        if (!body) {
          return out({ error: 'Invalid request body.' }, 400, requestOrigin);
        }

        if (
          !body.data ||
          typeof body.data !== 'object' ||
          Array.isArray(body.data)
        ) {
          return out({ error: 'Invalid edits data.' }, 400, requestOrigin);
        }

        const latest = await readEdits(env);

        if ((latest.sha || null) !== (body.sha || null)) {
          return out({
            error: 'Saved edits changed; retrying is safe.'
          }, 409, requestOrigin);
        }

        const payload = {
          message: String(body.message || 'Update website edits').slice(0, 120),
          branch: BRANCH,
          content: encode(JSON.stringify(body.data))
        };

        if (latest.sha) {
          payload.sha = latest.sha;
        }

        const r = await gh('/contents/edits.json', env, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });

        if (!r.ok) {
          throw new Error('GitHub save failed: ' + await githubError(r));
        }

        return out({ ok: true }, 200, requestOrigin);
      }

      // ================================================
      // IMAGE UPLOAD
      // ================================================

      if (u.pathname === '/api/upload' && req.method === 'POST') {

        const body = await readJson(req);

        if (
          !body ||
          typeof body.content !== 'string' ||
          typeof body.filename !== 'string'
        ) {
          return out({ error: 'Invalid upload.' }, 400, requestOrigin);
        }

        // Accept plain base64 or a data URL ("data:image/png;base64,....")
        const content = body.content
          .replace(/^data:[^;,]+;base64,/, '')
          .replace(/\s/g, '');

        if (!content || !/^[A-Za-z0-9+/]+={0,2}$/.test(content)) {
          return out({
            error: 'Image data is not valid base64.'
          }, 400, requestOrigin);
        }

        if (content.length > MAX_UPLOAD_B64) {
          return out({
            error: 'Image must be smaller than 20 MB.'
          }, 413, requestOrigin);
        }

        const name = body.filename
          .toLowerCase()
          .replace(/[^a-z0-9.]+/g, '-')
          .slice(-60)
          .replace(/^-+/, '') || 'picture';

        if (!ALLOWED_IMAGE.test(name)) {
          return out({
            error: 'Only PNG, JPG, GIF or WebP images are allowed.'
          }, 400, requestOrigin);
        }

        const path = 'media/uploads/' + Date.now() + '-' + name;

        const encodedPath = path
          .split('/')
          .map(encodeURIComponent)
          .join('/');

        const r = await gh('/contents/' + encodedPath, env, {
          method: 'PUT',
          body: JSON.stringify({
            message: 'Upload picture ' + name + ' (by Editor)',
            branch: BRANCH,
            content
          })
        });

        if (!r.ok) {
          throw new Error(
            'GitHub image upload failed: ' + await githubError(r)
          );
        }

        return out({ path }, 200, requestOrigin);
      }

      // ================================================
      // LOGOUT
      // ================================================

      if (u.pathname === '/api/logout' && req.method === 'POST') {

        return out({ ok: true }, 200, requestOrigin);
      }

      // ================================================
      // UNKNOWN ROUTE
      // ================================================

      return out({ error: 'Not found.' }, 404, requestOrigin);

    } catch (e) {

      return out({
        error: e.message || 'Unexpected backend error.'
      }, 500, requestOrigin);

    }
  }
};
