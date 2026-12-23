const SESSION_KEY = 'portal-k3-access-token';

const menuItems = [
  { id: 'dashboard', label: 'Dashboard', icon: '◫' },
  { id: 'apd', label: 'Alat Pelindung Diri (APD)', icon: '⬡' },
  { id: 'ba', label: 'Berita Acara (BA)', icon: '▤' },
  { id: 'pembukuan', label: 'Pembukuan', icon: '▧' },
  { id: 'user', label: 'User', icon: '♙' }
];
const app = document.querySelector('#app');
let activePage = 'dashboard';
let currentUser = null;
let pageMessage = '';

async function api(path, options = {}) {
  const token = sessionStorage.getItem(SESSION_KEY);
  const body = options.body ? JSON.parse(options.body) : {};
  let result;
  let status;
  let serverError;
  if (window.google?.script?.run) {
    const response = await new Promise((resolve, reject) => {
      window.google.script.run
        .withSuccessHandler(resolve)
        .withFailureHandler(error => reject(new Error(error.message || 'Permintaan ke server gagal.')))
        .portalApi({ path, method: options.method || 'GET', body, token });
    });
    result = response.data || {};
    status = response.status;
    serverError = response.error;
  } else {
    throw new Error('Buka Portal K3 melalui URL deployment Google Apps Script.');
  }
  if (status < 200 || status >= 300) {
    if (status === 401) {
      sessionStorage.removeItem(SESSION_KEY);
      currentUser = null;
    }
    throw new Error(serverError || result.error || 'Permintaan gagal. Silakan coba kembali.');
  }
  return result;
}

function renderLogin(error = '') {
  document.title = 'Portal K3 — Masuk';
  app.innerHTML = `
    <section class="login-layout">
      <div class="login-story">
        <div class="brand brand-light"><span class="brand-mark">K3</span><span>PORTAL<span class="brand-dot">.</span></span></div>
        <div class="story-copy">
          <p class="eyebrow">KESELAMATAN & KESEHATAN KERJA</p>
          <h1>Keselamatan dimulai dari <em>kepedulian.</em></h1>
          <p class="story-description">Satu ruang kerja untuk memantau perlindungan, dokumentasi, dan administrasi keselamatan kerja.</p>
        </div>
        <div class="story-bottom"><span class="status-pulse"></span> PORTAL KESELAMATAN KERJA <span>•</span> AKSES TERKENDALI</div>
        <div class="story-orbit orbit-one"></div><div class="story-orbit orbit-two"></div>
      </div>
      <div class="login-panel">
        <div class="login-content">
          <div class="brand brand-dark"><span class="brand-mark">K3</span><span>PORTAL<span class="brand-dot">.</span></span></div>
          <p class="eyebrow">SELAMAT DATANG</p>
          <h2>Masuk ke portal</h2>
          <p class="login-intro">Gunakan akun yang telah dibuat administrator.</p>
          <form id="login-form">
            <label for="username">Nama pengguna</label>
            <div class="input-wrap"><span aria-hidden="true">♙</span><input id="username" name="username" type="text" placeholder="Masukkan nama pengguna" autocomplete="username" required></div>
            <label for="password">Kata sandi</label>
            <div class="input-wrap"><span aria-hidden="true">⌑</span><input id="password" name="password" type="password" placeholder="Masukkan kata sandi" autocomplete="current-password" required><button class="show-password" type="button" aria-label="Tampilkan kata sandi">Lihat</button></div>
            <p id="login-error" class="login-error" role="alert">${escapeHtml(error)}</p>
            <button class="button button-primary login-submit" type="submit">Masuk <span aria-hidden="true">→</span></button>
          </form>
          <p class="login-foot">Belum memiliki akun? Hubungi administrator Portal K3.</p>
        </div>
      </div>
    </section>
  `;
  const form = document.querySelector('#login-form');
  const password = document.querySelector('#password');
  document.querySelector('.show-password').addEventListener('click', event => {
    const show = password.type === 'password';
    password.type = show ? 'text' : 'password';
    event.currentTarget.textContent = show ? 'Sembunyi' : 'Lihat';
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    button.textContent = 'Memeriksa...';
    try {
      const result = await api('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          username: document.querySelector('#username').value.trim(),
          password: password.value
        })
      });
      sessionStorage.setItem(SESSION_KEY, result.token);
      currentUser = result.user;
      activePage = 'dashboard';
      pageMessage = '';
      renderApp();
    } catch (loginError) {
      renderLogin(loginError.message);
    }
  });
}

async function renderApp() {
  if (!currentUser) {
    renderLogin();
    return;
  }
  const active = menuItems.find(item => item.id === activePage) || menuItems[0];
  document.title = `${active.label} — Portal K3`;
  const isRoot = currentUser.role === 'root';
  let pageContent;
  try {
    pageContent = await renderPage(active);
  } catch (error) {
    if (!currentUser) {
      renderLogin('Sesi login berakhir. Silakan masuk kembali.');
      return;
    }
    pageMessage = error.message;
    let diagnosticHtml = '';
    if (activePage === 'user' && currentUser.role === 'root') {
      try {
        const diagnostic = await api('/diagnostics');
        diagnosticHtml = `<div class="diagnostic-list">${Object.entries(diagnostic.sheets || {}).map(([sheet, status]) => `<div><strong>${escapeHtml(sheet)}</strong><span>${escapeHtml(status)}</span></div>`).join('')}<div><strong>Akun</strong><span>${escapeHtml(diagnostic.rootAccount)} · ${diagnostic.userCount ?? 0} pengguna</span></div><div><strong>Unit aktif</strong><span>${diagnostic.units?.length ?? 0}</span></div>${(diagnostic.unitWarnings || []).map(warning => `<div><strong>Catatan Units</strong><span>${escapeHtml(warning)}</span></div>`).join('')}</div>`;
      } catch (diagnosticError) {
        diagnosticHtml = `<p class="diagnostic-error">${escapeHtml(diagnosticError.message)}</p>`;
      }
    }
    pageContent = `<section class="module-placeholder"><h2>Data tidak dapat dimuat</h2><p>${escapeHtml(error.message)}. Periksa diagnostik backend di bawah.</p>${diagnosticHtml}</section>`;
  }
  app.innerHTML = `
    <div class="workspace">
      <aside class="sidebar" id="sidebar">
        <a class="brand brand-light sidebar-brand" href="#" aria-label="Portal K3 dashboard"><span class="brand-mark">K3</span><span>PORTAL<span class="brand-dot">.</span></span></a>
        <div class="sidebar-caption">RUANG KERJA</div>
        <nav class="main-nav" aria-label="Menu utama">
          ${menuItems.map(item => `<button class="nav-item ${item.id === activePage ? 'is-active' : ''}" type="button" data-page="${item.id}"><span class="nav-icon">${item.icon}</span><span>${item.label}</span>${item.id === activePage ? '<span class="active-indicator"></span>' : ''}</button>`).join('')}
        </nav>
        <div class="sidebar-bottom">
          <div class="help-card"><span class="help-icon">✳</span><strong>${currentUser.role === 'input_only' ? 'Akses input' : 'Akses admin'}</strong><p>${currentUser.role === 'input_only' ? 'Anda dapat menambahkan data pada unit Anda.' : 'Anda dapat mengelola data pada unit Anda.'}</p></div>
          <div class="profile">
            <div class="avatar">${escapeHtml(currentUser.username.slice(0, 1).toUpperCase())}</div>
            <div class="profile-text"><strong>${escapeHtml(currentUser.username)}</strong><span>${escapeHtml(currentUser.org_level)} · ${currentUser.role === 'root' ? 'ROOT' : currentUser.role === 'admin' ? 'ADMIN' : 'USER'}</span></div>
            <button class="logout-button" id="logout" type="button" aria-label="Keluar">↗</button>
          </div>
        </div>
      </aside>
      <div class="workspace-main">
        <header class="topbar">
          <button type="button" class="mobile-menu" id="mobile-menu" aria-label="Buka menu">☰</button>
          <div class="breadcrumb">Portal K3 <span>/</span> <strong>${active.label}</strong></div>
          <div class="topbar-right"><span class="access-pill"><i></i> ${isRoot ? 'ROOT' : currentUser.role === 'admin' ? 'ADMIN' : 'INPUT-ONLY'}</span><span class="topbar-date">${escapeHtml(currentUser.org_unit)}</span><span class="top-avatar">${escapeHtml(currentUser.username.slice(0, 1).toUpperCase())}</span></div>
        </header>
        <main class="page-content">${pageMessage ? `<div class="page-message" role="alert">${escapeHtml(pageMessage)}</div>` : ''}${pageContent}</main>
        <footer class="page-footer"><span>PORTAL K3</span><span>${escapeHtml(currentUser.org_level)} · ${escapeHtml(currentUser.org_unit)}</span></footer>
      </div>
      <button class="sidebar-backdrop" id="sidebar-backdrop" aria-label="Tutup menu"></button>
    </div>
  `;
  document.querySelectorAll('[data-page]').forEach(button => button.addEventListener('click', () => {
    activePage = button.dataset.page;
    pageMessage = '';
    renderApp();
  }));
  document.querySelector('#logout').addEventListener('click', logout);
  const toggleMenu = () => {
    document.querySelector('#sidebar').classList.toggle('sidebar-open');
    document.querySelector('#sidebar-backdrop').classList.toggle('backdrop-visible');
  };
  document.querySelector('#mobile-menu').addEventListener('click', toggleMenu);
  document.querySelector('#sidebar-backdrop').addEventListener('click', toggleMenu);
  bindPageActions();
}

async function renderPage(item) {
  if (item.id === 'dashboard') {
    return `
      <div class="welcome-row"><div><p class="eyebrow">RINGKASAN PORTAL</p><h1>Dashboard</h1><p class="page-lead">Pantau informasi keselamatan kerja pada unit ${escapeHtml(currentUser.org_unit)}.</p></div><div class="date-chip"><span>HARI INI</span><strong>${new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'long', year: 'numeric' }).format(new Date())}</strong></div></div>
      <section class="welcome-banner"><div class="banner-text"><span class="banner-tag">KESELAMATAN ADALAH PRIORITAS</span><h2>Kerja aman, pulang nyaman.</h2><p>Pastikan perlengkapan dan prosedur keselamatan selalu siap sebelum memulai pekerjaan.</p></div><div class="banner-art" aria-hidden="true"><div class="art-circle"><span>✓</span></div><i class="art-spark spark-one">✳</i><i class="art-spark spark-two">✳</i></div></section>
      <div class="section-heading"><div><h2>Menu utama</h2><p>Pilih modul untuk mulai bekerja.</p></div><span class="section-count">05 MODUL</span></div>
      <section class="module-grid">${menuItems.slice(1).map((menu, index) => `<button class="module-card" type="button" data-page="${menu.id}"><span class="module-icon module-${menu.id}">${menu.icon}</span><span class="module-number">0${index + 1}</span><strong>${menu.label}</strong><p>${menu.id === 'user' ? 'Kelola akun dan akses pengguna' : menu.subtitle}</p><span class="module-link">Buka modul <b>↗</b></span></button>`).join('')}</section>
    `;
  }
  if (item.id === 'user') return renderUsers();
  return renderRecords(item.id);
}

async function renderUsers() {
  const passwordForm = `<form class="form-card password-card" id="change-password-form"><h2>Ubah kata sandi</h2><p>Gunakan minimal 12 karakter untuk melindungi akun.</p><label for="current-password">Kata sandi saat ini</label><input id="current-password" name="current_password" type="password" autocomplete="current-password" required><label for="new-password">Kata sandi baru</label><input id="new-password" name="new_password" type="password" minlength="12" autocomplete="new-password" required><button class="button button-secondary" type="submit">Perbarui kata sandi</button></form>`;
  if (currentUser.role !== 'root') {
    return `<div class="welcome-row"><div><p class="eyebrow">PENGELOLAAN AKSES</p><h1>User</h1><p class="page-lead">Akun dan hak akses Anda.</p></div><span class="page-icon">♙</span></div><section class="user-layout"><section class="form-card"><h2>${escapeHtml(currentUser.username)}</h2><p>Pengelolaan akun hanya dapat dilakukan oleh ROOT.</p><div class="placeholder-list"><div><span>01</span><strong>Tingkatan</strong><span>${escapeHtml(currentUser.org_level)}</span></div><div><span>02</span><strong>Unit</strong><span>${escapeHtml(currentUser.org_unit)}</span></div><div><span>03</span><strong>Hak akses</strong><span>${currentUser.role === 'admin' ? 'Admin unit' : 'Input-only'}</span></div></div></section>${passwordForm}</section>`;
  }
  const result = await api('/users');
  return `
    <div class="welcome-row"><div><p class="eyebrow">PENGELOLAAN AKSES</p><h1>User</h1><p class="page-lead">Buat akun dan tetapkan unit serta hak akses.</p></div><span class="page-icon">♙</span></div>
    <section class="form-card import-units-card"><div><h2>Impor unit dari MasterGI</h2><p>Pastikan tab <b>MasterGI</b> berisi header NO, UIT, UPT, ULTG, Nama_GI dan semua datanya.</p></div><button class="button button-secondary" id="import-master-gi" type="button">Impor unit</button></section>
    <section class="user-layout">
      <form class="form-card" id="create-user-form">
        <h2>Buat pengguna baru</h2><p>Akun baru hanya dapat dibuat oleh ROOT.</p>
        <label for="new-username">Nama pengguna</label><input id="new-username" name="username" minlength="3" maxlength="40" autocomplete="off" required>
        <label for="new-full-name">Nama lengkap</label><input id="new-full-name" name="nama_lengkap" maxlength="100">
        <label for="new-password">Kata sandi sementara</label><input id="new-password" name="password" type="password" minlength="8" autocomplete="new-password" required>
        <label for="org-unit">Unit</label><select id="org-unit" name="unit_id" required>${result.units.length ? result.units.map(unit => `<option value="${escapeHtml(unit.unit_id)}">${escapeHtml(unit.unit_level)} — ${escapeHtml(unit.nama_unit)}</option>`).join('') : '<option value="">Tambahkan unit aktif di tab Units terlebih dahulu</option>'}</select>
        <label for="user-role">Hak akses</label><select id="user-role" name="role"><option value="input_only">User biasa — hanya input</option><option value="admin">Admin unit — CRUD</option></select>
        <button class="button button-primary" type="submit">Buat akun <span>→</span></button>
      </form>
      <section class="form-card users-card"><div class="users-heading"><div><h2>Daftar pengguna</h2><p>${result.users.length} akun terdaftar</p></div></div>
        <div class="user-table-wrap"><table><thead><tr><th>Username</th><th>Tingkatan / unit</th><th>Akses</th><th>Status</th><th>Aksi</th></tr></thead><tbody>${result.users.map(user => `<tr><td><strong>${escapeHtml(user.username)}</strong>${user.role === 'root' ? '<span class="root-badge">ROOT</span>' : ''}</td><td>${escapeHtml(user.org_level)}<small>${escapeHtml(user.org_unit)}</small></td><td>${user.role === 'root' ? 'Super admin' : user.role === 'admin' ? 'Admin unit' : 'Input-only'}</td><td><span class="${user.status === 'AKTIF' ? 'enabled-status' : 'disabled-status'}">${user.status === 'AKTIF' ? 'Aktif' : 'Nonaktif'}</span></td><td>${user.role === 'root' ? '—' : `<div class="user-actions"><button type="button" data-edit-user="${escapeHtml(user.id)}" data-user="${escapeHtml(JSON.stringify(user))}">Ubah</button><button type="button" data-delete-user="${escapeHtml(user.id)}">Hapus</button></div>`}</td></tr>`).join('')}</tbody></table></div>
        <div class="role-explainer"><strong>Hak akses unit</strong><p><b>Admin unit</b> dapat menambah, mengubah, dan menghapus data pada unitnya. <b>User biasa</b> hanya dapat menambah data. ROOT mengelola semua unit dan pengguna.</p></div>
      </section>
    </section>
    <dialog class="user-edit-dialog" id="user-edit-dialog">
      <form class="form-card" id="edit-user-form">
        <div class="users-heading"><div><h2>Ubah pengguna</h2><p>Username tidak dapat diubah.</p></div><button class="dialog-close" type="button" id="close-edit-user" aria-label="Tutup">×</button></div>
        <input type="hidden" name="user_id">
        <label for="edit-full-name">Nama lengkap</label><input id="edit-full-name" name="nama_lengkap" maxlength="100" required>
        <label for="edit-unit">Unit</label><select id="edit-unit" name="unit_id" required>${result.units.map(unit => `<option value="${escapeHtml(unit.unit_id)}">${escapeHtml(unit.unit_level)} — ${escapeHtml(unit.nama_unit)}</option>`).join('')}</select>
        <label for="edit-role">Hak akses</label><select id="edit-role" name="role"><option value="input_only">User biasa — hanya input</option><option value="admin">Admin unit — CRUD</option></select>
        <label for="edit-status">Status akun</label><select id="edit-status" name="status"><option value="AKTIF">Aktif</option><option value="NONAKTIF">Nonaktif</option></select>
        <label for="edit-password">Password baru <span class="optional-note">(opsional, minimal 8 karakter)</span></label><input id="edit-password" name="password" type="password" minlength="8" autocomplete="new-password">
        <div class="dialog-actions"><button class="button button-secondary" type="button" id="cancel-edit-user">Batal</button><button class="button button-primary" type="submit">Simpan perubahan</button></div>
      </form>
    </dialog>
    ${passwordForm}
  `;
}

async function renderRecords(module) {
  const info = {
    apd: { overline: 'PERLENGKAPAN KESELAMATAN', title: 'Alat Pelindung Diri (APD)', subtitle: 'Catatan inventaris dan pemeriksaan APD.', icon: '⬡' },
    ba: { overline: 'DOKUMENTASI KEGIATAN', title: 'Berita Acara (BA)', subtitle: 'Dokumen dan arsip kegiatan keselamatan kerja.', icon: '▤' },
    pembukuan: { overline: 'ADMINISTRASI', title: 'Pembukuan', subtitle: 'Catatan administrasi dan biaya terkait K3.', icon: '▧' }
  }[module];
  const result = await api(`/records?module=${encodeURIComponent(module)}`);
  const canManage = currentUser.role === 'root' || currentUser.role === 'admin';
  return `
    <div class="welcome-row"><div><p class="eyebrow">${info.overline}</p><h1>${info.title}</h1><p class="page-lead">${info.subtitle}</p></div><span class="page-icon">${info.icon}</span></div>
    <section class="record-layout">
      <form class="form-card record-form" id="create-record-form"><h2>Tambah catatan</h2><p>${canManage ? 'Anda dapat mengelola semua catatan unit ini.' : 'Akun input-only hanya dapat menambahkan catatan.'}</p>
        <label for="record-title">Judul</label><input id="record-title" name="title" maxlength="120" required>
        <label for="record-details">Keterangan</label><textarea id="record-details" name="details" maxlength="4000" rows="4" required></textarea>
        <button class="button button-primary" type="submit">Simpan catatan <span>→</span></button>
      </form>
      <section class="form-card record-list"><div class="users-heading"><div><h2>Catatan unit</h2><p>${result.records.length} catatan</p></div></div>
        ${result.records.length ? result.records.map(record => `<article class="record-item"><div class="record-item-head"><strong>${escapeHtml(record.title)}</strong><span>${escapeHtml(new Date(record.created_at).toLocaleDateString('id-ID'))}</span></div><p>${escapeHtml(record.details)}</p>${canManage ? `<div class="record-actions"><button type="button" data-edit-record="${record.id}">Ubah</button><button type="button" data-delete-record="${record.id}">Hapus</button></div>` : ''}</article>`).join('') : '<div class="empty-state">Belum ada catatan pada unit ini.</div>'}
      </section>
    </section>
  `;
}

function bindPageActions() {
  const passwordForm = document.querySelector('#change-password-form');
  if (passwordForm) passwordForm.addEventListener('submit', async event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(passwordForm));
    try {
      await api('/auth/password', { method: 'POST', body: JSON.stringify(values) });
      pageMessage = 'Kata sandi berhasil diperbarui. Sesi lain telah dikeluarkan.';
    } catch (error) {
      pageMessage = error.message;
    }
    renderApp();
  });
  const userForm = document.querySelector('#create-user-form');
  if (userForm) userForm.addEventListener('submit', async event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(userForm));
    try {
      await api('/users', { method: 'POST', body: JSON.stringify(values) });
      pageMessage = 'Akun pengguna berhasil dibuat.';
      renderApp();
    } catch (error) {
      pageMessage = error.message;
      renderApp();
    }
  });
  const editDialog = document.querySelector('#user-edit-dialog');
  document.querySelectorAll('[data-edit-user]').forEach(button => button.addEventListener('click', () => {
    const userData = JSON.parse(button.dataset.user);
    if (!userData) {
      pageMessage = 'Data akun tidak dapat dimuat. Segarkan halaman dan coba lagi.';
      renderApp();
      return;
    }
    const form = document.querySelector('#edit-user-form');
    form.elements.user_id.value = userData.id;
    form.elements.nama_lengkap.value = userData.nama_lengkap || '';
    form.elements.unit_id.value = userData.unit_id || '';
    form.elements.role.value = userData.role;
    form.elements.status.value = userData.status;
    form.elements.password.value = '';
    editDialog.showModal();
  }));
  document.querySelector('#close-edit-user')?.addEventListener('click', () => editDialog.close());
  document.querySelector('#cancel-edit-user')?.addEventListener('click', () => editDialog.close());
  const editUserForm = document.querySelector('#edit-user-form');
  if (editUserForm) editUserForm.addEventListener('submit', async event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(editUserForm));
    try {
      await api(`/users/${encodeURIComponent(values.user_id)}`, {
        method: 'PATCH',
        body: JSON.stringify(values)
      });
      pageMessage = 'Data pengguna berhasil diperbarui.';
      editDialog.close();
      renderApp();
    } catch (error) {
      pageMessage = error.message;
      renderApp();
    }
  });
  document.querySelector('#import-master-gi')?.addEventListener('click', async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      const result = await api('/units/import-master', { method: 'POST', body: '{}' });
      pageMessage = result.message;
    } catch (error) {
      pageMessage = error.message;
    }
    renderApp();
  });
  document.querySelectorAll('[data-delete-user]').forEach(button => button.addEventListener('click', async () => {
    const row = button.closest('tr');
    const username = row.querySelector('td strong').textContent.trim();
    if (!window.confirm(`Hapus akun "${username}"? Semua sesi login akun ini akan dicabut.`)) return;
    try {
      await api(`/users/${encodeURIComponent(button.dataset.deleteUser)}`, { method: 'DELETE' });
      pageMessage = `Akun ${username} berhasil dihapus.`;
    } catch (error) {
      pageMessage = error.message;
    }
    renderApp();
  }));
  const recordForm = document.querySelector('#create-record-form');
  if (recordForm) recordForm.addEventListener('submit', async event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(recordForm));
    try {
      await api('/records', {
        method: 'POST',
        body: JSON.stringify({ ...values, module: activePage })
      });
      pageMessage = 'Catatan berhasil disimpan.';
      renderApp();
    } catch (error) {
      pageMessage = error.message;
      renderApp();
    }
  });
  document.querySelectorAll('[data-delete-record]').forEach(button => button.addEventListener('click', async () => {
    if (!window.confirm('Hapus catatan ini?')) return;
    try {
      await api(`/records/${encodeURIComponent(button.dataset.deleteRecord)}`, { method: 'DELETE' });
      pageMessage = 'Catatan berhasil dihapus.';
    } catch (error) {
      pageMessage = error.message;
    }
    renderApp();
  }));
  document.querySelectorAll('[data-edit-record]').forEach(button => button.addEventListener('click', async () => {
    const title = window.prompt('Judul baru:');
    if (title === null) return;
    const details = window.prompt('Keterangan baru:');
    if (details === null) return;
    try {
      await api(`/records/${encodeURIComponent(button.dataset.editRecord)}`, {
        method: 'PATCH',
        body: JSON.stringify({ title, details })
      });
      pageMessage = 'Catatan berhasil diperbarui.';
    } catch (error) {
      pageMessage = error.message;
    }
    renderApp();
  }));
}

async function logout() {
  try {
    await api('/auth/logout', { method: 'POST', body: '{}' });
  } catch {
    // The local session is removed even if the network is unavailable.
  }
  sessionStorage.removeItem(SESSION_KEY);
  currentUser = null;
  activePage = 'dashboard';
  pageMessage = '';
  renderLogin();
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

async function start() {
  const token = sessionStorage.getItem(SESSION_KEY);
  if (!token) return renderLogin();
  try {
    const result = await api('/auth/session');
    currentUser = result.user;
    renderApp();
  } catch {
    sessionStorage.removeItem(SESSION_KEY);
    renderLogin();
  }
}

start();
