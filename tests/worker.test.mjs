import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { webcrypto } from 'node:crypto';
import worker from '../worker/index.js';

if (!globalThis.crypto) globalThis.crypto = webcrypto;

class D1Statement {
  constructor(database, sql, values = []) {
    this.database = database;
    this.sql = sql;
    this.values = values;
  }

  bind(...values) {
    return new D1Statement(this.database, this.sql, values);
  }

  first() {
    return this.database.prepare(this.sql).get(...this.values) || null;
  }

  all() {
    return { results: this.database.prepare(this.sql).all(...this.values) };
  }

  run() {
    return { success: true, meta: this.database.prepare(this.sql).run(...this.values) };
  }
}

class TestD1 {
  constructor(database) {
    this.database = database;
  }

  prepare(sql) {
    return new D1Statement(this.database, sql);
  }
}

test('root bootstrap, user creation, unit scoping, and input-only authorization', async () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(await readFile(new URL('../worker/schema.sql', import.meta.url), 'utf8'));
  const env = {
    DB: new TestD1(sqlite),
    APP_ORIGIN: 'https://hssepln.github.io',
    ROOT_BOOTSTRAP_PASSWORD: 'bootstrap-test-secret-value'
  };
  let nextIp = 1;

  async function call(path, { method = 'GET', body, token, origin = env.APP_ORIGIN } = {}) {
    const headers = { Origin: origin, 'CF-Connecting-IP': `192.0.2.${nextIp++}` };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await worker.fetch(new Request(`https://api.test/api${path}`, {
      method,
      headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    }), env);
    return { response, data: await response.json() };
  }

  const oversized = await call('/auth/login', {
    method: 'POST',
    body: { username: 'root', password: 'x'.repeat(20_000) }
  });
  assert.equal(oversized.response.status, 413);

  const unknownUser = await call('/auth/login', {
    method: 'POST', body: { username: 'new-user', password: 'safe-password-123' }
  });
  assert.equal(unknownUser.response.status, 401);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM users').get().count, 0);

  const deniedBootstrap = await call('/auth/login', {
    method: 'POST', body: { username: 'root', password: 'wrong-password' }
  });
  assert.equal(deniedBootstrap.response.status, 401);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM users').get().count, 0);

  const rootLogin = await call('/auth/login', {
    method: 'POST', body: { username: 'root', password: 'bootstrap-test-secret-value' }
  });
  assert.equal(rootLogin.response.status, 200);
  assert.equal(rootLogin.data.user.role, 'root');
  assert.notEqual(sqlite.prepare('SELECT password_hash FROM users WHERE username = ?').get('root').password_hash, 'bootstrap-test-secret-value');
  const rootToken = rootLogin.data.token;

  async function createUser(username, role, orgLevel, orgUnit) {
    const result = await call('/users', {
      method: 'POST',
      token: rootToken,
      body: { username, password: 'safe-password-123', role, org_level: orgLevel, org_unit: orgUnit }
    });
    assert.equal(result.response.status, 201);
    return result;
  }

  await createUser('unit-admin', 'admin', 'Unit Induk', 'UIT Contoh');
  await createUser('unit-input', 'input_only', 'Unit Induk', 'UIT Contoh');
  await createUser('same-name-other-level', 'input_only', 'Unit Layanan', 'UIT Contoh');
  await createUser('other-unit-admin', 'admin', 'Unit Layanan', 'UIT Contoh');

  const adminLogin = await call('/auth/login', {
    method: 'POST', body: { username: 'unit-admin', password: 'safe-password-123' }
  });
  const inputLogin = await call('/auth/login', {
    method: 'POST', body: { username: 'unit-input', password: 'safe-password-123' }
  });
  const otherUnitLogin = await call('/auth/login', {
    method: 'POST', body: { username: 'same-name-other-level', password: 'safe-password-123' }
  });
  const otherAdminLogin = await call('/auth/login', {
    method: 'POST', body: { username: 'other-unit-admin', password: 'safe-password-123' }
  });

  const forbiddenUserCreate = await call('/users', {
    method: 'POST',
    token: adminLogin.data.token,
    body: { username: 'not-root', password: 'safe-password-123', role: 'root', org_level: 'PLN Pusat', org_unit: 'PLN Pusat' }
  });
  assert.equal(forbiddenUserCreate.response.status, 403);

  const createdRecord = await call('/records', {
    method: 'POST',
    token: inputLogin.data.token,
    body: { module: 'apd', title: 'APD baru', details: 'Catatan input dari user unit.' }
  });
  assert.equal(createdRecord.response.status, 201);
  const recordId = createdRecord.data.record.id;

  const inputList = await call('/records?module=apd', { token: inputLogin.data.token });
  assert.equal(inputList.data.records.length, 1);
  const otherLevelList = await call('/records?module=apd', { token: otherUnitLogin.data.token });
  assert.equal(otherLevelList.data.records.length, 0);

  const inputUpdate = await call(`/records/${recordId}`, {
    method: 'PATCH',
    token: inputLogin.data.token,
    body: { title: 'Diedit oleh input-only', details: 'Tidak boleh.' }
  });
  assert.equal(inputUpdate.response.status, 403);
  const inputDelete = await call(`/records/${recordId}`, { method: 'DELETE', token: inputLogin.data.token });
  assert.equal(inputDelete.response.status, 403);

  const adminUpdate = await call(`/records/${recordId}`, {
    method: 'PATCH',
    token: adminLogin.data.token,
    body: { title: 'Diperiksa admin', details: 'Perubahan dalam lingkup unit.' }
  });
  assert.equal(adminUpdate.response.status, 200);

  const crossScopeUpdate = await call(`/records/${recordId}`, {
    method: 'PATCH',
    token: otherAdminLogin.data.token,
    body: { title: 'Di luar unit', details: 'Tidak boleh.' }
  });
  assert.equal(crossScopeUpdate.response.status, 404);

  const wrongOrigin = await call('/users', { token: rootToken, origin: 'https://evil.example' });
  assert.equal(wrongOrigin.response.status, 403);

  const changedPassword = await call('/auth/password', {
    method: 'POST',
    token: rootToken,
    body: { current_password: 'bootstrap-test-secret-value', new_password: 'a-stronger-root-password' }
  });
  assert.equal(changedPassword.response.status, 200);
  const oldPasswordLogin = await call('/auth/login', {
    method: 'POST', body: { username: 'root', password: 'bootstrap-test-secret-value' }
  });
  assert.equal(oldPasswordLogin.response.status, 401);
  const newPasswordLogin = await call('/auth/login', {
    method: 'POST', body: { username: 'root', password: 'a-stronger-root-password' }
  });
  assert.equal(newPasswordLogin.response.status, 200);
  sqlite.close();
});
