const PASSWORD_ITERATIONS = 310000;
const SESSION_TTL_SECONDS = 8 * 60 * 60;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_FAILURES = 8;
const ORG_LEVELS = ['PLN Pusat', 'Unit Induk', 'Unit Pelaksana', 'Unit Layanan', 'Gardu Induk', 'Lainnya'];
const MODULES = ['apd', 'ba', 'pembukuan'];

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return json({ error: 'Endpoint tidak ditemukan.' }, 404);

    const cors = corsHeaders(request, env);
    if (request.method === 'OPTIONS') {
      if (!cors['Access-Control-Allow-Origin']) return json({ error: 'Origin tidak diizinkan.' }, 403);
      return new Response(null, { status: 204, headers: cors });
    }
    if (!cors['Access-Control-Allow-Origin']) return json({ error: 'Origin tidak diizinkan.' }, 403);

    try {
      const response = await handleApi(request, env, url);
      for (const [key, value] of Object.entries(cors)) response.headers.set(key, value);
      return response;
    } catch (error) {
      if (!(error instanceof HttpError)) console.error('Portal API request failed:', error);
      const response = error instanceof HttpError
        ? json({ error: error.message }, error.status)
        : json({ error: 'Terjadi kesalahan server.' }, 500);
      for (const [key, value] of Object.entries(cors)) response.headers.set(key, value);
      return response;
    }
  }
};

async function handleApi(request, env, url) {
  if (!env.DB || !env.ROOT_BOOTSTRAP_PASSWORD || !env.APP_ORIGIN) {
    return json({ error: 'Backend belum dikonfigurasi oleh administrator.' }, 503);
  }
  const path = url.pathname.slice(4);
  if (path === '/auth/login' && request.method === 'POST') return login(request, env);
  if (path === '/auth/session' && request.method === 'GET') {
    const user = await authenticate(request, env);
    return user ? json({ user: publicUser(user) }) : json({ error: 'Sesi tidak valid atau telah berakhir.' }, 401);
  }
  if (path === '/auth/password' && request.method === 'POST') return changePassword(request, env);
  if (path === '/auth/logout' && request.method === 'POST') {
    const token = bearerToken(request);
    if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
    return json({ ok: true });
  }
  if (path === '/users' && request.method === 'GET') {
    const user = await authenticate(request, env);
    if (!user) return unauthorized();
    if (user.role !== 'root') return forbidden();
    const { results } = await env.DB.prepare(
      'SELECT id, username, org_level, org_unit, role, created_at, disabled FROM users ORDER BY created_at, username'
    ).all();
    return json({ users: results.map(row => ({ ...row, disabled: Boolean(row.disabled) })) });
  }
  if (path === '/users' && request.method === 'POST') return createUser(request, env);
  if (path === '/records' && request.method === 'GET') return listRecords(request, env, url);
  if (path === '/records' && request.method === 'POST') return createRecord(request, env);
  const recordId = path.match(/^\/records\/([a-zA-Z0-9-]{1,80})$/);
  if (recordId && request.method === 'PATCH') return updateRecord(request, env, recordId[1]);
  if (recordId && request.method === 'DELETE') return deleteRecord(request, env, recordId[1]);
  return json({ error: 'Endpoint tidak ditemukan.' }, 404);
}

async function login(request, env) {
  const body = await readJson(request);
  const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!/^[a-z0-9._-]{3,40}$/.test(username) || password.length < 1 || password.length > 256) {
    return json({ error: 'Username atau kata sandi tidak valid.' }, 400);
  }

  const ipHash = await sha256(request.headers.get('CF-Connecting-IP') || 'unknown');
  const nowMs = Date.now();
  const since = new Date(nowMs - LOGIN_WINDOW_MS).toISOString();
  await env.DB.prepare('DELETE FROM login_attempts WHERE attempted_at < ?').bind(since).run();
  const failures = await env.DB.prepare(
    'SELECT COUNT(*) AS count FROM login_attempts WHERE ip_hash = ? AND attempted_at >= ?'
  ).bind(ipHash, since).first();
  if (failures.count >= MAX_LOGIN_FAILURES) return json({ error: 'Terlalu banyak percobaan. Coba lagi dalam 15 menit.' }, 429);

  let user = await env.DB.prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE').bind(username).first();
  if (!user && username === 'root') {
    const count = await env.DB.prepare('SELECT COUNT(*) AS count FROM users').first();
    if (count.count === 0 && constantTimeEqual(password, env.ROOT_BOOTSTRAP_PASSWORD)) {
      try {
        user = await createRoot(env);
      } catch (error) {
        if (!String(error.message).includes('UNIQUE')) throw error;
        user = await env.DB.prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE').bind('root').first();
      }
    }
  }

  let validPassword = false;
  if (user) {
    validPassword = await verifyPassword(password, user.password_salt, user.password_iterations, user.password_hash);
  } else {
    await hashPassword(password, randomHex(16));
  }
  if (!user || user.disabled || !validPassword) {
    await env.DB.prepare('INSERT INTO login_attempts (ip_hash, attempted_at) VALUES (?, ?)')
      .bind(ipHash, new Date().toISOString()).run();
    return json({ error: 'Username atau kata sandi salah.' }, 401);
  }

  await env.DB.prepare('DELETE FROM login_attempts WHERE ip_hash = ?').bind(ipHash).run();
  const token = randomHex(32);
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
    .bind(await sha256(token), user.id, expiresAt, new Date().toISOString()).run();
  return json({ token, expires_at: expiresAt, user: publicUser(user) });
}

async function createRoot(env) {
  const salt = randomHex(16);
  const passwordHash = await hashPassword(env.ROOT_BOOTSTRAP_PASSWORD, salt);
  const root = {
    id: crypto.randomUUID(),
    username: 'root',
    password_hash: passwordHash,
    password_salt: salt,
    password_iterations: PASSWORD_ITERATIONS,
    org_level: 'PLN Pusat',
    org_unit: 'PLN Pusat',
    role: 'root',
    created_at: new Date().toISOString()
  };
  await env.DB.prepare(
    `INSERT INTO users (id, username, password_hash, password_salt, password_iterations, org_level, org_unit, role, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`
  ).bind(root.id, root.username, root.password_hash, root.password_salt, root.password_iterations, root.org_level, root.org_unit, root.role, root.created_at).run();
  return root;
}

async function createUser(request, env) {
  const actor = await authenticate(request, env);
  if (!actor) return unauthorized();
  if (actor.role !== 'root') return forbidden();
  const body = await readJson(request);
  const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const orgLevel = body.org_level;
  const orgUnit = typeof body.org_unit === 'string' ? body.org_unit.trim() : '';
  const role = body.role;
  if (!/^[a-z0-9._-]{3,40}$/.test(username)) return json({ error: 'Username harus 3–40 karakter: huruf, angka, titik, garis bawah, atau tanda hubung.' }, 400);
  if (password.length < 8 || password.length > 256) return json({ error: 'Kata sandi harus memiliki 8–256 karakter.' }, 400);
  if (!ORG_LEVELS.includes(orgLevel)) return json({ error: 'Tingkatan unit tidak valid.' }, 400);
  if (!orgUnit || orgUnit.length > 100) return json({ error: 'Nama unit wajib diisi (maksimal 100 karakter).' }, 400);
  if (!['admin', 'input_only'].includes(role)) return json({ error: 'Pilih akses admin atau user biasa.' }, 400);
  const exists = await env.DB.prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE').bind(username).first();
  if (exists) return json({ error: 'Username sudah digunakan.' }, 409);

  const salt = randomHex(16);
  const hash = await hashPassword(password, salt);
  const id = crypto.randomUUID();
  try {
    await env.DB.prepare(
      `INSERT INTO users (id, username, password_hash, password_salt, password_iterations, org_level, org_unit, role, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(id, username, hash, salt, PASSWORD_ITERATIONS, orgLevel, orgUnit, role, actor.id, new Date().toISOString()).run();
  } catch (error) {
    if (String(error.message).includes('UNIQUE')) return json({ error: 'Username sudah digunakan.' }, 409);
    throw error;
  }
  return json({ user: { id, username, org_level: orgLevel, org_unit: orgUnit, role } }, 201);
}

async function changePassword(request, env) {
  const user = await authenticate(request, env);
  if (!user) return unauthorized();
  const body = await readJson(request);
  const currentPassword = typeof body.current_password === 'string' ? body.current_password : '';
  const newPassword = typeof body.new_password === 'string' ? body.new_password : '';
  if (newPassword.length < 12 || newPassword.length > 256) {
    return json({ error: 'Kata sandi baru harus memiliki minimal 12 karakter.' }, 400);
  }
  if (!(await verifyPassword(currentPassword, user.password_salt, user.password_iterations, user.password_hash))) {
    return json({ error: 'Kata sandi saat ini salah.' }, 401);
  }
  const salt = randomHex(16);
  const hash = await hashPassword(newPassword, salt);
  await env.DB.prepare(
    'UPDATE users SET password_hash = ?, password_salt = ?, password_iterations = ? WHERE id = ?'
  ).bind(hash, salt, PASSWORD_ITERATIONS, user.id).run();
  const currentToken = bearerToken(request);
  await env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?')
    .bind(user.id, await sha256(currentToken)).run();
  return json({ ok: true });
}

async function listRecords(request, env, url) {
  const user = await authenticate(request, env);
  if (!user) return unauthorized();
  const module = url.searchParams.get('module');
  if (!MODULES.includes(module)) return json({ error: 'Modul tidak valid.' }, 400);
  const query = user.role === 'root'
    ? env.DB.prepare('SELECT * FROM records WHERE module = ? ORDER BY created_at DESC').bind(module)
    : env.DB.prepare('SELECT * FROM records WHERE module = ? AND org_level = ? AND org_unit = ? COLLATE NOCASE ORDER BY created_at DESC').bind(module, user.org_level, user.org_unit);
  const { results } = await query.all();
  return json({ records: results });
}

async function createRecord(request, env) {
  const user = await authenticate(request, env);
  if (!user) return unauthorized();
  const body = await readJson(request);
  if (!MODULES.includes(body.module)) return json({ error: 'Modul tidak valid.' }, 400);
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const details = typeof body.details === 'string' ? body.details.trim() : '';
  if (!title || title.length > 120 || !details || details.length > 4000) {
    return json({ error: 'Judul dan keterangan wajib diisi (maksimal 120 dan 4000 karakter).' }, 400);
  }
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await env.DB.prepare(
    'INSERT INTO records (id, module, org_level, org_unit, title, details, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).bind(id, body.module, user.org_level, user.org_unit, title, details, user.id, now, now).run();
  return json({ record: { id, module: body.module, org_level: user.org_level, org_unit: user.org_unit, title, details, created_by: user.id, created_at: now, updated_at: now } }, 201);
}

async function updateRecord(request, env, id) {
  const user = await authenticate(request, env);
  if (!user) return unauthorized();
  if (!['root', 'admin'].includes(user.role)) return forbidden('Akun user biasa hanya dapat menambah data.');
  const body = await readJson(request);
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const details = typeof body.details === 'string' ? body.details.trim() : '';
  if (!title || title.length > 120 || !details || details.length > 4000) {
    return json({ error: 'Judul dan keterangan wajib diisi (maksimal 120 dan 4000 karakter).' }, 400);
  }
  const record = await getScopedRecord(env, id, user);
  if (!record) return json({ error: 'Catatan tidak ditemukan pada unit Anda.' }, 404);
  await env.DB.prepare('UPDATE records SET title = ?, details = ?, updated_at = ? WHERE id = ?')
    .bind(title, details, new Date().toISOString(), id).run();
  return json({ ok: true });
}

async function deleteRecord(request, env, id) {
  const user = await authenticate(request, env);
  if (!user) return unauthorized();
  if (!['root', 'admin'].includes(user.role)) return forbidden('Akun user biasa hanya dapat menambah data.');
  const record = await getScopedRecord(env, id, user);
  if (!record) return json({ error: 'Catatan tidak ditemukan pada unit Anda.' }, 404);
  await env.DB.prepare('DELETE FROM records WHERE id = ?').bind(id).run();
  return json({ ok: true });
}

async function getScopedRecord(env, id, user) {
  if (user.role === 'root') return env.DB.prepare('SELECT * FROM records WHERE id = ?').bind(id).first();
  return env.DB.prepare('SELECT * FROM records WHERE id = ? AND org_level = ? AND org_unit = ? COLLATE NOCASE')
    .bind(id, user.org_level, user.org_unit).first();
}

async function authenticate(request, env) {
  const token = bearerToken(request);
  if (!token || token.length !== 64) return null;
  const now = new Date().toISOString();
  await env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now).run();
  return env.DB.prepare(
    `SELECT users.* FROM sessions JOIN users ON sessions.user_id = users.id
     WHERE sessions.token_hash = ? AND sessions.expires_at > ? AND users.disabled = 0`
  ).bind(await sha256(token), now).first();
}

function publicUser(user) {
  return {
    id: user.id,
    username: user.username,
    org_level: user.org_level,
    org_unit: user.org_unit,
    role: user.role
  };
}

async function hashPassword(password, saltHex) {
  const salt = hexToBytes(saltHex);
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PASSWORD_ITERATIONS }, material, 256);
  return bytesToHex(new Uint8Array(bits));
}

async function verifyPassword(password, salt, iterations, expectedHash) {
  const saltBytes = hexToBytes(salt);
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: saltBytes, iterations }, material, 256);
  return constantTimeEqual(bytesToHex(new Uint8Array(bits)), expectedHash);
}

async function sha256(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return bytesToHex(new Uint8Array(digest));
}

function bearerToken(request) {
  const header = request.headers.get('Authorization') || '';
  return header.startsWith('Bearer ') ? header.slice(7) : '';
}

async function readJson(request) {
  const maxBytes = 16_384;
  try {
    const reader = request.body?.getReader();
    if (!reader) throw new Error();
    const chunks = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new HttpError('Ukuran permintaan terlalu besar.', 413);
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const body = JSON.parse(new TextDecoder().decode(bytes));
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
    return body;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError('Format permintaan tidak valid.', 400);
  }
}

function corsHeaders(request, env) {
  const origin = request.headers.get('Origin');
  const allowed = origin && origin === env.APP_ORIGIN ? origin : '';
  return {
    ...(allowed ? { 'Access-Control-Allow-Origin': allowed } : {}),
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '600',
    'Vary': 'Origin'
  };
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

function unauthorized() {
  return json({ error: 'Silakan masuk kembali.' }, 401);
}

function forbidden(message = 'Akses ditolak.') {
  return json({ error: message }, 403);
}

class HttpError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

function randomHex(bytes) {
  const values = crypto.getRandomValues(new Uint8Array(bytes));
  return bytesToHex(values);
}

function bytesToHex(bytes) {
  return Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex) {
  if (typeof hex !== 'string' || !/^(?:[0-9a-f]{2})+$/i.test(hex)) throw new Error('Invalid hexadecimal value');
  return Uint8Array.from(hex.match(/.{2}/g), byte => parseInt(byte, 16));
}

function constantTimeEqual(left, right) {
  const encoder = new TextEncoder();
  const a = encoder.encode(String(left));
  const b = encoder.encode(String(right));
  let difference = a.length ^ b.length;
  for (let index = 0; index < Math.max(a.length, b.length); index++) {
    difference |= (a[index % (a.length || 1)] || 0) ^ (b[index % (b.length || 1)] || 0);
  }
  return difference === 0;
}
