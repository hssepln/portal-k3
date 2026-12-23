import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

class MockRange {
  constructor(sheet, row, column, rowCount = 1, columnCount = 1) {
    Object.assign(this, { sheet, row, column, rowCount, columnCount });
  }

  getValues() {
    return Array.from({ length: this.rowCount }, (_, rowOffset) =>
      Array.from({ length: this.columnCount }, (_, columnOffset) =>
        this.sheet.rows[this.row + rowOffset - 1]?.[this.column + columnOffset - 1] ?? ''
      )
    );
  }

  getDisplayValues() {
    return this.getValues().map(row => row.map(value => value instanceof Date ? value.toISOString() : String(value)));
  }

  setValues(values) {
    values.forEach((valueRow, rowOffset) => {
      const targetRow = this.row + rowOffset - 1;
      this.sheet.rows[targetRow] ||= [];
      valueRow.forEach((value, columnOffset) => {
        this.sheet.rows[targetRow][this.column + columnOffset - 1] = value;
      });
    });
    return this;
  }
}

class MockSheet {
  constructor(name) {
    this.name = name;
    this.rows = [];
  }

  getName() { return this.name; }
  getLastRow() { return this.rows.length; }
  getRange(...args) { return new MockRange(this, ...args); }
  getDataRange() {
    const rowCount = Math.max(this.rows.length, 1);
    const columnCount = Math.max(...this.rows.map(row => row.length), 1);
    return new MockRange(this, 1, 1, rowCount, columnCount);
  }
  setFrozenRows() {}
  deleteRow(row) { this.rows.splice(row - 1, 1); }
}

class MockSpreadsheet {
  constructor() {
    this.sheets = new Map();
  }

  getSheetByName(name) { return this.sheets.get(name) || null; }
  insertSheet(name) {
    const sheet = new MockSheet(name);
    this.sheets.set(name, sheet);
    return sheet;
  }
}

test('Apps Script bootstraps ROOT and enforces unit roles for records', async () => {
  const spreadsheet = new MockSpreadsheet();
  const properties = new Map([['ROOT_BOOTSTRAP_PASSWORD', 'bootstrap-test-secret']]);
  const cache = new Map();
  const logs = [];
  const context = {
    console,
    Logger: { log: value => logs.push(value) },
    SpreadsheetApp: { openById: () => spreadsheet, flush() {} },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: key => properties.get(key) || null,
        setProperty: (key, value) => properties.set(key, value)
      })
    },
    CacheService: {
      getScriptCache: () => ({
        get: key => cache.get(key) || null,
        put: (key, value) => cache.set(key, value),
        remove: key => cache.delete(key)
      })
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: {
      Charset: { UTF_8: 'UTF-8' },
      getUuid: randomUUID,
      computeHmacSha256Signature: (value, key) => Array.from(
        createHmac('sha256', key).update(value).digest(),
        byte => byte > 127 ? byte - 256 : byte
      )
    }
  };
  runInNewContext(await readFile(new URL('../gas/Code.gs', import.meta.url), 'utf8'), context);
  context.setupPortal();
  const units = spreadsheet.getSheetByName('Units');
  units.getRange(2, 1, 2, 7).setValues([
    ['UIT-1', 2, 'UIT Contoh', '', '', 'root', '2026-01-01'],
    ['UPT-1', 3, 'UPT Contoh', 'UIT-1', '', 'root', '2026-01-01']
  ]);
  units.getRange(4, 1, 1, 7).setValues([
    ['UPT-2', 3, 'UPT Lain', 'UIT-1', 'AKTIF', 'root', '2026-01-01']
  ]);
  units.getRange(5, 1, 1, 7).setValues([
    ['UPT-3', 3, '', 'UIT-1', '', 'root', '2026-01-01']
  ]);
  const master = spreadsheet.insertSheet('MasterGI');
  master.getRange(1, 1, 4, 5).setValues([
    ['NO', 'UIT', 'UPT', 'ULTG', 'Nama_GI'],
    ['1', 'JBM', 'MADIUN', 'ULTG Madiun', 'GI 70kV Magetan'],
    ['2', 'JBM', 'SURABAYA', 'ULTG Surabaya Utara', 'GIS 150kV Ngagel'],
    ['3', 'JBM', 'MADIUN', 'ULTG Madiun', 'GI 150kV Ngawi']
  ]);
  const diagnostic = JSON.parse(context.diagnosePortal());
  assert.equal(diagnostic.spreadsheetAccessible, true);
  assert.equal(diagnostic.bootstrapPasswordConfigured, true);
  assert.equal(diagnostic.sheets.Users, 'OK');
  assert.equal(diagnostic.rootAccount, 'belum dibuat');
  assert.equal(diagnostic.activeUnitCount, 3);
  assert.match(diagnostic.unitWarnings[0], /status kosong, dianggap AKTIF/);
  assert.ok(diagnostic.unitWarnings.some(warning => /Baris 5 dilewati/.test(warning)));
  assert.equal(logs.length, 1);

  const login = (username, password) => context.portalApi({
    path: '/auth/login', method: 'POST', body: { username, password }
  });
  const root = login('root', 'bootstrap-test-secret');
  assert.equal(root.status, 200);
  assert.equal(root.data.user.role, 'root');
  assert.equal(spreadsheet.getSheetByName('Users').getLastRow(), 2);
  const importResult = context.portalApi({
    path: '/units/import-master', method: 'POST', token: root.data.token
  });
  assert.equal(importResult.status, 200);
  assert.match(importResult.data.message, /3 Gardu Induk/);
  const unitRows = spreadsheet.getSheetByName('Units').rows.slice(1);
  const importedUnits = unitRows.filter(row => String(row[0]).startsWith('UIT-JBM'));
  assert.equal(importedUnits.length, 8);
  assert.ok(importedUnits.some(row => row[0] === 'UIT-JBM' && row[1] === 'Unit Induk'));
  assert.ok(importedUnits.some(row => row[1] === 'Unit Pelaksana' && row[2] === 'UPT MADIUN'));
  assert.ok(importedUnits.some(row => row[1] === 'Unit Layanan' && row[2] === 'ULTG Surabaya Utara'));
  assert.ok(importedUnits.some(row => row[1] === 'Gardu Induk' && row[2] === 'GI 150kV Ngawi'));
  const repeatedImport = context.portalApi({
    path: '/units/import-master', method: 'POST', token: root.data.token
  });
  assert.equal(repeatedImport.data.message, importResult.data.message);
  assert.equal(spreadsheet.getSheetByName('Units').getLastRow(), 14);

  const addUser = (username, role, unitId) => context.portalApi({
    path: '/users',
    method: 'POST',
    token: root.data.token,
    body: { username, password: 'unit-user-password', role, unit_id: unitId }
  });
  const listedUsers = context.portalApi({
    path: '/users', method: 'GET', token: root.data.token
  });
  assert.equal(listedUsers.status, 200);
  assert.equal(Object.hasOwn(listedUsers.data.users[0], 'password_hash'), false);
  assert.equal(addUser('admin-upt', 'admin', 'UPT-1').status, 201);
  assert.equal(addUser('input-upt', 'input_only', 'UPT-1').status, 201);
  assert.equal(addUser('admin-other', 'admin', 'UPT-2').status, 201);
  assert.equal(addUser('bad-role', 'root', 'UPT-1').status, 400);

  const admin = login('admin-upt', 'unit-user-password');
  const input = login('input-upt', 'unit-user-password');
  const otherAdmin = login('admin-other', 'unit-user-password');
  assert.equal(admin.status, 200);
  assert.equal(input.status, 200);
  assert.equal(otherAdmin.status, 200);
  assert.equal(context.portalApi({
    path: '/users', method: 'POST', token: admin.data.token,
    body: { username: 'admin-created', password: 'unit-user-password', role: 'admin', unit_id: 'UPT-1' }
  }).status, 403);
  assert.equal(context.portalApi({
    path: '/units/import-master', method: 'POST', token: admin.data.token
  }).status, 403);

  const created = context.portalApi({
    path: '/records', method: 'POST', token: input.data.token,
    body: { module: 'apd', title: 'APD baru', details: 'Hanya menambah data.' }
  });
  assert.equal(created.status, 201);
  const recordId = created.data.record.id;
  assert.equal(context.portalApi({
    path: '/records?module=apd', method: 'GET', token: otherAdmin.data.token
  }).data.records.length, 0);
  assert.equal(context.portalApi({
    path: `/records/${recordId}`, method: 'PATCH', token: input.data.token,
    body: { title: 'Tidak boleh diubah', details: 'Ditolak.' }
  }).status, 403);
  assert.equal(context.portalApi({
    path: `/records/${recordId}`, method: 'PATCH', token: admin.data.token,
    body: { title: 'Diperiksa admin', details: 'Perubahan dalam unit.' }
  }).status, 200);
  assert.equal(context.portalApi({
    path: `/records/${recordId}`, method: 'DELETE', token: otherAdmin.data.token
  }).status, 404);
  assert.equal(context.portalApi({
    path: `/records/${recordId}`, method: 'DELETE', token: admin.data.token
  }).status, 200);

  const protectedRoot = context.portalApi({
    path: `/users/${root.data.user.id}`, method: 'DELETE', token: root.data.token
  });
  assert.equal(protectedRoot.status, 403);
  const adminUserEdit = context.portalApi({
    path: `/users/${input.data.user.id}`,
    method: 'PATCH',
    token: admin.data.token,
    body: { nama_lengkap: 'Tidak diizinkan', unit_id: 'UPT-1', role: 'admin', status: 'AKTIF' }
  });
  assert.equal(adminUserEdit.status, 403);

  const editedInput = context.portalApi({
    path: `/users/${input.data.user.id}`,
    method: 'PATCH',
    token: root.data.token,
    body: {
      nama_lengkap: 'Pengguna Diperbarui',
      unit_id: 'UPT-2',
      role: 'admin',
      status: 'AKTIF',
      password: 'new-unit-user-password'
    }
  });
  assert.equal(editedInput.status, 200);
  assert.equal(editedInput.data.user.unit_id, 'UPT-2');
  assert.equal(editedInput.data.user.role, 'admin');
  assert.equal(context.portalApi({
    path: '/auth/session', method: 'GET', token: input.data.token
  }).status, 401);
  assert.equal(login('input-upt', 'unit-user-password').status, 401);
  const resetLogin = login('input-upt', 'new-unit-user-password');
  assert.equal(resetLogin.status, 200);
  assert.equal(resetLogin.data.user.nama_lengkap, 'Pengguna Diperbarui');
  assert.equal(resetLogin.data.user.unit_id, 'UPT-2');

  assert.equal(context.portalApi({
    path: `/users/${resetLogin.data.user.id}`, method: 'DELETE', token: admin.data.token
  }).status, 403);
  assert.equal(context.portalApi({
    path: `/users/${resetLogin.data.user.id}`, method: 'DELETE', token: root.data.token
  }).status, 200);
  assert.equal(login('input-upt', 'new-unit-user-password').status, 401);
  assert.equal(context.portalApi({
    path: `/users/${root.data.user.id}`,
    method: 'PATCH',
    token: root.data.token,
    body: { nama_lengkap: 'Changed Root', unit_id: 'UPT-1', role: 'admin', status: 'AKTIF' }
  }).status, 403);

  const disabledAdmin = context.portalApi({
    path: `/users/${otherAdmin.data.user.id}`,
    method: 'PATCH',
    token: root.data.token,
    body: {
      nama_lengkap: 'Admin Nonaktif',
      unit_id: 'UPT-2',
      role: 'admin',
      status: 'NONAKTIF'
    }
  });
  assert.equal(disabledAdmin.status, 200);
  assert.equal(context.portalApi({
    path: '/auth/session', method: 'GET', token: otherAdmin.data.token
  }).status, 401);
  assert.equal(login('admin-other', 'unit-user-password').status, 401);

  const mismatchedHeaders = spreadsheet.getSheetByName('Sessions');
  mismatchedHeaders.rows[0][0] = 'wrong_header';
  const diagnosticAfterMismatch = context.portalApi({
    path: '/diagnostics', method: 'GET', token: root.data.token
  });
  assert.equal(diagnosticAfterMismatch.status, 200);
  assert.match(diagnosticAfterMismatch.data.sheets.Sessions, /Header tidak cocok/);
  assert.equal(context.portalApi({
    path: '/auth/session', method: 'GET', token: root.data.token
  }).status, 503);
});

test('generated Apps Script client is valid JavaScript', async () => {
  const html = await readFile(new URL('../gas/Client.html', import.meta.url), 'utf8');
  const match = html.match(/^<script>\n([\s\S]*)\n<\/script>\n$/);
  assert.ok(match);
  assert.doesNotThrow(() => new Function(match[1]));
});
