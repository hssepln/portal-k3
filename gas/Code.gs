const PORTAL = Object.freeze({
  spreadsheetId: '1QV4lukAKnhG4ayIL25BUTfsCPihlilNV6F4TdbvQ6fU',
  sessionSeconds: 8 * 60 * 60,
  passwordIterations: 1,
  loginLimit: 8,
  loginWindowSeconds: 15 * 60,
  levels: ['PLN Pusat', 'Unit Induk', 'Unit Pelaksana', 'Unit Layanan', 'Gardu Induk', 'Lainnya'],
  modules: ['APD', 'BA', 'Pembukuan']
});

const SHEET_HEADERS = Object.freeze({
  Users: ['user_id', 'username', 'password_hash', 'password_salt', 'password_iterations', 'nama_lengkap', 'unit_level', 'unit_id', 'role', 'status', 'created_by', 'created_at', 'updated_at', 'last_login_at'],
  Units: ['unit_id', 'unit_level', 'nama_unit', 'parent_unit_id', 'status', 'created_by', 'created_at'],
  Sessions: ['session_id', 'token_hash', 'user_id', 'created_at', 'expires_at', 'revoked_at', 'last_seen_at'],
  APD: ['record_id', 'unit_id', 'kode_apd', 'nama_apd', 'kategori', 'merek', 'model', 'serial_number', 'jumlah', 'tanggal_perolehan', 'kondisi', 'tanggal_pemeriksaan', 'pemeriksaan_berikutnya', 'catatan', 'status', 'created_by', 'created_at', 'updated_by', 'updated_at'],
  BA: ['record_id', 'unit_id', 'nomor_ba', 'judul', 'tanggal_kegiatan', 'lokasi', 'jenis_kegiatan', 'uraian', 'peserta', 'file_url', 'status', 'created_by', 'created_at', 'updated_by', 'updated_at'],
  Pembukuan: ['record_id', 'unit_id', 'tanggal', 'jenis_transaksi', 'kategori', 'deskripsi', 'referensi_ba', 'debit', 'kredit', 'created_by', 'created_at', 'updated_by', 'updated_at'],
  AuditLog: ['event_id', 'actor_user_id', 'actor_username', 'action', 'target_sheet', 'target_record_id', 'unit_id', 'occurred_at', 'details']
});

let spreadsheetCache = null;

function doGet() {
  const template = HtmlService.createTemplateFromFile('App');
  return template.evaluate()
    .setTitle('Portal K3')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

function setupPortal() {
  spreadsheetCache = null;
  const properties = PropertiesService.getScriptProperties();
  if (!properties.getProperty('ROOT_BOOTSTRAP_PASSWORD')) {
    throw new Error('Tambahkan Script Property ROOT_BOOTSTRAP_PASSWORD terlebih dahulu, lalu jalankan setupPortal lagi.');
  }
  if (!properties.getProperty('PORTAL_AUTH_PEPPER')) {
    properties.setProperty('PORTAL_AUTH_PEPPER', randomHex_(32));
  }

  const spreadsheet = SpreadsheetApp.openById(PORTAL.spreadsheetId);
  Object.keys(SHEET_HEADERS).forEach(name => {
    let sheet = spreadsheet.getSheetByName(name);
    if (!sheet) sheet = spreadsheet.insertSheet(name);
    const expected = SHEET_HEADERS[name];
    const firstRow = sheet.getLastRow()
      ? sheet.getRange(1, 1, 1, expected.length).getDisplayValues()[0]
      : [];
    if (!firstRow.length || firstRow.every(value => !value)) {
      sheet.getRange(1, 1, 1, expected.length).setValues([expected]);
    } else if (expected.some((value, index) => firstRow[index] !== value)) {
      throw new Error(`Header tab ${name} tidak cocok. Bandingkan dengan gas/Code.gs sebelum menjalankan setup.`);
    }
    sheet.setFrozenRows(1);
  });
  return 'Struktur Portal K3 sudah siap. Tab data tetap kosong sampai digunakan aplikasi.';
}

function importUnitsFromMasterGI_(actor) {
  spreadsheetCache = null;
  const spreadsheet = SpreadsheetApp.openById(PORTAL.spreadsheetId);
  const source = spreadsheet.getSheetByName('MasterGI');
  if (!source || source.getLastRow() < 2) {
    throw new Error('Buat tab MasterGI dan paste tabel GI mulai dari A1 terlebih dahulu.');
  }
  const data = source.getDataRange().getDisplayValues();
  const headers = data[0].map(value => String(value).trim().toLowerCase());
  const column = name => headers.indexOf(name.toLowerCase());
  const required = ['NO', 'UIT', 'UPT', 'ULTG', 'Nama_GI'];
  const missing = required.filter(name => column(name) < 0);
  if (missing.length) throw new Error(`Header MasterGI tidak lengkap: ${missing.join(', ')}.`);

  const seenNumbers = new Set();
  const rows = data.slice(1).map((values, index) => {
    const rowNumber = index + 2;
    const number = String(values[column('NO')] || '').trim();
    const uit = String(values[column('UIT')] || '').trim();
    const upt = String(values[column('UPT')] || '').trim();
    const ultg = String(values[column('ULTG')] || '').trim();
    const giName = String(values[column('Nama_GI')] || '').trim();
    if (![number, uit, upt, ultg, giName].some(Boolean)) return null;
    if (!number || !/^[0-9]+$/.test(number)) throw new Error(`NO pada baris ${rowNumber} harus berupa angka.`);
    if (seenNumbers.has(number)) throw new Error(`NO ${number} muncul lebih dari sekali di MasterGI.`);
    if (!uit || !upt || !ultg || !giName) throw new Error(`Baris ${rowNumber} belum lengkap; isi UIT, UPT, ULTG, dan Nama_GI.`);
    seenNumbers.add(number);
    return { number, uit, upt, ultg, giName };
  }).filter(Boolean);
  if (!rows.length) throw new Error('Tidak ada baris unit GI yang dapat diimpor.');

  const now = new Date().toISOString();
  const units = new Map();
  const addUnit = (id, level, name, parentId) => {
    if (units.has(id)) return;
    units.set(id, {
      unit_id: id,
      unit_level: level,
      nama_unit: name,
      parent_unit_id: parentId,
      status: 'AKTIF',
      created_by: 'root',
      created_at: now
    });
  };
  const parentId = name => slug_(name);
  addUnit('PLN-PUSAT', 'PLN Pusat', 'PLN Pusat', '');
  rows.forEach(row => {
    const uitId = `UIT-${parentId(row.uit)}`;
    const uptId = `${uitId}-UPT-${parentId(row.upt)}`;
    const ultgId = `${uptId}-ULTG-${parentId(row.ultg)}`;
    addUnit(uitId, 'Unit Induk', `UIT ${row.uit}`, 'PLN-PUSAT');
    addUnit(uptId, 'Unit Pelaksana', `UPT ${row.upt}`, uitId);
    addUnit(ultgId, 'Unit Layanan', row.ultg, uptId);
    addUnit(`${ultgId}-GI-${row.number.padStart(3, '0')}`, 'Gardu Induk', row.giName, ultgId);
  });

  const unitRows = [...units.values()];
  withLock_(() => {
    const sheet = getSheet_('Units');
    const existing = new Map(readRows_('Units').map(row => [String(row.unit_id), row]));
    let inserted = 0;
    let updated = 0;
    unitRows.forEach(unit => {
      const current = existing.get(unit.unit_id);
      if (current) {
        writeRow_('Units', current._row, { ...current, ...unit });
        updated++;
      } else {
        appendRow_('Units', unit);
        inserted++;
      }
    });
    appendAudit_(actor, 'UNITS_IMPORT', 'Units', '', '', `${inserted} baru, ${updated} diperbarui`);
    SpreadsheetApp.flush();
  });

  const result = `${unitRows.length} unit siap (${rows.length} Gardu Induk; ${unitRows.length - rows.length} unit induk). ${unitRows.length} baris diproses di tab Units.`;
  Logger.log(JSON.stringify({ event: 'units_import', rowsRead: rows.length, unitsWritten: unitRows.length }));
  return result;
}

function slug_(value) {
  const slug = String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!slug) throw new Error(`Nama unit tidak dapat dijadikan ID: ${value}`);
  return slug;
}

function diagnosePortal() {
  const report = {
    spreadsheetAccessible: false,
    bootstrapPasswordConfigured: false,
    authPepperConfigured: false,
    sheets: {},
    rootAccount: 'belum dibuat',
    activeUnitCount: null
  };
  const properties = PropertiesService.getScriptProperties();
  report.bootstrapPasswordConfigured = Boolean(properties.getProperty('ROOT_BOOTSTRAP_PASSWORD'));
  report.authPepperConfigured = Boolean(properties.getProperty('PORTAL_AUTH_PEPPER'));

  try {
    spreadsheetCache = SpreadsheetApp.openById(PORTAL.spreadsheetId);
    report.spreadsheetAccessible = true;
    Object.keys(SHEET_HEADERS).forEach(name => {
      try {
        const sheet = spreadsheetCache.getSheetByName(name);
        if (!sheet) {
          report.sheets[name] = 'tab tidak ditemukan';
          return;
        }
        const expected = SHEET_HEADERS[name];
        const actual = sheet.getRange(1, 1, 1, expected.length).getDisplayValues()[0];
        const mismatched = expected.filter((header, index) => actual[index] !== header);
        report.sheets[name] = mismatched.length ? `header tidak cocok: ${mismatched.join(', ')}` : 'OK';
      } catch {
        report.sheets[name] = 'gagal membaca header';
      }
    });

    if (report.sheets.Users === 'OK') {
      const users = readRows_('Users');
      const root = users.find(user => String(user.username).toLowerCase() === 'root');
      if (root) {
        report.rootAccount = root.password_hash && root.password_salt &&
          Number(root.password_iterations) === PORTAL.passwordIterations
          ? 'ada; format hash valid'
          : 'ada; format hash salah—hapus baris ROOT agar dapat dibuat ulang';
      }
    }

    if (report.sheets.Units === 'OK') {
      const catalog = activeUnits_();
      report.activeUnitCount = catalog.units.length;
      report.unitWarnings = catalog.warnings;
    }
  } catch {
    report.spreadsheetAccessible = false;
  }
  const output = JSON.stringify(report, null, 2);
  Logger.log(output);
  return output;
}

function portalApi(request) {
  spreadsheetCache = null;
  try {
    if (!request || typeof request !== 'object') throw apiError_('Permintaan tidak valid.', 400);
    const method = String(request.method || 'GET').toUpperCase();
    const path = String(request.path || '').split('?')[0];
    const body = request.body && typeof request.body === 'object' ? request.body : {};

    if (path === '/diagnostics' && method === 'GET') return diagnosePortal_(request.token);
    assertConfigured_();
    if (path === '/auth/login' && method === 'POST') return login_(body);
    if (path === '/auth/session' && method === 'GET') {
      const user = authenticate_(request.token);
      return success_({ user: publicUser_(user) });
    }
    if (path === '/auth/logout' && method === 'POST') return logout_(request.token);
    if (path === '/auth/password' && method === 'POST') return changePassword_(request.token, body);
    if (path === '/users' && method === 'GET') return listUsers_(request.token);
    if (path === '/users' && method === 'POST') return createUser_(request.token, body);
    const userMatch = path.match(/^\/users\/([a-zA-Z0-9-]{1,80})$/);
    if (userMatch && method === 'PATCH') return updateUser_(request.token, userMatch[1], body);
    if (userMatch && method === 'DELETE') return deleteUser_(request.token, userMatch[1]);
    if (path === '/units/import-master' && method === 'POST') {
      const actor = authenticate_(request.token);
      if (actor.role !== 'root') throw apiError_('Hanya ROOT yang dapat mengimpor daftar unit.', 403);
      return success_({ message: importUnitsFromMasterGI_(actor) });
    }
    if (path === '/records' && method === 'GET') return listRecords_(request.token, request.path);
    if (path === '/records' && method === 'POST') return createRecord_(request.token, body);
    const match = path.match(/^\/records\/([a-zA-Z0-9-]{1,80})$/);
    if (match && method === 'PATCH') return updateRecord_(request.token, match[1], body);
    if (match && method === 'DELETE') return deleteRecord_(request.token, match[1]);
    throw apiError_('Endpoint tidak ditemukan.', 404);
  } catch (error) {
    const status = error.status || 500;
    Logger.log(JSON.stringify({
      event: 'portal_api_error',
      status,
      message: String(error.message || 'Unknown error'),
      stack: status === 500 ? String(error.stack || '') : undefined
    }));
    return { status, error: status >= 500 ? 'Terjadi kesalahan server.' : error.message };
  }
}

function diagnosePortal_(token) {
  const actor = authenticate_(token);
  if (actor.role !== 'root') throw apiError_('Akses ditolak.', 403);
  const diagnostic = {
    spreadsheetAccessible: true,
    bootstrapPasswordConfigured: Boolean(PropertiesService.getScriptProperties().getProperty('ROOT_BOOTSTRAP_PASSWORD')),
    authPepperConfigured: Boolean(PropertiesService.getScriptProperties().getProperty('PORTAL_AUTH_PEPPER')),
    sheets: {},
    userCount: null,
    rootAccount: 'belum dibuat',
    units: []
  };
  for (const name of Object.keys(SHEET_HEADERS)) {
    try {
      const sheet = getSheet_(name);
      const headers = sheet.getRange(1, 1, 1, SHEET_HEADERS[name].length).getDisplayValues()[0];
      const mismatches = SHEET_HEADERS[name].filter((header, index) => headers[index] !== header);
      diagnostic.sheets[name] = mismatches.length ? `Header tidak cocok: ${mismatches.join(', ')}` : 'OK';
    } catch (error) {
      diagnostic.sheets[name] = String(error.message || 'Tab tidak dapat dibaca');
    }
  }
  if (diagnostic.sheets.Users === 'OK') {
    const users = readRows_('Users');
    diagnostic.userCount = users.length;
    const root = users.find(user => String(user.username).toLowerCase() === 'root');
    if (root) {
      diagnostic.rootAccount = root.password_hash && root.password_salt &&
        Number(root.password_iterations) === PORTAL.passwordIterations
        ? 'Format hash OK'
        : 'Format password tidak cocok; reset akun melalui administrator';
    }
  }
  if (diagnostic.sheets.Units === 'OK') {
    try {
      const catalog = activeUnits_();
      diagnostic.units = catalog.units.map(unit => ({
        unit_id: unit.unit_id,
        unit_level: unit.unit_level,
        nama_unit: unit.nama_unit,
        status: 'AKTIF'
      }));
      diagnostic.unitWarnings = catalog.warnings;
    } catch (error) {
      diagnostic.sheets.Units = String(error.message || 'Data unit tidak valid');
    }
  }
  Logger.log(JSON.stringify({ event: 'portal_diagnostics', diagnostic }));
  return success_(diagnostic);
}

function login_(body) {
  const username = String(body.username || '').trim().toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';
  if (!/^[a-z0-9._-]{3,40}$/.test(username) || !password || password.length > 256) {
    throw apiError_('Username atau kata sandi tidak valid.', 400);
  }

  const cache = CacheService.getScriptCache();
  const lockKey = `login:${hashText_(username)}`;
  const result = withLock_(() => {
    const attempts = Number(cache.get(lockKey) || 0);
    if (attempts >= PORTAL.loginLimit) return { blocked: true };
    const users = readRows_('Users');
    let user = users.find(row => String(row.username).toLowerCase() === username);
    if (!user && username === 'root' && users.length === 0) {
      const bootstrapPassword = PropertiesService.getScriptProperties().getProperty('ROOT_BOOTSTRAP_PASSWORD');
      if (constantTimeEqual_(password, bootstrapPassword || '')) user = createRootLocked_();
    }

    const validPassword = user
      ? verifyPassword_(password, user.password_salt, Number(user.password_iterations), user.password_hash)
      : verifyPassword_(password, randomHex_(16), PORTAL.passwordIterations, randomHex_(32));
    if (!user || String(user.status).toUpperCase() !== 'AKTIF' || !validPassword) {
      cache.put(lockKey, String(attempts + 1), PORTAL.loginWindowSeconds);
      return { invalid: true };
    }

    const now = new Date();
    user.last_login_at = now.toISOString();
    user.updated_at = now.toISOString();
    writeRow_('Users', user._row, user);
    const token = randomHex_(32);
    const expiresAt = new Date(now.getTime() + PORTAL.sessionSeconds * 1000).toISOString();
    appendRow_('Sessions', {
      session_id: Utilities.getUuid(),
      token_hash: hashText_(token),
      user_id: user.user_id,
      created_at: now.toISOString(),
      expires_at: expiresAt,
      revoked_at: '',
      last_seen_at: now.toISOString()
    });
    appendAudit_(user, 'LOGIN', 'Users', user.user_id, user.unit_id, '');
    cache.remove(lockKey);
    return { token, expires_at: expiresAt, user: publicUser_(user) };
  });

  if (result.blocked) throw apiError_('Terlalu banyak percobaan. Coba lagi dalam 15 menit.', 429);
  if (result.invalid) throw apiError_('Username atau kata sandi salah.', 401);
  return success_(result);
}

function createRootLocked_() {
  const secret = PropertiesService.getScriptProperties().getProperty('ROOT_BOOTSTRAP_PASSWORD');
  const salt = randomHex_(16);
  const now = new Date().toISOString();
  const root = {
    user_id: Utilities.getUuid(),
    username: 'root',
    password_salt: salt,
    password_iterations: PORTAL.passwordIterations,
    nama_lengkap: 'Administrator ROOT',
    unit_level: 'PLN Pusat',
    unit_id: 'PLN-PUSAT',
    role: 'root',
    status: 'AKTIF',
    created_by: 'system',
    created_at: now,
    updated_at: now,
    last_login_at: ''
  };
  root.password_hash = hashPassword_(secret, salt, PORTAL.passwordIterations);
  appendRow_('Users', root);
  root._row = getSheet_('Users').getLastRow();
  return root;
}

function authenticate_(token) {
  if (typeof token !== 'string' || !/^[0-9a-f]{64}$/i.test(token)) throw apiError_('Sesi tidak valid atau telah berakhir.', 401);
  const digest = hashText_(token);
  const now = Date.now();
  const session = readRows_('Sessions').find(row =>
    row.token_hash === digest && !row.revoked_at && Date.parse(row.expires_at) > now
  );
  if (!session) throw apiError_('Sesi tidak valid atau telah berakhir.', 401);
  const user = readRows_('Users').find(row => row.user_id === session.user_id && String(row.status).toUpperCase() === 'AKTIF');
  if (!user) throw apiError_('Akun tidak aktif atau tidak ditemukan.', 401);
  return user;
}

function logout_(token) {
  if (typeof token !== 'string' || !/^[0-9a-f]{64}$/i.test(token)) return success_({ ok: true });
  const digest = hashText_(token);
  withLock_(() => {
    const session = readRows_('Sessions').find(row => row.token_hash === digest && !row.revoked_at);
    if (session) {
      session.revoked_at = new Date().toISOString();
      writeRow_('Sessions', session._row, session);
    }
  });
  return success_({ ok: true });
}

function listUsers_(token) {
  const actor = authenticate_(token);
  if (actor.role !== 'root') throw apiError_('Akses ditolak.', 403);
  const catalog = activeUnits_();
  const users = readRows_('Users').map(row => publicUser_(row));
  return success_({ users, units: catalog.units, unit_warnings: catalog.warnings });
}

function createUser_(token, body) {
  const actor = authenticate_(token);
  if (actor.role !== 'root') throw apiError_('Hanya ROOT yang dapat membuat user.', 403);
  const username = String(body.username || '').trim().toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';
  const role = String(body.role || '');
  const unitId = String(body.unit_id || '').trim();
  if (!/^[a-z0-9._-]{3,40}$/.test(username)) throw apiError_('Username harus 3–40 karakter dan hanya berisi huruf, angka, titik, garis bawah, atau tanda hubung.', 400);
  if (password.length < 8 || password.length > 256) throw apiError_('Password sementara harus memiliki 8–256 karakter.', 400);
  if (!['admin', 'input_only'].includes(role)) throw apiError_('Hak akses harus admin atau input-only.', 400);

  const unit = activeUnits_().units.find(row => row.unit_id === unitId);
  if (!unit) throw apiError_('Pilih unit aktif yang lengkap dari daftar.', 400);
  const salt = randomHex_(16);
  const now = new Date().toISOString();
  const user = {
    user_id: Utilities.getUuid(),
    username,
    password_hash: hashPassword_(password, salt, PORTAL.passwordIterations),
    password_salt: salt,
    password_iterations: PORTAL.passwordIterations,
    nama_lengkap: String(body.nama_lengkap || username).trim().slice(0, 100),
    unit_level: unit.unit_level,
    unit_id: unit.unit_id,
    role,
    status: 'AKTIF',
    created_by: actor.user_id,
    created_at: now,
    updated_at: now,
    last_login_at: ''
  };
  withLock_(() => {
    if (readRows_('Users').some(row => String(row.username).toLowerCase() === username)) {
      throw apiError_('Username sudah digunakan.', 409);
    }
    appendRow_('Users', user);
    appendAudit_(actor, 'USER_CREATE', 'Users', user.user_id, unit.unit_id, `${username} / ${role}`);
  });
  return { status: 201, data: { user: publicUser_(user) } };
}

function updateUser_(token, userId, body) {
  const actor = authenticate_(token);
  if (actor.role !== 'root') throw apiError_('Hanya ROOT yang dapat mengubah user.', 403);
  return withLock_(() => {
    const user = readRows_('Users').find(row => row.user_id === userId);
    if (!user) throw apiError_('User tidak ditemukan.', 404);
    if (user.role === 'root') throw apiError_('Akun ROOT utama tidak dapat diubah dari pengelolaan user.', 403);

    const name = String(body.nama_lengkap || '').trim();
    const unitId = String(body.unit_id || '').trim();
    const role = String(body.role || '');
    const status = String(body.status || '').toUpperCase();
    const unit = activeUnits_().units.find(row => row.unit_id === unitId);
    if (!name || name.length > 100) throw apiError_('Nama lengkap wajib diisi (maksimal 100 karakter).', 400);
    if (!unit) throw apiError_('Pilih unit aktif yang lengkap dari daftar.', 400);
    if (!['admin', 'input_only'].includes(role)) throw apiError_('Hak akses harus admin atau input-only.', 400);
    if (!['AKTIF', 'NONAKTIF'].includes(status)) throw apiError_('Status user harus AKTIF atau NONAKTIF.', 400);

    user.nama_lengkap = name;
    user.unit_id = unit.unit_id;
    user.unit_level = unit.unit_level;
    user.role = role;
    user.status = status;
    user.updated_at = new Date().toISOString();
    const newPassword = typeof body.password === 'string' ? body.password : '';
    if (newPassword) {
      if (newPassword.length < 8 || newPassword.length > 256) {
        throw apiError_('Password baru harus memiliki 8–256 karakter.', 400);
      }
      const salt = randomHex_(16);
      user.password_salt = salt;
      user.password_iterations = PORTAL.passwordIterations;
      user.password_hash = hashPassword_(newPassword, salt, PORTAL.passwordIterations);
    }

    writeRow_('Users', user._row, user);
    if (status === 'NONAKTIF' || newPassword) revokeUserSessions_(user.user_id);
    appendAudit_(actor, 'USER_UPDATE', 'Users', user.user_id, user.unit_id, `${user.username} / ${role} / ${status}`);
    return success_({ user: publicUser_(user) });
  });
}

function deleteUser_(token, userId) {
  const actor = authenticate_(token);
  if (actor.role !== 'root') throw apiError_('Hanya ROOT yang dapat menghapus user.', 403);
  return withLock_(() => {
    const user = readRows_('Users').find(row => row.user_id === userId);
    if (!user) throw apiError_('User tidak ditemukan.', 404);
    if (user.role === 'root' || user.user_id === actor.user_id) {
      throw apiError_('Akun ROOT yang sedang digunakan tidak dapat dihapus.', 403);
    }
    revokeUserSessions_(user.user_id);
    appendAudit_(actor, 'USER_DELETE', 'Users', user.user_id, user.unit_id, user.username);
    getSheet_('Users').deleteRow(user._row);
    return success_({ ok: true });
  });
}

function revokeUserSessions_(userId) {
  const revokedAt = new Date().toISOString();
  readRows_('Sessions').forEach(session => {
    if (session.user_id === userId && !session.revoked_at) {
      session.revoked_at = revokedAt;
      writeRow_('Sessions', session._row, session);
    }
  });
}

function changePassword_(token, body) {
  const actor = authenticate_(token);
  const currentPassword = typeof body.current_password === 'string' ? body.current_password : '';
  const newPassword = typeof body.new_password === 'string' ? body.new_password : '';
  if (newPassword.length < 12 || newPassword.length > 256) throw apiError_('Password baru harus memiliki minimal 12 karakter.', 400);
  if (!verifyPassword_(currentPassword, actor.password_salt, Number(actor.password_iterations), actor.password_hash)) {
    throw apiError_('Password saat ini salah.', 401);
  }
  const salt = randomHex_(16);
  actor.password_salt = salt;
  actor.password_iterations = PORTAL.passwordIterations;
  actor.password_hash = hashPassword_(newPassword, salt, PORTAL.passwordIterations);
  actor.updated_at = new Date().toISOString();
  const currentHash = hashText_(token);
  withLock_(() => {
    writeRow_('Users', actor._row, actor);
    readRows_('Sessions').forEach(session => {
      if (session.user_id === actor.user_id && session.token_hash !== currentHash && !session.revoked_at) {
        session.revoked_at = actor.updated_at;
        writeRow_('Sessions', session._row, session);
      }
    });
    appendAudit_(actor, 'PASSWORD_CHANGE', 'Users', actor.user_id, actor.unit_id, '');
  });
  return success_({ ok: true });
}

function listRecords_(token, originalPath) {
  const actor = authenticate_(token);
  const query = String(originalPath).split('?')[1] || '';
  const moduleName = (query.match(/(?:^|&)module=([^&]*)/) || [])[1];
  const module = decodeURIComponent(moduleName || '').toUpperCase();
  if (!PORTAL.modules.includes(module)) throw apiError_('Modul tidak valid.', 400);
  const records = readRows_(module)
    .filter(row => actor.role === 'root' || row.unit_id === actor.unit_id)
    .map(row => publicRecord_(module, row))
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  return success_({ records });
}

function createRecord_(token, body) {
  const actor = authenticate_(token);
  const module = String(body.module || '').toUpperCase();
  const title = String(body.title || '').trim();
  const details = String(body.details || '').trim();
  if (!PORTAL.modules.includes(module)) throw apiError_('Modul tidak valid.', 400);
  if (!title || title.length > 120 || !details || details.length > 4000) {
    throw apiError_('Judul dan keterangan wajib diisi (maksimal 120 dan 4000 karakter).', 400);
  }
  const id = Utilities.getUuid();
  const now = new Date().toISOString();
  const row = recordRow_(module, actor, id, title, details, now);
  withLock_(() => {
    appendRow_(module, row);
    appendAudit_(actor, 'RECORD_CREATE', module, id, actor.unit_id, title);
  });
  return { status: 201, data: { record: publicRecord_(module, row) } };
}

function updateRecord_(token, id, body) {
  const actor = authenticate_(token);
  if (!['root', 'admin'].includes(actor.role)) throw apiError_('Akun input-only hanya dapat menambah data.', 403);
  const title = String(body.title || '').trim();
  const details = String(body.details || '').trim();
  if (!title || title.length > 120 || !details || details.length > 4000) {
    throw apiError_('Judul dan keterangan wajib diisi (maksimal 120 dan 4000 karakter).', 400);
  }
  return mutateRecord_(actor, id, 'RECORD_UPDATE', row => {
    setRecordText_(row, title, details);
    row.updated_by = actor.user_id;
    row.updated_at = new Date().toISOString();
  });
}

function deleteRecord_(token, id) {
  const actor = authenticate_(token);
  if (!['root', 'admin'].includes(actor.role)) throw apiError_('Akun input-only hanya dapat menambah data.', 403);
  return mutateRecord_(actor, id, 'RECORD_DELETE', (row, sheet, record) => {
    sheet.deleteRow(record._row);
    appendAudit_(actor, 'RECORD_DELETE', sheet.getName(), id, record.unit_id, '');
  }, true);
}

function mutateRecord_(actor, id, action, callback, deleted) {
  return withLock_(() => {
    for (const module of PORTAL.modules) {
      const sheet = getSheet_(module);
      const record = readRows_(module).find(row => row.record_id === id);
      if (!record) continue;
      if (actor.role !== 'root' && record.unit_id !== actor.unit_id) {
        throw apiError_('Catatan tidak ditemukan pada unit Anda.', 404);
      }
      callback(record, sheet, record);
      if (!deleted) {
        writeRow_(module, record._row, record);
        appendAudit_(actor, action, module, id, record.unit_id, record.title || record.nama_apd || record.judul || '');
        return success_({ ok: true });
      }
      return success_({ ok: true });
    }
    throw apiError_('Catatan tidak ditemukan.', 404);
  });
}

function recordRow_(module, actor, id, title, details, now) {
  if (module === 'APD') {
    return {
      record_id: id, unit_id: actor.unit_id, kode_apd: `APD-${id.slice(0, 8)}`,
      nama_apd: title, kategori: '', merek: '', model: '', serial_number: '',
      jumlah: 1, tanggal_perolehan: '', kondisi: 'Belum diperiksa',
      tanggal_pemeriksaan: '', pemeriksaan_berikutnya: '', catatan: details,
      status: 'AKTIF', created_by: actor.user_id, created_at: now,
      updated_by: actor.user_id, updated_at: now
    };
  }
  if (module === 'BA') {
    return {
      record_id: id, unit_id: actor.unit_id, nomor_ba: `BA-${id.slice(0, 8)}`,
      judul: title, tanggal_kegiatan: now.slice(0, 10), lokasi: '',
      jenis_kegiatan: '', uraian: details, peserta: '', file_url: '',
      status: 'DRAFT', created_by: actor.user_id, created_at: now,
      updated_by: actor.user_id, updated_at: now
    };
  }
  return {
    record_id: id, unit_id: actor.unit_id, tanggal: now.slice(0, 10),
    jenis_transaksi: 'Catatan', kategori: title, deskripsi: details,
    referensi_ba: '', debit: 0, kredit: 0, created_by: actor.user_id,
    created_at: now, updated_by: actor.user_id, updated_at: now
  };
}

function publicRecord_(module, row) {
  return {
    id: row.record_id,
    module: module.toLowerCase(),
    title: row.nama_apd || row.judul || row.kategori || '',
    details: row.catatan || row.uraian || row.deskripsi || '',
    unit_id: row.unit_id,
    created_at: isoDate_(row.created_at)
  };
}

function setRecordText_(row, title, details) {
  if (row.nama_apd !== undefined) {
    row.nama_apd = title;
    row.catatan = details;
  } else if (row.judul !== undefined) {
    row.judul = title;
    row.uraian = details;
  } else {
    row.kategori = title;
    row.deskripsi = details;
  }
}

function publicUser_(user) {
  const unit = user.role === 'root' ? null : readRows_('Units').find(row => row.unit_id === user.unit_id);
  return {
    id: user.user_id,
    username: user.username,
    nama_lengkap: user.nama_lengkap,
    org_level: user.unit_level,
    unit_level: user.unit_level,
    unit_id: user.unit_id,
    org_unit: unit ? unit.nama_unit : (user.role === 'root' ? 'PLN Pusat' : user.unit_id),
    role: user.role,
    status: user.status
  };
}

function activeUnits_() {
  const rows = readRows_('Units');
  const ids = new Set();
  const units = [];
  const warnings = [];
  rows.forEach((row, index) => {
    const id = String(row.unit_id || '').trim();
    const level = normalizeUnitLevel_(row.unit_level);
    const name = String(row.nama_unit || '').trim();
    if (!id && !level && !name) return;
    if (!id || !level || !name) {
      warnings.push(`Baris ${row._row || index + 2} dilewati: unit_id, unit_level, dan nama_unit harus diisi.`);
      return;
    }
    if (ids.has(id)) {
      warnings.push(`Baris ${row._row || index + 2} dilewati: unit_id ${id} duplikat.`);
      return;
    }
    ids.add(id);
    const status = String(row.status || '').trim().toUpperCase();
    if (status && !['AKTIF', 'ACTIVE'].includes(status)) return;
    if (!status) warnings.push(`Baris ${row._row || index + 2}: status kosong, dianggap AKTIF.`);
    units.push({
      unit_id: id,
      unit_level: level,
      nama_unit: name,
      parent_unit_id: String(row.parent_unit_id || '')
    });
  });
  return { units, warnings };
}

function normalizeUnitLevel_(value) {
  const level = String(value ?? '').trim();
  const numeric = level.match(/^([1-6])(?:\.0+)?$/);
  if (numeric) return PORTAL.levels[Number(numeric[1]) - 1];
  return PORTAL.levels.find(name => name.toLowerCase() === level.toLowerCase()) || '';
}

function assertConfigured_() {
  const properties = PropertiesService.getScriptProperties();
  if (!properties.getProperty('ROOT_BOOTSTRAP_PASSWORD') || !properties.getProperty('PORTAL_AUTH_PEPPER')) {
    throw apiError_('Backend belum disiapkan. Administrator harus menjalankan setupPortal.', 503);
  }
  Object.keys(SHEET_HEADERS).forEach(name => {
    const sheet = getSheet_(name);
    const actual = sheet.getRange(1, 1, 1, SHEET_HEADERS[name].length).getDisplayValues()[0];
    if (SHEET_HEADERS[name].some((header, index) => actual[index] !== header)) {
      throw apiError_(`Header tab ${name} tidak sesuai.`, 503);
    }
  });
}

function getSpreadsheet_() {
  if (!spreadsheetCache) spreadsheetCache = SpreadsheetApp.openById(PORTAL.spreadsheetId);
  return spreadsheetCache;
}

function getSheet_(name) {
  const sheet = getSpreadsheet_().getSheetByName(name);
  if (!sheet) throw apiError_(`Tab ${name} tidak ditemukan.`, 503);
  return sheet;
}

function readRows_(name) {
  const sheet = getSheet_(name);
  const headers = SHEET_HEADERS[name];
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  return sheet.getRange(2, 1, lastRow - 1, headers.length).getValues().map((values, index) => {
    const row = { _row: index + 2 };
    headers.forEach((header, column) => { row[header] = values[column]; });
    return row;
  }).filter(row => headers.some(header => row[header] !== '' && row[header] !== null));
}

function appendRow_(name, object) {
  const sheet = getSheet_(name);
  const headers = SHEET_HEADERS[name];
  const row = headers.map(header => sheetValue_(object[header]));
  const nextRow = sheet.getLastRow() + 1;
  sheet.getRange(nextRow, 1, 1, headers.length).setValues([row]);
  return nextRow;
}

function writeRow_(name, rowNumber, object) {
  const headers = SHEET_HEADERS[name];
  getSheet_(name).getRange(rowNumber, 1, 1, headers.length)
    .setValues([headers.map(header => sheetValue_(object[header]))]);
}

function appendAudit_(actor, action, targetSheet, targetId, unitId, details) {
  appendRow_('AuditLog', {
    event_id: Utilities.getUuid(),
    actor_user_id: actor.user_id,
    actor_username: actor.username,
    action,
    target_sheet: targetSheet,
    target_record_id: targetId,
    unit_id: unitId,
    occurred_at: new Date().toISOString(),
    details
  });
}

function withLock_(callback) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    return callback();
  } finally {
    lock.releaseLock();
  }
}

function hashPassword_(password, salt, iterations) {
  const pepper = PropertiesService.getScriptProperties().getProperty('PORTAL_AUTH_PEPPER');
  return bytesToHex_(Utilities.computeHmacSha256Signature(
    `${salt}:${password}`,
    pepper,
    Utilities.Charset.UTF_8
  ));
}

function verifyPassword_(password, salt, iterations, expected) {
  if (iterations !== PORTAL.passwordIterations) return false;
  return constantTimeEqual_(hashPassword_(password, salt, iterations), expected);
}

function hashText_(value) {
  const pepper = PropertiesService.getScriptProperties().getProperty('PORTAL_AUTH_PEPPER');
  return bytesToHex_(Utilities.computeHmacSha256Signature(String(value), pepper, Utilities.Charset.UTF_8));
}

function constantTimeEqual_(left, right) {
  const a = String(left);
  const b = String(right);
  let difference = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index++) {
    difference |= (a.charCodeAt(index % (a.length || 1)) || 0) ^ (b.charCodeAt(index % (b.length || 1)) || 0);
  }
  return difference === 0;
}

function randomHex_(byteCount) {
  let value = '';
  while (value.length < byteCount * 2) value += Utilities.getUuid().replace(/-/g, '');
  return value.slice(0, byteCount * 2);
}

function bytesToHex_(bytes) {
  return bytes.map(value => ((value + 256) % 256).toString(16).padStart(2, '0')).join('');
}

function sheetValue_(value) {
  if (value === undefined || value === null) return '';
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  const text = value instanceof Date ? value.toISOString() : String(value);
  return /^[=+\-@]/.test(text) ? `'${text}` : text;
}

function isoDate_(value) {
  if (value instanceof Date) return value.toISOString();
  return String(value || '');
}

function apiError_(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function success_(data) {
  return { status: 200, data };
}
