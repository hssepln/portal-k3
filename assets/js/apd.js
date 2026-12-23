let daftarMasterBarang = [];
let daftarSeluruhAlat = [];
let sortState = { key: 'no', dir: 'desc' };
let apdPhotos = [];
let apdExistingPhotoUrls = [];
const APD_MAX_PHOTOS = 10;

const CONTOH_AUTO = [
  'Nama Barang: Full Body Harness | Merk: Petzl | Tipe: Newton | Serial Number: SN-K3-001 | Made In: Prancis | Berat: 1.1 kg | Tahun Perolehan: 2025 | Tahun Produksi: 2024 | Exp: 31/12/2028 | Kondisi: Baik | Keterangan: Lemari APD',
  'Nama Barang: Tester Tegangan | Merk: Fluke | Tipe: 17B+ | Serial Number: SN-K3-002 | Akurasi: ±0.5% | Range Pengukuran: 0 - 1000 V | Exp: 30/06/2027 | Kondisi: Baik'
];

const TAB_TITLES = {
  input: 'Input Alat Kerja K3',
  dashboard: 'Dashboard Monitoring K3',
  riwayat: 'Riwayat Pemeriksaan K3',
  daftar: 'Daftar Seluruh Alat K3',
  analisa: 'Analisa Data K3'
};

function bukaTabApd(tab) {
  if (!TAB_TITLES[tab]) tab = 'input';

  document.querySelectorAll('.page-view').forEach(el => el.classList.remove('active'));
  document.getElementById('page-apd-' + tab).classList.add('active');
  document.getElementById('topbarTitle').textContent = TAB_TITLES[tab];

  document.querySelectorAll('#sub-apd .submenu-btn').forEach(b =>
    b.classList.toggle('active', b.dataset.tab === tab)
  );

  if (tab === 'dashboard') renderDashboardMonitoring();
  if (tab === 'riwayat') muatRiwayatPemeriksaan();
  if (tab === 'daftar') renderDaftarAlatTersaring();
  if (tab === 'analisa') renderAnalisaData();

  toggleSidebar(false);
}

window.addEventListener('hashchange', () =>
  bukaTabApd(location.hash.replace('#', ''))
);

function cekAksesAlat_(r, scopeMode) {
  const u = getLevelUser_();

  const aUit = normUnit_(r.unitInduk);
  const aUpt = normUnit_(r.unitPelaksana);
  const aUltg = normUnit_(r.unitLayanan);
  const aGi = normUnit_(r.garduInduk);

  if (u.level === 'PUSAT') {
    return scopeMode === 'ONLY_MINE'
      ? (!aUit && !aUpt && !aUltg && !aGi)
      : true;
  }

  if (u.level === 'UIT') {
    return aUit === u.uit &&
      (scopeMode !== 'ONLY_MINE' || (!aUpt && !aUltg && !aGi));
  }

  if (u.level === 'UPT') {
    return aUpt === u.upt &&
      (scopeMode !== 'ONLY_MINE' || (!aUltg && !aGi));
  }

  if (u.level === 'ULTG') {
    return aUltg === u.ultg &&
      (scopeMode !== 'ONLY_MINE' || !aGi);
  }

  if (u.ultg && aUltg !== u.ultg) return false;

  return u.gis.includes(aGi);
}

function getAlatSesuaiScope_() {
  const scopeMode =
    document.getElementById('filterScopeUnitAlat')?.value || 'ALL_ALLOWED';

  return daftarSeluruhAlat.filter(r => cekAksesAlat_(r, scopeMode));
}

function onUbahScopeUnitAlat() {
  renderDaftarAlatTersaring();
  renderDashboardMonitoring();
  renderAnalisaData();
}

function terapkanHierarkiUnitUser() {
  if (!userAktif) return;

  const pusat = bersihkanJikaKosong_(userAktif.pusat);
  const uit = bersihkanJikaKosong_(userAktif.uit);
  const upt = bersihkanJikaKosong_(userAktif.upt);
  const ultg = bersihkanJikaKosong_(userAktif.ultg || userAktif.unit);
  const giRaw = bersihkanJikaKosong_(userAktif.gi);

  const fPusat = document.getElementById('pusat');
  const fUit = document.getElementById('unitInduk');
  const fUpt = document.getElementById('unitPelaksana');
  const fUltg = document.getElementById('unitLayanan');
  const fGi = document.getElementById('garduInduk');
  const fGiSel = document.getElementById('garduIndukSelect');

  fPusat.value = '';
  fUit.value = '';
  fUpt.value = '';
  fUltg.value = '';
  fGi.value = '-';

  const adalahPusat =
    (!uit && !upt && !ultg) ||
    (String(userAktif.nama || '').toUpperCase().includes('PUSAT') && !uit);

  if (adalahPusat) {
    fPusat.value = pusat || 'PLN Pusat';
  } else if (uit && !upt && !ultg) {
    fPusat.value = pusat || 'PLN Pusat';
    fUit.value = uit;
  } else if (upt && !ultg) {
    fPusat.value = pusat || 'PLN Pusat';
    fUit.value = uit;
    fUpt.value = upt;
  } else {
    fPusat.value = pusat || 'PLN Pusat';
    fUit.value = uit;
    fUpt.value = upt;
    fUltg.value = ultg;
  }

  const daftarGi = giRaw
    ? giRaw.split(',').map(s => s.trim()).filter(Boolean)
    : [];

  if (daftarGi.length > 1) {
    fGiSel.innerHTML =
      '<option value="-">- (Kantor ULTG)</option>' +
      daftarGi.map(g =>
        `<option value="${esc(g)}">${esc(g)}</option>`
      ).join('');

    fGiSel.value = daftarGi[0];
    fGi.value = daftarGi[0];
    fGiSel.style.display = 'block';
    fGi.style.display = 'none';
  } else {
    fGiSel.style.display = 'none';
    fGi.style.display = 'block';
    fGi.value = daftarGi.length === 1 ? daftarGi[0] : '-';
  }
}

function isiContohFormOtomatis(i) {
  document.getElementById('kotakAutoFillForm').value =
    CONTOH_AUTO[i] || CONTOH_AUTO[0];

  terapkanAutoFillDariKotak();
}

function bersihkanKotakAutoFill() {
  document.getElementById('kotakAutoFillForm').value = '';
  document.getElementById('notifAutoFillForm').textContent = '';
}

function terapkanAutoFillDariKotak() {
  const raw = document.getElementById('kotakAutoFillForm').value.trim();
  if (!raw) return;

  const map = {
    'nama barang': 'namaBarang',
    'merk': 'merk',
    'tipe': 'tipe',
    'serial number': 'serialNumber',
    'sn': 'serialNumber',
    'made in': 'madeIn',
    'akurasi': 'akurasi',
    'range pengukuran': 'rangePengukuran',
    'berat': 'berat',
    'dimension': 'dimension',
    'power': 'power',
    'tahun perolehan': 'tahunPerolehan',
    'tahun produksi': 'tahunProduksi',
    'exp': 'exp',
    'kondisi': 'kondisi',
    'keterangan': 'keterangan'
  };

  let terisi = 0;

  raw.split(/\r?\n|\s*[|;]\s*/).forEach(line => {
    const idx = line.indexOf(':');
    if (idx === -1) return;

    const id = map[line.slice(0, idx).trim().toLowerCase()];

    if (id && document.getElementById(id)) {
      document.getElementById(id).value = line.slice(idx + 1).trim();
      terisi++;
    }
  });

  document.getElementById('notifAutoFillForm').textContent =
    terisi ? `${terisi} field terisi otomatis.` : 'Format belum dikenali.';

  cekExpiredOtomatisKondisi();
  cekDuplikasiLangsung();
}

async function muatMasterBarang(selected = '', force = false) {
  const apply = (data) => {
    daftarMasterBarang = data || [];

    const sel = document.getElementById('namaBarang');
    const keepVal = selected || sel.value;

    sel.innerHTML =
      '<option value="">-- Pilih Nama Barang --</option>' +
      daftarMasterBarang.map(r =>
        `<option value="${esc(r.namaBarang)}" ${r.namaBarang === keepVal ? 'selected' : ''}>${esc(r.namaBarang)}</option>`
      ).join('');

    document.getElementById('pilihItemEdit').innerHTML =
      daftarMasterBarang.map(r =>
        `<option value="${r.rowNumber}" data-nama="${esc(r.namaBarang)}" data-kat="${esc(r.kategori)}">${esc(r.kode + ' - ' + r.namaBarang)}</option>`
      ).join('');
  };

  try {
    const data = await fetchWithCache_(
      'master_barang',
      { action: 'get_master_barang' },
      { force, onUpdate: apply }
    );

    apply(data);
  } catch (e) {
    console.error('Gagal memuat master barang:', e);
  }
}

function bukaPanelMaster(mode) {
  document.getElementById('panelMasterBarang').style.display = 'block';

  document.getElementById('formTambahMaster').style.display =
    mode === 'tambah' ? 'block' : 'none';

  document.getElementById('formEditMaster').style.display =
    mode === 'edit' ? 'block' : 'none';

  document.getElementById('judulPanelMaster').textContent =
    mode === 'edit'
      ? 'Edit Nama Barang Standar'
      : 'Tambah Nama Barang Standar';

  if (mode === 'edit') isiFormEditDariPilihan();
}

function tutupPanelMaster() {
  document.getElementById('panelMasterBarang').style.display = 'none';
}

function isiFormEditDariPilihan() {
  const opt = document.getElementById('pilihItemEdit').selectedOptions[0];
  if (!opt) return;

  document.getElementById('inputNamaBarangEdit').value =
    opt.dataset.nama || '';

  document.getElementById('inputKategoriEdit').value =
    opt.dataset.kat || '';
}

async function simpanMasterBaru() {
  const nama =
    document.getElementById('inputNamaBarangBaru').value.trim();

  if (!nama) return;

  const res = await callApi({
    action: 'simpan_master_barang',
    namaBarang: nama,
    kategori: document.getElementById('inputKategoriBaru').value.trim()
  });

  document.getElementById('notifMaster').textContent = res.message;

  if (res.status === 'success') {
    muatMasterBarang(nama, true);
    document.getElementById('inputNamaBarangBaru').value = '';
  }
}

async function simpanMasterEdit() {
  const namaEdit =
    document.getElementById('inputNamaBarangEdit').value.trim();

  const res = await callApi({
    action: 'edit_master_barang',
    rowNumber: document.getElementById('pilihItemEdit').value,
    namaBarang: namaEdit,
    kategori: document.getElementById('inputKategoriEdit').value.trim()
  });

  document.getElementById('notifMaster').textContent = res.message;

  if (res.status === 'success') {
    muatMasterBarang(namaEdit, true);
  }
}

/* =========================================================
   MANAJEMEN FOTO APD
   ========================================================= */

function apdParsePhotoUrls(value) {
  return String(value || '')
    .split(/\r?\n/)
    .map(url => url.trim())
    .filter(Boolean);
}

function apdPhotoDisplayUrl(url) {
  const s = String(url || '');

  const m =
    s.match(/\/file\/d\/([a-zA-Z0-9_-]+)/) ||
    s.match(/\/d\/([a-zA-Z0-9_-]+)/) ||
    s.match(/[?&]id=([a-zA-Z0-9_-]+)/);

  return m
    ? `https://drive.google.com/thumbnail?id=${m[1]}&sz=w1000`
    : s;
}

function apdUpdatePhotoQuota() {
  const badge = document.getElementById('apdPhotoQuotaBadge');

  const jumlah =
    apdExistingPhotoUrls.length + apdPhotos.length;

  if (badge) {
    badge.textContent = `${jumlah} / ${APD_MAX_PHOTOS} foto`;
  }
}

function apdOnPhotosSelected(e) {
  const files = Array.from(e.target.files || []);

  const sisa =
    APD_MAX_PHOTOS -
    apdExistingPhotoUrls.length -
    apdPhotos.length;

  if (sisa <= 0) {
    alert(
      `Maksimal ${APD_MAX_PHOTOS} foto per alat. Hapus foto lama jika ingin menambahkan foto baru.`
    );

    e.target.value = '';
    return;
  }

  if (files.length > sisa) {
    alert(
      `Hanya ${sisa} foto yang dapat ditambahkan karena batas maksimal ${APD_MAX_PHOTOS} foto.`
    );
  }

  files.slice(0, sisa).forEach(file => {
    apdPhotos.push({
      file,
      url: URL.createObjectURL(file),
      nama: file.name
    });
  });

  e.target.value = '';
  apdRenderPhotos();
}

function apdRemoveExistingPhoto(i) {
  if (i < 0 || i >= apdExistingPhotoUrls.length) return;

  apdExistingPhotoUrls.splice(i, 1);

  const hidden = document.getElementById('editFotoUrlLama');

  if (hidden) {
    hidden.value = apdExistingPhotoUrls.join('\n');
  }

  apdRenderPhotos();
}

function apdRemovePhoto(i) {
  if (apdPhotos[i]?.url) {
    URL.revokeObjectURL(apdPhotos[i].url);
  }

  apdPhotos.splice(i, 1);
  apdRenderPhotos();
}

function apdClearPhotos() {
  apdPhotos.forEach(p => {
    if (p.url) URL.revokeObjectURL(p.url);
  });

  apdPhotos = [];
  apdExistingPhotoUrls = [];

  const hidden = document.getElementById('editFotoUrlLama');

  if (hidden) hidden.value = '';

  apdRenderPhotos();
}

function apdRenderPhotos() {
  apdUpdatePhotoQuota();

  const wrap = document.getElementById('apdPhotosWrap');
  const grid = document.getElementById('apdPhotosGrid');

  if (!wrap || !grid) return;

  const oldHtml = apdExistingPhotoUrls.map((url, i) => `
    <div class="ba-photo-item old-item">
      <a href="${esc(url)}" target="_blank" rel="noopener">
        <img
          src="${esc(apdPhotoDisplayUrl(url))}"
          alt="Foto lama ${i + 1}"
          loading="lazy"
        >
      </a>

      <div class="small text-truncate mt-1">
        Foto lama ${i + 1}
      </div>

      <button
        type="button"
        class="btn btn-sm btn-outline-danger py-0 mt-1"
        onclick="apdRemoveExistingPhoto(${i})"
      >
        Hapus
      </button>
    </div>
  `).join('');

  const newHtml = apdPhotos.map((p, i) => `
    <div class="ba-photo-item new-item">
      <img src="${p.url}" alt="${esc(p.nama)}">

      <div class="small text-truncate mt-1">
        Foto baru: ${esc(p.nama)}
      </div>

      <button
        type="button"
        class="btn btn-sm btn-outline-danger py-0 mt-1"
        onclick="apdRemovePhoto(${i})"
      >
        Hapus
      </button>
    </div>
  `).join('');

  grid.innerHTML = oldHtml + newHtml;

  wrap.style.display =
    (oldHtml || newHtml) ? 'block' : 'none';
}

/* =========================================================
   VALIDASI DATA
   ========================================================= */

function cekDuplikasiLangsung() {
  const editRow =
    Number(document.getElementById('editRowNumber').value || 0);

  const nama =
    document.getElementById('namaBarang').value.trim().toLowerCase();

  const sn =
    document.getElementById('serialNumber').value.trim().toLowerCase();

  const notif = document.getElementById('notifDuplikasiLangsung');
  const btn = document.getElementById('btnSubmitForm');

  if (!nama || !sn) {
    notif.style.display = 'none';
    btn.disabled = false;
    return false;
  }

  const dup = daftarSeluruhAlat.find(a =>
    Number(a.rowNumber) !== editRow &&
    String(a.namaBarang).toLowerCase() === nama &&
    String(a.serialNumber).toLowerCase() === sn
  );

  if (dup) {
    notif.textContent =
      `Duplikat! "${dup.namaBarang}" SN "${dup.serialNumber}" sudah ada (No. ${dup.no}).`;

    notif.style.display = 'block';
    btn.disabled = true;

    return true;
  }

  notif.style.display = 'none';
  btn.disabled = false;

  return false;
}

function parseExp(str) {
  const s = String(str || '').trim();

  if (!s) return null;

  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);

  if (m) {
    return new Date(m[1], m[2] - 1, m[3]);
  }

  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);

  if (m) {
    return new Date(m[3], m[2] - 1, m[1]);
  }

  m = s.match(/^(\d{1,2})\/(\d{4})$/);

  if (m) {
    return new Date(m[2], m[1], 0);
  }

  if (/^\d{4}$/.test(s)) {
    return new Date(s, 11, 31);
  }

  return null;
}

function hitungSelisihExp_(str) {
  const dt = parseExp(str);

  if (!dt) return '';

  const now = new Date();

  const hariIni = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );

  const target = new Date(
    dt.getFullYear(),
    dt.getMonth(),
    dt.getDate()
  );

  const sudahLewat = target < hariIni;

  let awal = sudahLewat
    ? new Date(target)
    : new Date(hariIni);

  let akhir = sudahLewat
    ? new Date(hariIni)
    : new Date(target);

  if (awal.getTime() === akhir.getTime()) {
    return '<span class="text-danger fw-semibold" style="font-size:0.72rem;">Hari ini</span>';
  }

  let tahun = akhir.getFullYear() - awal.getFullYear();
  let bulan = akhir.getMonth() - awal.getMonth();
  let hari = akhir.getDate() - awal.getDate();

  if (hari < 0) {
    bulan--;
    hari += new Date(
      akhir.getFullYear(),
      akhir.getMonth(),
      0
    ).getDate();
  }

  if (bulan < 0) {
    tahun--;
    bulan += 12;
  }

  const b = [];

  if (tahun > 0) b.push(`${tahun} tahun`);
  if (bulan > 0) b.push(`${bulan} bulan`);
  if (hari > 0) b.push(`${hari} hari`);

  return sudahLewat
    ? `<span class="text-danger" style="font-size:0.72rem;">Lewat ${b.join(' ')}</span>`
    : `<span class="${tahun < 1 ? 'text-warning' : 'text-success'}" style="font-size:0.72rem;">Sisa ${b.join(' ')}</span>`;
}

function cekExpiredOtomatisKondisi() {
  const dt = parseExp(document.getElementById('exp').value);

  if (dt && dt < new Date()) {
    document.getElementById('kondisi').value = 'Expired';
  }
}

/* =========================================================
   EDIT DAN BATAL EDIT
   ========================================================= */

function mulaiEditAlat(idx) {
  const r = daftarSeluruhAlat[idx];

  if (!r) return;

  apdClearPhotos();

  document.getElementById('editRowNumber').value =
    r.rowNumber || '';

  apdExistingPhotoUrls = apdParsePhotoUrls(r.fotoUrl);

  document.getElementById('editFotoUrlLama').value =
    apdExistingPhotoUrls.join('\n');

  apdRenderPhotos();

  [
    'pusat',
    'unitInduk',
    'unitPelaksana',
    'unitLayanan',
    'namaBarang',
    'merk',
    'tipe',
    'serialNumber',
    'madeIn',
    'akurasi',
    'rangePengukuran',
    'berat',
    'dimension',
    'power',
    'tahunPerolehan',
    'tahunProduksi',
    'exp',
    'userManual',
    'kalibrasi',
    'keterangan'
  ].forEach(k => {
    document.getElementById(k).value = r[k] || '';
  });

  document.getElementById('garduInduk').value =
    r.garduInduk || '-';

  document.getElementById('kondisi').value =
    r.kondisi || 'Baik';

  document.getElementById('labelEditNo').textContent =
    'No. ' + (r.no || '');

  document.getElementById('bannerModeEdit').classList.replace(
    'd-none',
    'd-flex'
  );

  document.getElementById('btnSubmitForm').textContent =
    'Simpan Perubahan';

  bukaTabApd('input');
}

function batalEditMode() {
  document.getElementById('editRowNumber').value = '';
  document.getElementById('editFotoUrlLama').value = '';

  document.getElementById('bannerModeEdit').classList.replace(
    'd-flex',
    'd-none'
  );

  document.getElementById('btnSubmitForm').textContent =
    'Simpan Data Alat';

  document.getElementById('formAlatK3').reset();

  apdClearPhotos();
  terapkanHierarkiUnitUser();
}

async function hapusAlat(idx) {
  const r = daftarSeluruhAlat[idx];

  if (!r) return;

  if (!await tampilConfirmHapus(
    'Hapus Data Alat?',
    `Alat <strong>${esc(r.namaBarang)}</strong> (No. ${esc(r.no)}) akan dihapus permanen.`
  )) return;

  setLoading(true);

  try {
    const res = await callApi({
      action: 'hapus_apd',
      rowNumber: r.rowNumber
    });

    if (res.status === 'success') {
      await muatSemuaDataAPD(true);
    } else {
      alert(res.message || 'Gagal menghapus.');
    }
  } finally {
    setLoading(false);
  }
}

/* =========================================================
   SIMPAN DATA APD
   ========================================================= */

async function simpanAPD(e) {
  e.preventDefault();

  if (cekDuplikasiLangsung()) return;

  setLoading(true);

  try {
    const fotos = [];

    for (const p of apdPhotos) {
      fotos.push({
        base64: await kompresGambarKeBase64_(p.file),
        name: p.nama.replace(/\.[^.]+$/, '.jpg')
      });
    }

    const editRow =
      document.getElementById('editRowNumber').value;

    const isEdit = !!editRow;

    const payload = {
      action: isEdit ? 'edit_apd' : 'simpan_apd',
      rowNumber: editRow,

      // Foto lama yang masih dipertahankan.
      fotoUrl: isEdit
        ? apdExistingPhotoUrls.join('\n')
        : '',

      // Foto baru yang akan diunggah.
      fotos: fotos
    };

    [
      'pusat',
      'unitInduk',
      'unitPelaksana',
      'unitLayanan',
      'garduInduk',
      'namaBarang',
      'merk',
      'tipe',
      'serialNumber',
      'madeIn',
      'akurasi',
      'rangePengukuran',
      'berat',
      'dimension',
      'power',
      'tahunPerolehan',
      'tahunProduksi',
      'exp',
      'userManual',
      'kalibrasi',
      'kondisi',
      'keterangan'
    ].forEach(k => {
      payload[k] = document.getElementById(k).value;
    });

    const res = await callApi(payload);

    const st = document.getElementById('statusSubmit');

    st.className =
      res.status === 'success'
        ? 'small fw-semibold text-success'
        : 'small fw-semibold text-danger';

    st.textContent = res.message;

    if (res.status === 'success') {
      batalEditMode();

      await muatSemuaDataAPD(true);

      if (isEdit) {
        bukaTabApd('daftar');
      }
    }
  } finally {
    setLoading(false);
  }
}

/* =========================================================
   MEMUAT DATA APD
   ========================================================= */

async function muatSemuaDataAPD(force = false) {
  const apply = (data) => {
    daftarSeluruhAlat = data || [];

    const listAkses = getAlatSesuaiScope_();

    const badge = document.getElementById('badgeTotalAlat');

    if (badge) {
      badge.textContent = listAkses.length;
    }

    document.getElementById('riwPilihAlat').innerHTML =
      '<option value="">-- Pilih alat --</option>' +
      listAkses.map(a =>
        `<option value="${daftarSeluruhAlat.indexOf(a)}">${esc(
          [a.namaBarang, a.merk, a.serialNumber]
            .filter(Boolean)
            .join(' | ')
        )}</option>`
      ).join('');

    renderDaftarAlatTersaring();
    renderDashboardMonitoring();
    renderAnalisaData();
  };

  try {
    const data = await fetchWithCache_(
      'apd',
      { action: 'get_apd' },
      { force, onUpdate: apply }
    );

    apply(data);
  } catch (e) {
    console.error('Gagal memuat data APD:', e);
  }
}

/* =========================================================
   SORTIR DAN DAFTAR ALAT
   ========================================================= */

function ubahSortirAlat(key) {
  if (sortState.key === key) {
    sortState.dir =
      sortState.dir === 'asc' ? 'desc' : 'asc';
  } else {
    sortState.key = key;
    sortState.dir = 'asc';
  }

  renderDaftarAlatTersaring();
}

function renderDaftarAlatTersaring() {
  [
    'no',
    'unit',
    'namaBarang',
    'merk',
    'serialNumber',
    'exp',
    'kondisi'
  ].forEach(k => {
    const el = document.getElementById('sort-' + k);

    if (!el) return;

    if (sortState.key === k) {
      el.textContent =
        sortState.dir === 'asc' ? '▲' : '▼';

      el.classList.add('active');
    } else {
      el.textContent = '⇅';
      el.classList.remove('active');
    }
  });

  const q =
    (document.getElementById('cariDaftarAlat').value || '')
      .toLowerCase();

  const mode =
    document.getElementById('sortExpiredAlat').value;

  const now = new Date();

  const oneYr = new Date(
    now.getFullYear() + 1,
    now.getMonth(),
    now.getDate()
  );

  let list = getAlatSesuaiScope_();

  const badge = document.getElementById('badgeTotalAlat');

  if (badge) badge.textContent = list.length;

  list = list.filter(r =>
    (
      r.namaBarang + ' ' +
      r.merk + ' ' +
      r.tipe + ' ' +
      r.serialNumber + ' ' +
      r.garduInduk + ' ' +
      r.unitLayanan
    ).toLowerCase().includes(q)
  );

  if (mode === 'exp_sudah') {
    list = list.filter(r => {
      const d = parseExp(r.exp);
      return d && d < now;
    });
  }

  if (mode === 'exp_segera') {
    list = list.filter(r => {
      const d = parseExp(r.exp);
      return d && d >= now && d <= oneYr;
    });
  }

  const mult = sortState.dir === 'asc' ? 1 : -1;

  list.sort((a, b) => {
    if (sortState.key === 'no') {
      return (
        Number(a.no || 0) - Number(b.no || 0)
      ) * mult;
    }

    if (sortState.key === 'exp') {
      const da = parseExp(a.exp);
      const db = parseExp(b.exp);

      if (!da && !db) return 0;
      if (!da) return 1;
      if (!db) return -1;

      return (da - db) * mult;
    }

    const gv = r =>
      sortState.key === 'unit'
        ? [r.unitLayanan, r.garduInduk]
            .filter(x => x && x !== '-')
            .join(' / ')
        : (
            sortState.key === 'merk'
              ? [r.merk, r.tipe].filter(Boolean).join(' / ')
              : String(r[sortState.key] || '')
          );

    return gv(a).localeCompare(
      gv(b),
      'id',
      { sensitivity: 'base' }
    ) * mult;
  });

  const tbody = document.getElementById('tabelDaftarAlat');

  if (!list.length) {
    tbody.innerHTML =
      '<tr><td colspan="8" class="text-center text-muted py-4">Tidak ada data alat untuk unit ini.</td></tr>';

    return;
  }

  tbody.innerHTML = list.slice(0, 200).map(r => {
    const idx = daftarSeluruhAlat.indexOf(r);

    return `
      <tr>
        <td>${esc(r.no)}</td>

        <td>
          ${esc(
            [r.unitLayanan, r.garduInduk]
              .filter(x => x && x !== '-')
              .join(' / ') || '-'
          )}
        </td>

        <td class="fw-semibold">
          ${esc(r.namaBarang)}
        </td>

        <td>
          ${esc(
            [r.merk, r.tipe].filter(Boolean).join(' / ') || '-'
          )}
        </td>

        <td>${esc(r.serialNumber || '-')}</td>

        <td>
          <div class="fw-medium">${esc(r.exp || '-')}</div>
          ${r.exp ? `<div>${hitungSelisihExp_(r.exp)}</div>` : ''}
        </td>

        <td>
          <span class="badge ${
            String(r.kondisi).toLowerCase().includes('exp')
              ? 'bg-danger-subtle text-danger'
              : 'bg-success-subtle text-success'
          }">
            ${esc(r.kondisi || '-')}
          </span>
        </td>

        <td class="text-center text-nowrap">
          <div class="d-inline-flex gap-1">
            <button
              type="button"
              class="btn-icon btn-icon-view"
              title="Detail"
              onclick="bukaDetailAlat(${idx})"
            >👁</button>

            <button
              type="button"
              class="btn-icon btn-icon-edit"
              title="Edit"
              onclick="mulaiEditAlat(${idx})"
            >✏️</button>

            <button
              type="button"
              class="btn-icon btn-icon-del"
              title="Hapus"
              onclick="hapusAlat(${idx})"
            >🗑</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

/* =========================================================
   DETAIL ALAT
   ========================================================= */

function bukaDetailAlat(idx) {
  const r = daftarSeluruhAlat[idx];

  if (!r) return;

  document.getElementById('judulDetailAlat').textContent =
    r.namaBarang || 'Detail Alat';

  const urls = String(r.fotoUrl || '')
    .split(/\r?\n/)
    .map(s => s.trim())
    .filter(Boolean);

  const imgsHtml = urls.map(u => {
    const m = u.match(/\/d\/([a-zA-Z0-9_-]+)/);

    const imgUrl = m
      ? `https://drive.google.com/thumbnail?id=${m[1]}&sz=w1000`
      : u;

    return `
      <div class="detail-alat-foto-wrap">
        <img
          class="detail-alat-foto"
          src="${esc(imgUrl)}"
          alt="Foto"
        >
      </div>
    `;
  }).join('');

  const fields = [
    ['No', r.no],
    ['Pusat', r.pusat],
    ['Unit Induk', r.unitInduk],
    ['Unit Pelaksana', r.unitPelaksana],
    ['Unit Layanan', r.unitLayanan],
    ['Gardu Induk', r.garduInduk],
    ['Merk', r.merk],
    ['Tipe', r.tipe],
    ['Serial Number', r.serialNumber],
    ['Made In', r.madeIn],
    ['Exp', r.exp],
    ['Kondisi', r.kondisi],
    ['Keterangan', r.keterangan]
  ];

  document.getElementById('isiDetailAlat').innerHTML =
    imgsHtml +
    `<div class="detail-alat-grid">
      ${fields.map(([k, v]) => `
        <div class="detail-alat-item">
          <div class="detail-alat-label">${esc(k)}</div>
          <div class="detail-alat-value">${esc(v || '-')}</div>
        </div>
      `).join('')}
    </div>`;

  document.getElementById('modalDetailAlat').classList.add('aktif');
}

function tutupDetailAlat() {
  document.getElementById('modalDetailAlat').classList.remove('aktif');
}

/* =========================================================
   DASHBOARD MONITORING
   ========================================================= */

function renderDashboardMonitoring() {
  const list = getAlatSesuaiScope_();
  const total = list.length;

  let baik = 0;
  let perh = 0;
  let exp = 0;
  let segera = 0;
  let aman = 0;
  let kosong = 0;

  const now = new Date();

  const oneYr = new Date(
    now.getFullYear() + 1,
    now.getMonth(),
    now.getDate()
  );

  list.forEach(a => {
    const k = String(a.kondisi || '').toLowerCase();

    if (k.includes('baik') && !k.includes('kurang')) {
      baik++;
    } else if (k.includes('kurang') || k.includes('rusak')) {
      perh++;
    }

    const d = parseExp(a.exp);

    if (!d) {
      kosong++;
    } else if (d < now) {
      exp++;
    } else if (d <= oneYr) {
      segera++;
    } else {
      aman++;
    }
  });

  document.getElementById('dashTotal').textContent = total;
  document.getElementById('dashBaik').textContent = baik;
  document.getElementById('dashPerhatian').textContent = perh;
  document.getElementById('dashExpired').textContent = exp;

  const bar = (l, n, c) => `
    <div class="dash-bar-row">
      <div>${l}</div>
      <div class="dash-bar-track">
        <div
          class="dash-bar-fill"
          style="width:${total ? Math.round(n / total * 100) : 0}%;background:${c}"
        ></div>
      </div>
      <div class="fw-semibold">${n}</div>
    </div>
  `;

  document.getElementById('dashChartKondisi').innerHTML =
    bar('Baik', baik, '#16a34a') +
    bar('Perlu Perhatian', perh, '#d97706') +
    bar('Expired', exp, '#dc2626');

  document.getElementById('dashChartExpired').innerHTML =
    bar('Expired', exp, '#dc2626') +
    bar('≤ 1 Tahun', segera, '#d97706') +
    bar('Masih Berlaku', aman, '#16a34a') +
    bar('Tanpa Tanggal', kosong, '#94a3b8');
}

/* =========================================================
   ANALISA DATA
   ========================================================= */

function renderAnalisaData() {
  const map = {};

  getAlatSesuaiScope_().forEach(a => {
    const k = a.namaBarang || 'Tanpa Nama';

    if (!map[k]) {
      map[k] = {
        total: 0,
        baik: 0,
        bermasalah: 0
      };
    }

    map[k].total++;

    const c = String(a.kondisi || '').toLowerCase();

    if (c.includes('baik') && !c.includes('kurang')) {
      map[k].baik++;
    } else {
      map[k].bermasalah++;
    }
  });

  document.getElementById('tabelAnalisaBarang').innerHTML =
    Object.entries(map)
      .sort((a, b) => b[1].total - a[1].total)
      .map(([n, v]) => `
        <tr>
          <td class="fw-semibold">${esc(n)}</td>
          <td>${v.total}</td>
          <td class="text-success fw-semibold">${v.baik}</td>
          <td class="text-danger fw-semibold">${v.bermasalah}</td>
        </tr>
      `).join('');
}

/* =========================================================
   RIWAYAT PEMERIKSAAN
   ========================================================= */

async function simpanRiwayat(e) {
  e.preventDefault();

  const a =
    daftarSeluruhAlat[
      document.getElementById('riwPilihAlat').value
    ];

  if (!a) return;

  setLoading(true);

  try {
    let fotoBase64 = '';
    let fotoName = '';

    const f = document.getElementById('riwFoto').files[0];

    if (f) {
      fotoBase64 = await kompresGambarKeBase64_(f);
      fotoName = f.name;
    }

    const res = await callApi({
      action: 'simpan_riwayat',
      tanggal: document.getElementById('riwTanggal').value,
      namaBarang: a.namaBarang,
      serialNumber: a.serialNumber,
      unitPemilik: a.unitPemilik,
      jenis: document.getElementById('riwJenis').value,
      kondisi: document.getElementById('riwKondisi').value,
      temuan: document.getElementById('riwTemuan').value,
      tindakan: document.getElementById('riwTindakan').value,
      petugas: userAktif.nama,
      fotoBase64,
      fotoName
    });

    document.getElementById('riwNotif').textContent =
      res.message;

    if (res.status === 'success') {
      document.getElementById('formRiwayat').reset();
      muatRiwayatPemeriksaan(true);
    }
  } finally {
    setLoading(false);
  }
}

async function muatRiwayatPemeriksaan(force = false) {
  const apply = (data) => {
    document.getElementById('tabelRiwayat').innerHTML =
      (data && data.length)
        ? data.map(r => `
          <tr>
            <td>${esc(r.tanggal)}</td>
            <td class="fw-semibold">${esc(r.namaBarang)}</td>
            <td>${esc(r.serialNumber)}</td>
            <td>${esc(r.jenis)}</td>
            <td>${esc(r.kondisi)}</td>
            <td>${esc(r.temuan)} ${esc(r.tindakan)}</td>
            <td>${esc(r.petugas)}</td>
            <td>
              ${
                r.fotoUrl
                  ? `<a href="${esc(r.fotoUrl)}" target="_blank">Lihat</a>`
                  : '-'
              }
            </td>
          </tr>
        `).join('')
        : '<tr><td colspan="8" class="text-center text-muted py-4">Belum ada riwayat.</td></tr>';
  };

  try {
    const data = await fetchWithCache_(
      'riwayat',
      { action: 'get_riwayat' },
      { force, onUpdate: apply }
    );

    apply(data);
  } catch (e) {
    console.error('Gagal memuat riwayat pemeriksaan:', e);
  }
}

/* =========================================================
   INISIALISASI HALAMAN
   ========================================================= */

document.addEventListener('DOMContentLoaded', () => {
  initPage('apd', () => {
    terapkanHierarkiUnitUser();
    muatMasterBarang();
    muatSemuaDataAPD();

    bukaTabApd(
      location.hash.replace('#', '') || 'input'
    );
  });
});
