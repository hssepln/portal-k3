const WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbw7VOGU5Ht7hF7EjOVe_yAgWhPFuI9_T0LZYZPDN3KppnNBzI7MibWdzKNicJS59ZiRGA/exec';
const SESI_LOGIN_STORAGE_KEY = 'k3_madiun_user_session_v1';
const LOGO_DANANTARA_URL = 'https://raw.githubusercontent.com/k4lultgmadiun/BA/main/Danantara_Indonesia_(no_SW).svg.webp';
const LOGO_PLN_URL = 'https://raw.githubusercontent.com/k4lultgmadiun/BA/main/Logo_PLN.svg';

let userAktif = null;
let confirmResolver = null;

function isRootUser_() {
  if (!userAktif) return false;
  const checks = [
    userAktif.role, userAktif.level, userAktif.akses,
    userAktif.username, userAktif.nip, userAktif.nama, userAktif.jabatan
  ].map(v => String(v || '').trim().toLowerCase());
  return checks.includes('root');
}

function getSessionToken_() {
  try {
    if (userAktif && userAktif.token) return userAktif.token;
    const raw = localStorage.getItem(SESI_LOGIN_STORAGE_KEY);
    if (!raw) return '';
    const sesi = JSON.parse(raw);
    return (sesi && sesi.token) ? sesi.token : '';
  } catch (e) {
    return '';
  }
}

function formatRupiah_(n) {
  return 'Rp ' + Number(n || 0).toLocaleString('id-ID');
}

function esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function escAttr(s) {
  return String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function normUnit_(v) {
  const s = String(v || '').trim().toUpperCase();
  return (s === '-' || s === 'NULL') ? '' : s;
}

function bersihkanJikaKosong_(val) {
  const s = String(val || '').trim();
  return (s === '-' || s.toUpperCase() === 'NULL') ? '' : s;
}

function getLevelUser_() {
  const uit = normUnit_(userAktif?.uit);
  const upt = normUnit_(userAktif?.upt);
  const ultg = normUnit_(userAktif?.ultg || userAktif?.unit);
  const giRaw = normUnit_(userAktif?.gi);
  const gis = giRaw ? giRaw.split(',').map(s => normUnit_(s)).filter(Boolean) : [];
  if (gis.length > 0) return { level: 'GI', uit, upt, ultg, gis };
  if (ultg) return { level: 'ULTG', uit, upt, ultg, gis: [] };
  if (upt) return { level: 'UPT', uit, upt, ultg: '', gis: [] };
  if (uit) return { level: 'UIT', uit, upt: '', ultg: '', gis: [] };
  return { level: 'PUSAT', uit: '', upt: '', ultg: '', gis: [] };
}

async function callApi(payload) {
  const token = getSessionToken_();
  const bodyPayload = Object.assign({}, payload, token ? { token } : {});

  const res = await fetch(WEB_APP_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(bodyPayload)
  });

  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch (e) {
    throw new Error('Respons server bukan JSON valid.');
  }

  if (json && json.status === 'unauthorized') {
    clearAllCache_();
    localStorage.removeItem(SESI_LOGIN_STORAGE_KEY);
    alert(json.message || 'Sesi habis atau tidak valid. Silakan login ulang.');
    window.location.replace('index.html');
    return json;
  }

  return json;
}

function kompresGambarKeBase64_(file, maxWidth = 1000, quality = 0.75) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (evt) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = maxWidth / img.width;
        canvas.width = img.width > maxWidth ? maxWidth : img.width;
        canvas.height = img.width > maxWidth ? img.height * scale : img.height;
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('Format gambar tidak valid.'));
      img.src = evt.target.result;
    };
    reader.readAsDataURL(file);
  });
}

function setLoading(show, title = 'Memproses Data...', desc = 'Mohon tunggu, sedang terhubung ke Spreadsheet & Drive.') {
  const el = document.getElementById('loadingScreen');
  if (!el) return;
  document.getElementById('loadingTitle').textContent = title;
  document.getElementById('loadingDesc').textContent = desc;
  el.classList.toggle('active', show);
}

function tampilConfirmHapus(judul, pesanHtml) {
  return new Promise(resolve => {
    confirmResolver = resolve;
    document.getElementById('confirmTitle').textContent = judul || 'Hapus Data?';
    document.getElementById('confirmDesc').innerHTML = pesanHtml || 'Data yang sudah dihapus tidak dapat dikembalikan.';
    document.getElementById('modalConfirmHapus').classList.add('aktif');
  });
}

function tutupConfirmHapus(hasil) {
  document.getElementById('modalConfirmHapus').classList.remove('aktif');
  if (confirmResolver) { confirmResolver(hasil); confirmResolver = null; }
}

function toggleSubmenu(id, btn) {
  document.getElementById(id)?.classList.toggle('open');
  btn?.classList.toggle('open');
}

function toggleSidebar(buka) {
  document.getElementById('sidebar')?.classList.toggle('open', buka);
  document.getElementById('sidebarBackdrop')?.classList.toggle('open', buka);
}

async function logoutUser() {
  const token = getSessionToken_();
  if (token) {
    try {
      await fetch(WEB_APP_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'logout', token })
      });
    } catch (e) {}
  }
  clearAllCache_();
  localStorage.removeItem(SESI_LOGIN_STORAGE_KEY);
  window.location.replace('index.html');
}

function renderSidebar(activePage) {
  const host = document.getElementById('sidebarMount');
  if (!host) return;
  const giClean = bersihkanJikaKosong_(userAktif?.gi);
  const unitText = [userAktif?.upt, userAktif?.ultg, giClean].filter(Boolean).join(' • ') || '-';

  host.innerHTML = `
    <div id="loadingScreen" class="loading-overlay">
      <div class="loading-card">
        <div class="loading-spinner"></div>
        <div id="loadingTitle" class="fw-bold mb-1">Memproses Data...</div>
        <p id="loadingDesc" class="small text-muted mb-0">Mohon tunggu, sedang terhubung ke Spreadsheet &amp; Drive.</p>
      </div>
    </div>

    <div class="sidebar-backdrop" id="sidebarBackdrop" onclick="toggleSidebar(false)"></div>

    <aside class="sidebar" id="sidebar">
      <div class="sidebar-brand">
        <div class="pln-logo-box"><img src="${LOGO_PLN_URL}" alt="Logo PLN"></div>
        <div class="brand-title">PT PLN (Persero)</div>
      </div>

      <nav class="sidebar-nav">
        <div class="nav-section-label">Menu Utama</div>
        <a href="beranda.html" class="menu-item-btn ${activePage === 'beranda' ? 'active' : ''}">
          <span class="menu-label-left">🏠 <span>Dashboard</span></span>
        </a>

        <button type="button" class="menu-group-toggle open" onclick="toggleSubmenu('sub-apd', this)">
          <span class="menu-label-left">🧰 <span>Alat Pelindung Diri (APD)</span></span>
          <span class="menu-arrow">▶</span>
        </button>
        <div class="submenu-list open" id="sub-apd">
          <a href="apd.html#input" class="submenu-btn" data-tab="input">+ Input Alat</a>
          <a href="apd.html#dashboard" class="submenu-btn" data-tab="dashboard">Dashboard</a>
          <a href="apd.html#riwayat" class="submenu-btn" data-tab="riwayat">Riwayat Pemeriksaan</a>
          <a href="apd.html#daftar" class="submenu-btn" data-tab="daftar">
            <span>Daftar Seluruh Alat</span>
            <span id="badgeTotalAlat" class="badge rounded-pill bg-warning text-dark">-</span>
          </a>
          <a href="apd.html#analisa" class="submenu-btn" data-tab="analisa">Analisa Data</a>
        </div>

        <button type="button" class="menu-group-toggle open" onclick="toggleSubmenu('sub-ba', this)">
          <span class="menu-label-left">📄 <span>Berita Acara (BA)</span></span>
          <span class="menu-arrow">▶</span>
        </button>
        <div class="submenu-list open" id="sub-ba">
          <a href="ba.html#input" class="submenu-btn" data-tab="ba-input">+ Input Berita Acara</a>
          <a href="ba.html#riwayat" class="submenu-btn" data-tab="ba-riwayat">
            <span>Arsip Berita Acara</span>
            <span id="badgeTotalBA" class="badge rounded-pill bg-info text-dark">-</span>
          </a>
        </div>

        <a href="dokumen.html" class="menu-item-btn ${activePage === 'dokumen' ? 'active' : ''}">
          <span class="menu-label-left">📚 <span>SOP / IK / Regulasi</span></span>
        </a>
        <a href="ai-assistant.html" class="menu-item-btn ${activePage === 'ai-assistant' ? 'active' : ''}">
          <span class="menu-label-left">🤖 <span>AI Assistant</span></span>
        </a>
        ${isRootUser_() ? `
        <a href="pembukuan.html" class="menu-item-btn ${activePage === 'pembukuan' ? 'active' : ''}">
          <span class="menu-label-left">📒 <span>Pembukuan</span></span>
        </a>
        <a href="manajemen-user.html" class="menu-item-btn ${activePage === 'manajemen-user' ? 'active' : ''}">
          <span class="menu-label-left">👥 <span>User</span></span>
        </a>
        <button type="button" class="menu-item-btn" onclick="downloadBackupSourceCode()">
          <span class="menu-label-left">💾 <span>Backup Source Code</span></span>
        </button>` : ''}
      </nav>

      <div class="sidebar-footer">
        <div class="user-mini-name">${esc(userAktif?.nama || '-')}</div>
        <div class="user-mini-nip">NIP: ${esc(userAktif?.nip || '-')}</div>
        <button type="button" class="btn btn-sm btn-outline-light w-100 mt-2 py-1" style="font-size:0.76rem;" onclick="logoutUser()">Keluar / Logout</button>
      </div>
    </aside>

    <div id="modalConfirmHapus" class="confirm-overlay" onclick="if(event.target===this)tutupConfirmHapus(false)">
      <div class="confirm-card">
        <div class="confirm-icon-wrap">🗑</div>
        <div id="confirmTitle" class="confirm-title">Hapus Data?</div>
        <div id="confirmDesc" class="confirm-desc">Data yang sudah dihapus tidak dapat dikembalikan.</div>
        <div class="confirm-actions">
          <button type="button" class="btn btn-outline-secondary" onclick="tutupConfirmHapus(false)">Batal</button>
          <button type="button" class="btn btn-danger" onclick="tutupConfirmHapus(true)">Ya, Hapus</button>
        </div>
      </div>
    </div>
  `;

  const topbarUnit = document.getElementById('topbarUnit');
  if (topbarUnit) topbarUnit.textContent = unitText;
}

/**
 * BACKUP SOURCE CODE - KHUSUS ROOT
 * Mengambil ZIP gabungan dari backend Apps Script.
 */
async function downloadBackupSourceCode() {
  if (!isRootUser_()) {
    alert('Akses ditolak. Fitur ini hanya untuk user ROOT.');
    return;
  }

  const tombol = Array.from(document.querySelectorAll('#sidebarMount button'))
    .find(el => (el.textContent || '').includes('Backup Source Code'));
  const teksAwal = tombol ? tombol.innerHTML : '';

  try {
    if (tombol) {
      tombol.disabled = true;
      tombol.innerHTML = '<span class="menu-label-left">⏳ <span>Menyiapkan Backup...</span></span>';
    }
    setLoading(true, 'Menyiapkan Backup Source Code...', 'Mengambil source code GitHub dan Google Apps Script.');

    const hasil = await callApi({ action: 'backup_source_code' });
    if (!hasil || hasil.status !== 'success' || !hasil.fileBase64) {
      throw new Error((hasil && (hasil.message || hasil.pesan)) || 'Backup gagal dibuat.');
    }

    const binary = atob(hasil.fileBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

    const blob = new Blob([bytes], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = hasil.fileName || 'BACKUP_SOURCE_CODE.zip';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  } catch (err) {
    alert('Gagal membuat backup: ' + (err.message || err));
  } finally {
    setLoading(false);
    if (tombol) {
      tombol.disabled = false;
      tombol.innerHTML = teksAwal;
    }
  }
}

function initPage(activePage, onReady) {
  const raw = localStorage.getItem(SESI_LOGIN_STORAGE_KEY);
  if (!raw) { window.location.replace('index.html'); return; }
  try {
    userAktif = JSON.parse(raw);
    if (!userAktif || !userAktif.nip || !userAktif.token) {
      localStorage.removeItem(SESI_LOGIN_STORAGE_KEY);
      window.location.replace('index.html');
      return;
    }
    renderSidebar(activePage);
    syncBadgeSidebar_();
    if (typeof onReady === 'function') onReady(userAktif);
  } catch (e) {
    localStorage.removeItem(SESI_LOGIN_STORAGE_KEY);
    window.location.replace('index.html');
  }
}

const CACHE_PREFIX = 'k3_cache_v1_';

function getCache_(key) {
  try {
    const raw = sessionStorage.getItem(CACHE_PREFIX + key);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function setCache_(key, data) {
  try {
    sessionStorage.setItem(CACHE_PREFIX + key, JSON.stringify(data));
  } catch (e) {}
}

function clearAllCache_() {
  Object.keys(sessionStorage).forEach(k => {
    if (k.startsWith(CACHE_PREFIX)) sessionStorage.removeItem(k);
  });
}

/**
 * Ambil data dari cache jika ada (tanpa loading).
 * Jika force = false dan cache sudah ada, tetap cek update di background (silent sync).
 * Jika data di server berbeda dari cache, onUpdate(dataBaru) dipanggil otomatis.
 */
async function fetchWithCache_(cacheKey, payload, { force = false, onUpdate = null } = {}) {
  const cached = !force ? getCache_(cacheKey) : null;

  const ambilDariServer_ = async () => {
    const res = await callApi(payload);
    if (res && res.status === 'unauthorized') return cached || [];
    const dataBaru = Array.isArray(res?.data) ? res.data : [];
    const lamaStr = JSON.stringify(cached);
    const baruStr = JSON.stringify(dataBaru);
    setCache_(cacheKey, dataBaru);
    if (cached !== null && lamaStr !== baruStr && typeof onUpdate === 'function') {
      onUpdate(dataBaru);
    }
    return dataBaru;
  };

  if (cached !== null) {
    // Tampilkan langsung dari cache, lalu cek update diam-diam di background
    if (typeof onUpdate === 'function') {
      ambilDariServer_().catch(() => {});
    }
    return cached;
  }

  // Belum ada cache (kunjungan pertama) atau dipaksa refresh setelah simpan/edit/hapus
  return await ambilDariServer_();
}

function syncBadgeSidebar_() {
  const bAlat = document.getElementById('badgeTotalAlat');
  const bBa = document.getElementById('badgeTotalBA');
  const cAlat = getCache_('apd');
  const cBa = getCache_('ba');
  if (bAlat && Array.isArray(cAlat)) bAlat.textContent = cAlat.length;
  if (bBa && Array.isArray(cBa)) bBa.textContent = cBa.length;
}
