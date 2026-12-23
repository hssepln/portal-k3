const SESSION_KEY = 'portal-k3-preview-session';

const menuItems = [
  { id: 'dashboard', label: 'Dashboard', icon: '◫', subtitle: 'Ringkasan aktivitas K3' },
  { id: 'apd', label: 'Alat Pelindung Diri (APD)', icon: '⬡', subtitle: 'Inventaris dan pemeriksaan APD' },
  { id: 'ba', label: 'Berita Acara (BA)', icon: '▤', subtitle: 'Dokumen dan arsip kegiatan' },
  { id: 'pembukuan', label: 'Pembukuan', icon: '▧', subtitle: 'Catatan administrasi dan biaya' },
  { id: 'user', label: 'User', icon: '♙', subtitle: 'Pengguna dan akses portal' }
];

const app = document.querySelector('#app');
let activePage = 'dashboard';

function renderLogin() {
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
        <div class="story-bottom"><span class="status-pulse"></span> PORTAL KESELAMATAN KERJA <span>•</span> VERSI PRATINJAU</div>
        <div class="story-orbit orbit-one"></div><div class="story-orbit orbit-two"></div>
      </div>
      <div class="login-panel">
        <div class="login-content">
          <div class="brand brand-dark"><span class="brand-mark">K3</span><span>PORTAL<span class="brand-dot">.</span></span></div>
          <p class="eyebrow">SELAMAT DATANG KEMBALI</p>
          <h2>Masuk ke portal</h2>
          <p class="login-intro">Gunakan akun Anda untuk melanjutkan ke dashboard.</p>
          <form id="login-form">
            <label for="username">Nama pengguna</label>
            <div class="input-wrap"><span aria-hidden="true">♙</span><input id="username" name="username" type="text" placeholder="Masukkan nama pengguna" autocomplete="username" required></div>
            <label for="password">Kata sandi</label>
            <div class="input-wrap"><span aria-hidden="true">⌑</span><input id="password" name="password" type="password" placeholder="Masukkan kata sandi" autocomplete="current-password" required><button class="show-password" type="button" aria-label="Tampilkan kata sandi">Lihat</button></div>
            <p id="login-error" class="login-error" role="alert"></p>
            <button class="button button-primary login-submit" type="submit">Masuk <span aria-hidden="true">→</span></button>
          </form>
          <div class="preview-notice"><span>i</span><p><strong>Mode pratinjau.</strong> Form ini menampilkan prototipe antarmuka dan belum memvalidasi akun ke server.</p></div>
          <p class="login-foot">Portal K3 <span>•</span> Ruang kerja keselamatan</p>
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
  form.addEventListener('submit', event => {
    event.preventDefault();
    const username = document.querySelector('#username').value.trim();
    if (!username || !password.value) {
      document.querySelector('#login-error').textContent = 'Nama pengguna dan kata sandi wajib diisi.';
      return;
    }
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ username }));
    renderApp();
  });
}

function renderApp() {
  const session = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
  if (!session) {
    renderLogin();
    return;
  }
  const active = menuItems.find(item => item.id === activePage) || menuItems[0];
  document.title = `${active.label} — Portal K3`;
  app.innerHTML = `
    <div class="workspace">
      <aside class="sidebar" id="sidebar">
        <a class="brand brand-light sidebar-brand" href="#" aria-label="Portal K3 beranda"><span class="brand-mark">K3</span><span>PORTAL<span class="brand-dot">.</span></span></a>
        <div class="sidebar-caption">RUANG KERJA</div>
        <nav class="main-nav" aria-label="Menu utama">
          ${menuItems.map(item => `<button class="nav-item ${item.id === activePage ? 'is-active' : ''}" type="button" data-page="${item.id}"><span class="nav-icon">${item.icon}</span><span>${item.label}</span>${item.id === activePage ? '<span class="active-indicator"></span>' : ''}</button>`).join('')}
        </nav>
        <div class="sidebar-bottom">
          <div class="help-card"><span class="help-icon">✳</span><strong>Butuh bantuan?</strong><p>Hubungi administrator portal untuk bantuan akses.</p></div>
          <div class="profile">
            <div class="avatar">${escapeHtml(session.username.slice(0, 1).toUpperCase())}</div>
            <div class="profile-text"><strong>${escapeHtml(session.username)}</strong><span>Pengguna portal</span></div>
            <button class="logout-button" id="logout" type="button" aria-label="Keluar">↗</button>
          </div>
        </div>
      </aside>
      <div class="workspace-main">
        <header class="topbar">
          <button type="button" class="mobile-menu" id="mobile-menu" aria-label="Buka menu">☰</button>
          <div class="breadcrumb">Portal K3 <span>/</span> <strong>${active.label}</strong></div>
          <div class="topbar-right"><span class="preview-pill"><i></i> PRATINJAU</span><span class="topbar-date">${new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' }).format(new Date())}</span><span class="top-avatar">${escapeHtml(session.username.slice(0, 1).toUpperCase())}</span></div>
        </header>
        <main class="page-content">${renderPage(active)}</main>
        <footer class="page-footer"><span>PORTAL K3</span><span>Ruang kerja keselamatan</span></footer>
      </div>
      <button class="sidebar-backdrop" id="sidebar-backdrop" aria-label="Tutup menu"></button>
    </div>
  `;
  document.querySelectorAll('[data-page]').forEach(button => button.addEventListener('click', () => {
    activePage = button.dataset.page;
    renderApp();
  }));
  document.querySelector('#logout').addEventListener('click', () => {
    sessionStorage.removeItem(SESSION_KEY);
    activePage = 'dashboard';
    renderLogin();
  });
  const toggleMenu = () => {
    document.querySelector('#sidebar').classList.toggle('sidebar-open');
    document.querySelector('#sidebar-backdrop').classList.toggle('backdrop-visible');
  };
  document.querySelector('#mobile-menu').addEventListener('click', toggleMenu);
  document.querySelector('#sidebar-backdrop').addEventListener('click', toggleMenu);
}

function renderPage(item) {
  if (item.id === 'dashboard') {
    return `
      <div class="welcome-row"><div><p class="eyebrow">RINGKASAN PORTAL</p><h1>Dashboard</h1><p class="page-lead">Pantau informasi keselamatan kerja Anda dalam satu tampilan.</p></div><div class="date-chip"><span>HARI INI</span><strong>${new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'long', year: 'numeric' }).format(new Date())}</strong></div></div>
      <section class="welcome-banner"><div class="banner-text"><span class="banner-tag">KESELAMATAN ADALAH PRIORITAS</span><h2>Kerja aman, pulang nyaman.</h2><p>Pastikan perlengkapan dan prosedur keselamatan selalu siap sebelum memulai pekerjaan.</p></div><div class="banner-art" aria-hidden="true"><div class="art-circle"><span>✓</span></div><i class="art-spark spark-one">✳</i><i class="art-spark spark-two">✳</i></div></section>
      <div class="section-heading"><div><h2>Menu utama</h2><p>Pilih modul untuk mulai bekerja.</p></div><span class="section-count">05 MODUL</span></div>
      <section class="module-grid">${menuItems.slice(1).map((menu, index) => `<button class="module-card" type="button" data-page="${menu.id}"><span class="module-icon module-${menu.id}">${menu.icon}</span><span class="module-number">0${index + 1}</span><strong>${menu.label}</strong><p>${menu.subtitle}</p><span class="module-link">Buka modul <b>↗</b></span></button>`).join('')}</section>
      <div class="preview-banner"><span>i</span><p>Anda sedang melihat <strong>pratinjau antarmuka</strong>. Data modul dan autentikasi belum terhubung ke server.</p></div>
    `;
  }
  const pageContent = {
    apd: { overline: 'PERLENGKAPAN KESELAMATAN', title: 'Alat Pelindung Diri', description: 'Kelola inventaris dan pemeriksaan perlengkapan keselamatan.', icon: '⬡', cards: ['Daftar inventaris APD', 'Pemeriksaan berkala', 'Status kondisi alat'] },
    ba: { overline: 'DOKUMENTASI KEGIATAN', title: 'Berita Acara', description: 'Buat dan telusuri dokumentasi kegiatan keselamatan kerja.', icon: '▤', cards: ['Buat berita acara', 'Arsip dokumen', 'Riwayat kegiatan'] },
    pembukuan: { overline: 'ADMINISTRASI', title: 'Pembukuan', description: 'Pantau catatan administrasi dan pengeluaran terkait K3.', icon: '▧', cards: ['Ringkasan pembukuan', 'Catatan transaksi', 'Laporan administrasi'] },
    user: { overline: 'PENGELOLAAN AKSES', title: 'User', description: 'Kelola daftar pengguna dan informasi akses portal.', icon: '♙', cards: ['Daftar pengguna', 'Peran dan akses', 'Aktivitas akun'] }
  }[item.id];
  return `<div class="welcome-row"><div><p class="eyebrow">${pageContent.overline}</p><h1>${pageContent.title}</h1><p class="page-lead">${pageContent.description}</p></div><span class="page-icon">${pageContent.icon}</span></div><section class="module-placeholder"><span class="placeholder-icon">${pageContent.icon}</span><h2>${pageContent.title}</h2><p>Ruang modul ini siap dikembangkan. Konten dan data operasional belum terhubung.</p><div class="placeholder-list">${pageContent.cards.map((text, index) => `<div><span>0${index + 1}</span><strong>${text}</strong><span>Segera tersedia</span></div>`).join('')}</div><button class="button button-secondary" type="button" data-page="dashboard">← Kembali ke dashboard</button></section>`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

renderApp();
