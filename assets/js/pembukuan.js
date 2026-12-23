    const PB_MAX_PHOTOS = 10;
    const NAMA_BULAN_ID = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];

    const LAP_COL_DEFS = [
      { key: 'no', label: 'NO' },
      { key: 'uraian', label: 'URAIAN KEBUTUHAN' },
      { key: 'jumlah', label: 'JUMLAH' },
      { key: 'satuan', label: 'SATUAN' },
      { key: 'harga', label: 'HARGA' },
      { key: 'nominal', label: 'NOMINAL' },
      { key: 'keterangan', label: 'KETERANGAN' }
    ];

    let lapCols = {
      no: true,
      uraian: true,
      jumlah: true,
      satuan: true,
      harga: true,
      nominal: true,
      keterangan: true
    };

    let pbDataCache = [];
    let danaDataCache = [];
    let pbUsersCache = [];
    let pbSelectedRows = new Set();
    let pbExistingPhotos = [];
    let pbNewPhotos = [];
    let pbSortKey = 'tanggal';
    let pbSortDir = 'desc'; // default: transaksi terakhir di paling atas
    let lapItems = [];
    let lapSigners = [];
    let lapModalInstance = null;

    // Ubah teks ke Huruf Kapital Tiap Kata (contoh: "WAHYONO TRI PRANOTO" -> "Wahyono Tri Pranoto")
    function toTitleCase_(str) {
      return String(str || '')
        .trim()
        .toLowerCase()
        .replace(/(^|[\s.,\-/(])([a-z])/g, (m, sep, ch) => sep + ch.toUpperCase());
    }

    // Ubah tema warna form input sesuai pilihan In (Hijau) / Out (Merah)
    function pbUpdateJenisTheme_() {
      const jenisEl = document.getElementById('pbJenis');
      const jumlahEl = document.getElementById('pbJumlah');
      const panelEl = document.getElementById('panelInputPembukuan');
      const badgeEl = document.getElementById('pbJenisBadge');
      const btnEl = document.getElementById('pbBtnSubmit');
      const isEdit = !!document.getElementById('pbEditRow').value;
      const isOut = String(jenisEl.value || '').toLowerCase() === 'out';

      panelEl.classList.toggle('mode-out', isOut);
      panelEl.classList.toggle('mode-in', !isOut);

      jenisEl.classList.toggle('jenis-out', isOut);
      jenisEl.classList.toggle('jenis-in', !isOut);

      jumlahEl.classList.toggle('jenis-out', isOut);
      jumlahEl.classList.toggle('jenis-in', !isOut);

      btnEl.classList.toggle('btn-mode-out', isOut);
      btnEl.classList.toggle('btn-mode-in', !isOut);

      if (isOut) {
        badgeEl.className = 'badge bg-danger fs-6 px-3 py-2';
        badgeEl.textContent = '− UANG KELUAR (OUT)';
        btnEl.textContent = isEdit ? 'Simpan Perubahan (Out)' : 'Simpan Transaksi (Out)';
      } else {
        badgeEl.className = 'badge bg-success fs-6 px-3 py-2';
        badgeEl.textContent = '+ UANG MASUK (IN)';
        btnEl.textContent = isEdit ? 'Simpan Perubahan (In)' : 'Simpan Transaksi (In)';
      }
    }

    // Format angka ribuan dengan titik (contoh: 2.750.000)
    function formatInputRibuan_(el, allowNegative = false) {
      let raw = String(el.value || '');
      const isNeg = allowNegative && raw.trim().startsWith('-');
      const digits = raw.replace(/\D/g, '');
      if (!digits) {
        el.value = isNeg ? '-' : '';
        return;
      }
      const formatted = Number(digits).toLocaleString('id-ID');
      el.value = isNeg ? '-' + formatted : formatted;
    }

    function parseInputRibuan_(val) {
      const s = String(val || '').trim();
      if (!s) return 0;
      const isNeg = s.startsWith('-');
      const num = Number(s.replace(/\D/g, '')) || 0;
      return isNeg ? -num : num;
    }

    function formatAngkaRibuan_(val) {
      const n = Number(val || 0);
      if (isNaN(n)) return '0';
      return Math.round(n).toLocaleString('id-ID');
    }

    function formatRpRapat_(val) {
      const n = Math.round(Number(val || 0));
      return (n < 0 ? '-Rp' : 'Rp') + Math.abs(n).toLocaleString('id-ID');
    }

    function pbFormatTglShort_(str) {
      const ms = pbParseTanggalMs_(str);
      if (!ms) return String(str || '').trim();
      const d = new Date(ms);
      const p = n => String(n).padStart(2, '0');
      return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
    }

    function pbSetDefaultTanggal_() {
      const now = new Date(), p = n => String(n).padStart(2, '0');
      document.getElementById('pbTanggal').value = `${now.getFullYear()}-${p(now.getMonth()+1)}-${p(now.getDate())}T${p(now.getHours())}:${p(now.getMinutes())}`;
    }

    function pbToDatetimeLocal_(str) {
      const s = String(str || '').trim(); if (!s) return '';
      const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
      if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}T${iso[4]}:${iso[5]}`;
      const d = new Date(s), p = n => String(n).padStart(2, '0');
      return isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
    }

    function pbParseTanggalMs_(str) {
      const s = String(str || '').trim();
      if (!s) return 0;
      const m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
      if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] || 0)).getTime();
      const d = new Date(s);
      return isNaN(d.getTime()) ? 0 : d.getTime();
    }

    function pbParseFotoUrls_(str) {
      return String(str || '').split(/[\n,]+/).map(u => u.trim()).filter(u => /^https?:\/\//i.test(u));
    }

    function pbDriveThumbUrl_(url) {
      const s = String(url || '');
      const m = s.match(/\/d\/([a-zA-Z0-9_-]{10,})/) || s.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
      return m ? `https://drive.google.com/thumbnail?id=${m[1]}&sz=w300` : s;
    }

    function pbUpdatePhotoQuota_() {
      document.getElementById('pbPhotoQuotaBadge').textContent = `${pbExistingPhotos.length + pbNewPhotos.length} / ${PB_MAX_PHOTOS} foto`;
    }

    function pbOnNewPhotosSelected(e) {
      const files = Array.from(e.target.files || []);
      const sisa = PB_MAX_PHOTOS - (pbExistingPhotos.length + pbNewPhotos.length);
      if (sisa <= 0) { alert(`Kuota maksimal ${PB_MAX_PHOTOS} foto penuh.`); e.target.value = ''; return; }
      files.slice(0, sisa).forEach(file => pbNewPhotos.push({ file, url: URL.createObjectURL(file), nama: file.name }));
      e.target.value = '';
      pbRenderNewPhotos_();
    }

    function pbRenderNewPhotos_() {
      pbUpdatePhotoQuota_();
      const wrap = document.getElementById('pbNewPhotosWrap'), grid = document.getElementById('pbNewPhotosGrid');
      if (!pbNewPhotos.length) { wrap.style.display = 'none'; grid.innerHTML = ''; return; }
      wrap.style.display = 'block';
      grid.innerHTML = pbNewPhotos.map((p, i) => `
        <div class="ba-photo-item new-item">
          <img src="${p.url}" alt="${esc(p.nama)}">
          <div class="small text-truncate mt-1">${esc(p.nama)}</div>
          <button type="button" class="btn btn-sm btn-outline-danger py-0 mt-1" onclick="URL.revokeObjectURL(pbNewPhotos[${i}].url);pbNewPhotos.splice(${i},1);pbRenderNewPhotos_();">Hapus</button>
        </div>`).join('');
    }

    function pbRenderExistingPhotos_() {
      pbUpdatePhotoQuota_();
      const wrap = document.getElementById('pbExistingPhotosWrap'), grid = document.getElementById('pbExistingPhotosGrid');
      if (!pbExistingPhotos.length) { wrap.style.display = 'none'; grid.innerHTML = ''; return; }
      wrap.style.display = 'block';
      grid.innerHTML = pbExistingPhotos.map((url, i) => `
        <div class="ba-photo-item">
          <a href="${esc(url)}" target="_blank" rel="noopener">
            <img src="${esc(pbDriveThumbUrl_(url))}" alt="Foto ${i + 1}">
          </a>
          <div class="small text-truncate mt-1">Foto ${i + 1}</div>
          <button type="button" class="btn btn-sm btn-outline-danger py-0 mt-1" onclick="pbExistingPhotos.splice(${i},1);pbRenderExistingPhotos_();">Hapus</button>
        </div>`).join('');
    }

    // Ambil saldo pos anggaran dari sheet dana
    function pbGetSaldoPos_(namaPos) {
      const target = String(namaPos || '').trim().toLowerCase();
      if (!target) return null;
      const found = danaDataCache.find(d => String(d.nama || '').trim().toLowerCase() === target);
      if (found) return { nama: found.nama, saldo: Number(found.saldo || 0) };
      return null;
    }

    function pbTampilSaldoPos_() {
      const infoEl = document.getElementById('pbSaldoPosInfo');
      if (!danaDataCache.length) {
        infoEl.textContent = '⚠️ Tambah Pos Anggaran dulu di bawah sebelum input transaksi.';
        infoEl.className = 'small mt-1 fw-semibold text-danger';
        return;
      }
      const nama = (document.getElementById('pbPosAnggaran').value || '').trim();
      if (!nama) {
        infoEl.textContent = '';
        infoEl.className = 'small mt-1 fw-semibold text-muted';
        return;
      }
      const res = pbGetSaldoPos_(nama);
      if (!res) {
        infoEl.textContent = 'Pos anggaran tidak ditemukan di sheet "dana".';
        infoEl.className = 'small mt-1 fw-semibold text-danger';
        return;
      }
      const cls = res.saldo < 0 ? 'text-danger' : 'text-success';
      infoEl.textContent = `Saldo ${res.nama}: ${formatRupiah_(res.saldo)}`;
      infoEl.className = `small mt-1 fw-semibold ${cls}`;
    }

    function sinkronOpsiPosAnggaran_() {
      const selPosInput = document.getElementById('pbPosAnggaran');
      const btnSubmit = document.getElementById('pbBtnSubmit');
      const prevInput = selPosInput.value;

      const listDana = danaDataCache
        .map(r => ({ nama: String(r.nama || '').trim(), saldo: Number(r.saldo || 0) }))
        .filter(r => r.nama)
        .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));

      if (!listDana.length) {
        selPosInput.innerHTML = '<option value="">-- Belum ada Pos Anggaran --</option>';
        selPosInput.disabled = true;
        btnSubmit.disabled = true;
      } else {
        selPosInput.disabled = false;
        btnSubmit.disabled = false;
        selPosInput.innerHTML =
          '<option value="">-- Pilih Pos Anggaran --</option>' +
          listDana.map(d => `<option value="${esc(d.nama)}">${esc(d.nama)} — ${formatRupiah_(d.saldo)}</option>`).join('');
        if (listDana.some(d => d.nama === prevInput)) selPosInput.value = prevInput;
      }

      pbTampilSaldoPos_();

      const fromPb = pbDataCache.map(r => String(r.posAnggaran || '').trim()).filter(Boolean);
      const posFilterSet = [...new Set([...listDana.map(d => d.nama), ...fromPb])].sort((a, b) => a.localeCompare(b, 'id'));
      const selFilter = document.getElementById('pbFilterPos');
      const prevFilter = selFilter.value;
      selFilter.innerHTML = '<option value="">Semua Pos Anggaran</option>' + posFilterSet.map(p => `<option value="${esc(p)}">${esc(p)}</option>`).join('');
      if (posFilterSet.includes(prevFilter)) selFilter.value = prevFilter;
    }

    // Sorting Data Pembukuan
    function pbSetSort(key) {
      if (pbSortKey === key) {
        pbSortDir = pbSortDir === 'asc' ? 'desc' : 'asc';
      } else {
        pbSortKey = key;
        pbSortDir = (key === 'tanggal' || key === 'no' || key === 'jumlah') ? 'desc' : 'asc';
      }
      pbUpdateSortIcons_();
      pbRenderTable();
    }

    function pbUpdateSortIcons_() {
      document.querySelectorAll('th.sortable').forEach(th => {
        const k = th.getAttribute('data-sort');
        const icon = document.getElementById('sortIcon-' + k);
        if (k === pbSortKey) {
          th.classList.add('active');
          if (icon) icon.textContent = pbSortDir === 'asc' ? '↑' : '↓';
        } else {
          th.classList.remove('active');
          if (icon) icon.textContent = '↕';
        }
      });
    }

    function pbGetFilteredSortedList_() {
      const q = (document.getElementById('pbFilterCari').value || '').toLowerCase();
      const fJenis = document.getElementById('pbFilterJenis').value, fPos = document.getElementById('pbFilterPos').value;
      const list = pbDataCache
        .filter(r => (!fJenis || String(r.jenis).toLowerCase() === fJenis.toLowerCase()) && (!fPos || r.posAnggaran === fPos) && (!q || [r.no,r.tanggal,r.jenis,r.keterangan,r.posAnggaran].join(' ').toLowerCase().includes(q)))
        .slice();

      const factor = pbSortDir === 'asc' ? 1 : -1;
      list.sort((a, b) => {
        let cmp = 0;
        if (pbSortKey === 'no') {
          cmp = (Number(a.no || 0) - Number(b.no || 0));
        } else if (pbSortKey === 'tanggal') {
          cmp = pbParseTanggalMs_(a.tanggal) - pbParseTanggalMs_(b.tanggal);
          if (cmp === 0) cmp = (Number(a.no || 0) - Number(b.no || 0));
        } else if (pbSortKey === 'jumlah') {
          cmp = (Number(a.jumlah || 0) - Number(b.jumlah || 0));
        } else {
          cmp = String(a[pbSortKey] || '').localeCompare(String(b[pbSortKey] || ''), 'id', { sensitivity: 'base' });
        }
        return cmp * factor;
      });
      return list;
    }

    function pbUpdateSelectedUI_() {
      const count = pbSelectedRows.size;
      document.getElementById('pbSelectedCount').textContent = count;
      document.getElementById('pbBtnClearSelect').classList.toggle('d-none', count === 0);

      const visible = pbGetFilteredSortedList_();
      const checkAll = document.getElementById('pbCheckAll');
      if (checkAll) {
        if (!visible.length) {
          checkAll.checked = false;
          checkAll.indeterminate = false;
        } else {
          const checkedCount = visible.filter(r => pbSelectedRows.has(String(r.rowNumber))).length;
          checkAll.checked = checkedCount === visible.length;
          checkAll.indeterminate = checkedCount > 0 && checkedCount < visible.length;
        }
      }
    }

    function pbToggleSelect(rowNumber, checked) {
      const key = String(rowNumber);
      if (checked) pbSelectedRows.add(key);
      else pbSelectedRows.delete(key);
      pbUpdateSelectedUI_();
    }

    function pbToggleSelectAll(checked) {
      const visible = pbGetFilteredSortedList_();
      visible.forEach(r => {
        const key = String(r.rowNumber);
        if (checked) pbSelectedRows.add(key);
        else pbSelectedRows.delete(key);
      });
      pbRenderTable();
    }

    function pbClearSelected() {
      pbSelectedRows.clear();
      pbRenderTable();
    }

    async function muatDataPembukuan(force = false) {
      const apply = (data) => {
        pbDataCache = Array.isArray(data) ? data : [];
        const validKeys = new Set(pbDataCache.map(r => String(r.rowNumber)));
        pbSelectedRows.forEach(k => { if (!validKeys.has(k)) pbSelectedRows.delete(k); });
        sinkronOpsiPosAnggaran_();
        pbRenderTable();
      };
      try {
        const data = await fetchWithCache_('pembukuan', { action: 'get_pembukuan' }, { force, onUpdate: apply });
        apply(data);
      } catch (e) {
        document.getElementById('pbTableBody').innerHTML = '<tr><td colspan="9" class="text-center text-danger py-4">Gagal memuat data pembukuan.</td></tr>';
      }
    }

    function pbRenderTable() {
      const list = pbGetFilteredSortedList_();

      let totalIn = 0, totalOut = 0;
      list.forEach(r => { const j = String(r.jenis||'').toLowerCase(); if (j === 'in') totalIn += Number(r.jumlah||0); else if (j === 'out') totalOut += Number(r.jumlah||0); });
      document.getElementById('pbTotalIn').textContent = formatRupiah_(totalIn);
      document.getElementById('pbTotalOut').textContent = formatRupiah_(totalOut);
      document.getElementById('pbSaldo').textContent = formatRupiah_(totalIn - totalOut);
      document.getElementById('pbTotalCount').textContent = list.length;
      danaRenderTable(); // Sinkronkan rekap IN/OUT per Pos Anggaran

      const tbody = document.getElementById('pbTableBody');
      if (!list.length) {
        tbody.innerHTML = '<tr><td colspan="9" class="text-center text-muted py-4">Belum ada data pembukuan.</td></tr>';
        pbUpdateSelectedUI_();
        return;
      }
      tbody.innerHTML = list.map(r => {
        const idx = pbDataCache.indexOf(r), isIn = String(r.jenis).toLowerCase() === 'in';
        const checked = pbSelectedRows.has(String(r.rowNumber)) ? 'checked' : '';
        const urls = pbParseFotoUrls_(r.fotoUrl);
        const fotoHtml = urls.length
          ? urls.map((u, i) => `<a href="${esc(u)}" target="_blank" rel="noopener" class="badge bg-light text-primary border text-decoration-none me-1" title="Buka Foto ${i + 1}">📷${urls.length > 1 ? i + 1 : ''}</a>`).join('')
          : '<span class="text-muted small">-</span>';
        return `<tr>
          <td class="text-center"><input type="checkbox" class="form-check-input" ${checked} onchange="pbToggleSelect('${esc(r.rowNumber)}', this.checked)"></td>
          <td>${esc(r.no)}</td>
          <td class="text-nowrap">${esc(r.tanggal)}</td>
          <td><span class="badge ${isIn?'bg-success-subtle text-success':'bg-danger-subtle text-danger'}">${esc(r.jenis)}</span></td>
          <td>${esc(r.keterangan)}</td>
          <td class="text-end fw-semibold ${isIn?'text-success':'text-danger'} text-nowrap">${formatRupiah_(r.jumlah)}</td>
          <td>${esc(r.posAnggaran)}</td>
          <td class="text-center text-nowrap">${fotoHtml}</td>
          <td class="text-center text-nowrap"><div class="d-inline-flex gap-1"><button type="button" class="btn-icon btn-icon-edit" onclick="pbMulaiEdit(${idx})">✏️</button><button type="button" class="btn-icon btn-icon-del" onclick="pbHapus(${idx})">🗑</button></div></td>
        </tr>`;
      }).join('');
      pbUpdateSelectedUI_();
    }

    function pbMulaiEdit(idx) {
      const r = pbDataCache[idx]; if (!r) return;
      document.getElementById('pbEditRow').value = r.rowNumber;
      document.getElementById('pbEditNoLabel').textContent = r.no;
      document.getElementById('pbEditBanner').classList.replace('d-none', 'd-flex');
      document.getElementById('pbTanggal').value = pbToDatetimeLocal_(r.tanggal);
      document.getElementById('pbJenis').value = String(r.jenis).toLowerCase() === 'out' ? 'Out' : 'In';
      document.getElementById('pbJumlah').value = formatAngkaRibuan_(r.jumlah);
      document.getElementById('pbPosAnggaran').value = r.posAnggaran;
      pbTampilSaldoPos_();
      document.getElementById('pbKeterangan').value = r.keterangan;
      pbExistingPhotos = pbParseFotoUrls_(r.fotoUrl);
      pbRenderExistingPhotos_();
      pbNewPhotos.forEach(p => URL.revokeObjectURL(p.url));
      pbNewPhotos = [];
      pbRenderNewPhotos_();
      pbUpdateJenisTheme_();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function pbBatalEdit() {
      document.getElementById('pbEditRow').value = '';
      document.getElementById('pbEditBanner').classList.replace('d-flex', 'd-none');
      document.getElementById('formPembukuan').reset();
      document.getElementById('pbStatusMsg').textContent = '';
      pbExistingPhotos = [];
      pbRenderExistingPhotos_();
      pbNewPhotos.forEach(p => URL.revokeObjectURL(p.url));
      pbNewPhotos = [];
      pbRenderNewPhotos_();
      pbTampilSaldoPos_();
      pbSetDefaultTanggal_();
      pbUpdateJenisTheme_();
    }

    async function pbSimpan(e) {
      e.preventDefault();
      const posDipilih = (document.getElementById('pbPosAnggaran').value || '').trim();
      if (!danaDataCache.length || !danaDataCache.some(d => String(d.nama || '').trim() === posDipilih)) {
        const st = document.getElementById('pbStatusMsg');
        st.className = 'small fw-semibold text-danger';
        st.textContent = '⚠️ Pilih Pos Anggaran yang sudah terdaftar di sheet "dana" terlebih dahulu.';
        return;
      }

      const editRow = document.getElementById('pbEditRow').value, isEdit = !!editRow;
      setLoading(true);
      try {
        const fotos = [];
        for (const np of pbNewPhotos) {
          fotos.push({ name: np.nama, base64: await kompresGambarKeBase64_(np.file, 1024, 0.75) });
        }
        const payload = {
          action: isEdit ? 'edit_pembukuan' : 'simpan_pembukuan',
          rowNumber: editRow,
          tanggal: document.getElementById('pbTanggal').value,
          jenis: document.getElementById('pbJenis').value,
          keterangan: document.getElementById('pbKeterangan').value.trim(),
          jumlah: parseInputRibuan_(document.getElementById('pbJumlah').value),
          posAnggaran: posDipilih,
          fotos,
          existingFotos: pbExistingPhotos
        };
        const res = await callApi(payload);
        const st = document.getElementById('pbStatusMsg');
        st.className = res.status === 'success' ? 'small fw-semibold text-success' : 'small fw-semibold text-danger';
        st.textContent = res.message || '';
        if (res.status === 'success') {
          pbBatalEdit();
          await Promise.all([muatDataPembukuan(true), muatDataDana(true)]);
        }
      } finally { setLoading(false); }
    }

    async function pbHapus(idx) {
      const r = pbDataCache[idx]; if (!r) return;
      if (!await tampilConfirmHapus('Hapus Transaksi?', `Transaksi No. <strong>${esc(r.no)}</strong> (${esc(r.keterangan)} - ${formatRupiah_(r.jumlah)}) beserta fotonya akan dihapus.`)) return;
      setLoading(true);
      try {
        const res = await callApi({ action: 'hapus_pembukuan', rowNumber: r.rowNumber });
        if (res.status === 'success') {
          pbSelectedRows.delete(String(r.rowNumber));
          await Promise.all([muatDataPembukuan(true), muatDataDana(true)]);
        } else alert(res.message || 'Gagal menghapus.');
      } finally { setLoading(false); }
    }

    // === MASTER USER UNTUK TTD LAPORAN (SHEET: user via action masteruser) ===
    async function muatMasterUsers_() {
      try {
        const res = await callApi({ action: 'masteruser' });
        if (res && Array.isArray(res.data)) {
          pbUsersCache = res.data.slice().sort((a, b) => String(a.nama || '').localeCompare(String(b.nama || ''), 'id'));
        }
      } catch (e) {
        pbUsersCache = [];
      }
    }

    // === LAPORAN KEUANGAN ===
    function lapRenderColToggles_() {
      const wrap = document.getElementById('lapColToggles');
      wrap.innerHTML = LAP_COL_DEFS.map(col => `
        <label class="lap-col-pill">
          <input type="checkbox" class="form-check-input m-0" ${lapCols[col.key] ? 'checked' : ''} onchange="lapToggleCol_('${col.key}', this.checked)">
          <span>${col.label}</span>
        </label>
      `).join('');
    }

    function lapToggleCol_(key, checked) {
      const activeCount = Object.values(lapCols).filter(Boolean).length;
      if (!checked && activeCount <= 1) {
        alert('Minimal 1 kolom harus ditampilkan.');
        lapRenderColToggles_();
        return;
      }
      lapCols[key] = checked;
      lapRenderItems_();
    }

    async function lapBukaModal() {
      if (!pbSelectedRows.size) {
        alert('Centang minimal 1 transaksi di tabel pembukuan terlebih dahulu.');
        return;
      }

      if (!pbUsersCache.length) {
        setLoading(true);
        try { await muatMasterUsers_(); } finally { setLoading(false); }
      }

      const selected = pbDataCache
        .filter(r => pbSelectedRows.has(String(r.rowNumber)))
        .slice()
        .sort((a, b) => pbParseTanggalMs_(a.tanggal) - pbParseTanggalMs_(b.tanggal));

      lapItems = selected.map(r => ({
        uraian: String(r.keterangan || '').trim(),
        qty: 1,
        satuan: 'lot',
        harga: Number(r.jumlah || 0),
        keterangan: pbFormatTglShort_(r.tanggal)
      }));

      const refDate = selected.length && pbParseTanggalMs_(selected[0].tanggal)
        ? new Date(pbParseTanggalMs_(selected[0].tanggal))
        : new Date();
      const now = new Date();
      document.getElementById('lapJudul2').value = `${NAMA_BULAN_ID[refDate.getMonth()]} ${refDate.getFullYear()}`;
      document.getElementById('lapKotaTanggal').value = `Madiun, ${now.getDate()} ${NAMA_BULAN_ID[now.getMonth()]} ${now.getFullYear()}`;

      if (!lapSigners.length) {
        const u0 = pbUsersCache[0] || { nama: '', jabatan: '' };
        const u1 = pbUsersCache[1] || { nama: '', jabatan: '' };
        lapSigners = [
          {
            userIdx: pbUsersCache.length > 0 ? '0' : '',
            showMengetahui: false,
            prefix: 'Mengetahui',
            jabatan: u0.jabatan || '',
            nama: toTitleCase_(u0.nama || '')
          },
          {
            userIdx: pbUsersCache.length > 1 ? '1' : '',
            showMengetahui: true,
            prefix: 'Mengetahui',
            jabatan: u1.jabatan || '',
            nama: toTitleCase_(u1.nama || '')
          }
        ];
      }

      lapRenderColToggles_();
      lapRenderItems_();
      lapRenderTtd_();

      if (!lapModalInstance) {
        lapModalInstance = new bootstrap.Modal(document.getElementById('modalLaporanKeuangan'));
      }
      lapModalInstance.show();
    }

    function lapBuildTotalRowHtml_(total, includeHapusCol) {
      if (!lapCols.nominal) return '';
      const activeKeys = LAP_COL_DEFS.map(c => c.key).filter(k => lapCols[k]);
      const nomIdx = activeKeys.indexOf('nominal');
      const hasKet = lapCols.keterangan;
      let html = '<tr class="fw-bold table-light">';
      if (nomIdx === 0) {
        html += `<td class="text-end text-nowrap" id="lapTotalNominal">TOTAL: ${formatRpRapat_(total)}</td>`;
      } else if (lapCols.no && nomIdx >= 2) {
        html += `<td></td><td colspan="${nomIdx - 1}">TOTAL</td>`;
        html += `<td class="text-end text-nowrap" id="lapTotalNominal">${formatRpRapat_(total)}</td>`;
      } else {
        html += `<td colspan="${nomIdx}">TOTAL</td>`;
        html += `<td class="text-end text-nowrap" id="lapTotalNominal">${formatRpRapat_(total)}</td>`;
      }
      if (hasKet) html += '<td></td>';
      if (includeHapusCol) html += '<td></td>';
      html += '</tr>';
      return html;
    }

    function lapRenderItems_() {
      const thead = document.getElementById('lapTableHead');
      const tbody = document.getElementById('lapTableBody');
      const tfoot = document.getElementById('lapTableFoot');
      document.getElementById('lapItemCountBadge').textContent = `${lapItems.length} item`;

      const widthMap = {
        no: '45px', uraian: '', jumlah: '75px', satuan: '85px',
        harga: '125px', nominal: '130px', keterangan: '115px'
      };
      const headCols = LAP_COL_DEFS
        .filter(c => lapCols[c.key])
        .map(c => `<th${widthMap[c.key] ? ` style="width:${widthMap[c.key]};"` : ''}>${c.label}</th>`)
        .join('');
      thead.innerHTML = `<tr>${headCols}<th style="width:45px;">HAPUS</th></tr>`;

      const totalVisible = LAP_COL_DEFS.filter(c => lapCols[c.key]).length + 1;
      if (!lapItems.length) {
        tbody.innerHTML = `<tr><td colspan="${totalVisible}" class="text-center text-muted py-3">Tidak ada item terpilih.</td></tr>`;
        tfoot.innerHTML = '';
        return;
      }

      let total = 0;
      tbody.innerHTML = lapItems.map((it, i) => {
        const nominal = Number(it.qty || 0) * Number(it.harga || 0);
        total += nominal;
        const cells = [];
        if (lapCols.no) cells.push(`<td class="text-center">${i + 1}</td>`);
        if (lapCols.uraian) cells.push(`<td><input type="text" class="form-control form-control-sm" value="${esc(it.uraian)}" oninput="lapItems[${i}].uraian=this.value"></td>`);
        if (lapCols.jumlah) cells.push(`<td><input type="number" min="0" step="any" class="form-control form-control-sm text-center" value="${it.qty}" oninput="lapItems[${i}].qty=Number(this.value||0); lapUpdateNominal_(${i})"></td>`);
        if (lapCols.satuan) cells.push(`<td><input type="text" class="form-control form-control-sm text-center" value="${esc(it.satuan)}" oninput="lapItems[${i}].satuan=this.value"></td>`);
        if (lapCols.harga) cells.push(`<td><input type="text" inputmode="numeric" class="form-control form-control-sm text-end" value="${formatAngkaRibuan_(it.harga)}" oninput="formatInputRibuan_(this,false); lapItems[${i}].harga=parseInputRibuan_(this.value); lapUpdateNominal_(${i})"></td>`);
        if (lapCols.nominal) cells.push(`<td class="text-end fw-semibold text-nowrap" id="lapNom-${i}">${formatRpRapat_(nominal)}</td>`);
        if (lapCols.keterangan) cells.push(`<td><input type="text" class="form-control form-control-sm text-center" value="${esc(it.keterangan)}" oninput="lapItems[${i}].keterangan=this.value"></td>`);
        cells.push(`<td class="text-center"><button type="button" class="btn btn-sm btn-outline-danger py-0 px-2" onclick="lapItems.splice(${i},1); lapRenderItems_();">✕</button></td>`);
        return `<tr>${cells.join('')}</tr>`;
      }).join('');

      tfoot.innerHTML = lapBuildTotalRowHtml_(total, true);
    }

    function lapUpdateNominal_(i) {
      const it = lapItems[i];
      if (!it) return;
      const el = document.getElementById('lapNom-' + i);
      if (el) el.textContent = formatRpRapat_(Number(it.qty || 0) * Number(it.harga || 0));
      let total = 0;
      lapItems.forEach(x => { total += Number(x.qty || 0) * Number(x.harga || 0); });
      const totEl = document.getElementById('lapTotalNominal');
      if (totEl) {
        const activeKeys = LAP_COL_DEFS.map(c => c.key).filter(k => lapCols[k]);
        totEl.textContent = activeKeys.indexOf('nominal') === 0
          ? `TOTAL: ${formatRpRapat_(total)}`
          : formatRpRapat_(total);
      }
    }

    function lapRenderTtd_() {
      const wrap = document.getElementById('lapTtdContainer');
      const userOptions = '<option value="">-- Pilih User (Sheet: user) --</option>' +
        pbUsersCache.map((u, idx) => `<option value="${idx}">${esc(toTitleCase_(u.nama))}${u.jabatan ? ' — ' + esc(toTitleCase_(u.jabatan)) : ''}</option>`).join('');

      wrap.innerHTML = lapSigners.map((s, i) => `
        <div class="row g-2 align-items-end border rounded p-2 bg-white">
          <div class="col-md-3">
            <label class="form-label small mb-1">Ambil dari User #${i + 1}</label>
            <select class="form-select form-select-sm" onchange="lapPilihUserTtd_(${i}, this.value)">
              ${userOptions}
            </select>
          </div>
          <div class="col-md-2">
            <div class="form-check mb-1">
              <input type="checkbox" class="form-check-input" id="ttdMgt-${i}" ${s.showMengetahui ? 'checked' : ''} onchange="lapSigners[${i}].showMengetahui=this.checked; document.getElementById('ttdPref-${i}').disabled=!this.checked;">
              <label class="form-check-label small" for="ttdMgt-${i}">Atas jabatan</label>
            </div>
            <input type="text" class="form-control form-control-sm" id="ttdPref-${i}" value="${esc(s.prefix !== undefined ? s.prefix : 'Mengetahui')}" ${s.showMengetahui ? '' : 'disabled'} placeholder="Mengetahui" oninput="lapSigners[${i}].prefix=this.value">
          </div>
          <div class="col-md-3">
            <label class="form-label small mb-1">Jabatan</label>
            <input type="text" class="form-control form-control-sm" value="${esc(toTitleCase_(s.jabatan))}" placeholder="Contoh: TL K3LK ULTG Madiun" oninput="lapSigners[${i}].jabatan=this.value" onblur="this.value=toTitleCase_(this.value); lapSigners[${i}].jabatan=this.value;">
          </div>
          <div class="col-md-3">
            <label class="form-label small mb-1">Nama (Kapital Tiap Kata)</label>
            <input type="text" class="form-control form-control-sm" value="${esc(s.nama)}" placeholder="Nama penandatangan" oninput="lapSigners[${i}].nama=this.value" onblur="this.value=toTitleCase_(this.value); lapSigners[${i}].nama=this.value;">
          </div>
          <div class="col-md-1 text-end">
            <button type="button" class="btn btn-sm btn-outline-danger w-100" title="Hapus penandatangan" onclick="lapHapusTtd(${i})">🗑</button>
          </div>
        </div>
      `).join('');

      wrap.querySelectorAll('select').forEach((sel, i) => {
        if (lapSigners[i] && lapSigners[i].userIdx !== undefined && lapSigners[i].userIdx !== '') {
          sel.value = String(lapSigners[i].userIdx);
        }
      });
    }

    function lapPilihUserTtd_(idx, userIdx) {
      if (userIdx === '') return;
      const u = pbUsersCache[Number(userIdx)];
      if (!u) return;
      lapSigners[idx].userIdx = userIdx;
      lapSigners[idx].nama = toTitleCase_(u.nama || '');
      lapSigners[idx].jabatan = toTitleCase_(u.jabatan || '');
      lapRenderTtd_();
    }

    function lapTambahTtd() {
      lapSigners.push({ userIdx: '', showMengetahui: false, prefix: 'Mengetahui', jabatan: '', nama: '' });
      lapRenderTtd_();
    }

    function lapHapusTtd(idx) {
      lapSigners.splice(idx, 1);
      lapRenderTtd_();
    }

    function lapFormatSignerJabatanHtml_(s) {
      const prefix = s.showMengetahui ? String(s.prefix || 'Mengetahui').trim() : '';
      const jab = toTitleCase_(s.jabatan || '');
      if (prefix && jab) return `<div>${esc(prefix)}</div><div>${esc(jab)}</div>`;
      if (prefix) return `<div>${esc(prefix)}</div>`;
      return `<div>${esc(jab)}</div>`;
    }

    function lapCetakPdf() {
      if (!lapItems.length) {
        alert('Tidak ada item untuk dicetak.');
        return;
      }

      const judul1 = document.getElementById('lapJudul1').value.trim();
      const judul2 = document.getElementById('lapJudul2').value.trim();
      const kotaTgl = document.getElementById('lapKotaTanggal').value.trim();

      const printWidthMap = {
        no: '42px', uraian: '', jumlah: '72px', satuan: '78px',
        harga: '105px', nominal: '115px', keterangan: '110px'
      };
      const theadCols = LAP_COL_DEFS
        .filter(c => lapCols[c.key])
        .map(c => `<th${printWidthMap[c.key] ? ` style="width:${printWidthMap[c.key]};"` : ''}>${c.label}</th>`)
        .join('');

      let total = 0;
      const rowsHtml = lapItems.map((it, i) => {
        const nom = Number(it.qty || 0) * Number(it.harga || 0);
        total += nom;
        const cells = [];
        if (lapCols.no) cells.push(`<td class="c">${i + 1}</td>`);
        if (lapCols.uraian) cells.push(`<td>${esc(it.uraian)}</td>`);
        if (lapCols.jumlah) cells.push(`<td class="c">${esc(it.qty)}</td>`);
        if (lapCols.satuan) cells.push(`<td class="c">${esc(it.satuan)}</td>`);
        if (lapCols.harga) cells.push(`<td class="c">${formatAngkaRibuan_(it.harga)}</td>`);
        if (lapCols.nominal) cells.push(`<td class="c">${formatRpRapat_(nom)}</td>`);
        if (lapCols.keterangan) cells.push(`<td class="c">${esc(it.keterangan)}</td>`);
        return `<tr>${cells.join('')}</tr>`;
      }).join('');

      let totalRowPrint = '';
      if (lapCols.nominal) {
        const activeKeys = LAP_COL_DEFS.map(c => c.key).filter(k => lapCols[k]);
        const nomIdx = activeKeys.indexOf('nominal');
        totalRowPrint = '<tr class="total-row">';
        if (nomIdx === 0) {
          totalRowPrint += `<td class="c">TOTAL: ${formatRpRapat_(total)}</td>`;
        } else if (lapCols.no && nomIdx >= 2) {
          totalRowPrint += `<td></td><td colspan="${nomIdx - 1}">TOTAL</td><td class="c">${formatRpRapat_(total)}</td>`;
        } else {
          totalRowPrint += `<td colspan="${nomIdx}">TOTAL</td><td class="c">${formatRpRapat_(total)}</td>`;
        }
        if (lapCols.keterangan) totalRowPrint += '<td></td>';
        totalRowPrint += '</tr>';
      }

      let ttdHtml = '';
      if (lapSigners.length === 2) {
        ttdHtml = `<table class="ttd-table">
          <tr>
            <td class="ttd-col">${lapFormatSignerJabatanHtml_(lapSigners[0])}</td>
            <td class="ttd-date">${esc(kotaTgl)}</td>
            <td class="ttd-col">${lapFormatSignerJabatanHtml_(lapSigners[1])}</td>
          </tr>
          <tr>
            <td class="ttd-space"></td>
            <td></td>
            <td class="ttd-space"></td>
          </tr>
          <tr>
            <td class="ttd-col">${esc(toTitleCase_(lapSigners[0].nama))}</td>
            <td></td>
            <td class="ttd-col">${esc(toTitleCase_(lapSigners[1].nama))}</td>
          </tr>
        </table>`;
      } else if (lapSigners.length > 0) {
        const cols = Math.min(lapSigners.length, 4);
        const gridItems = lapSigners.map(s => `
          <div class="ttd-grid-item">
            <div class="ttd-jab">${lapFormatSignerJabatanHtml_(s)}</div>
            <div class="ttd-space-div"></div>
            <div class="ttd-nama">${esc(toTitleCase_(s.nama))}</div>
          </div>
        `).join('');
        ttdHtml = `
          <div class="ttd-date-top">${esc(kotaTgl)}</div>
          <div class="ttd-grid" style="grid-template-columns: repeat(${cols}, 1fr);">${gridItems}</div>
        `;
      } else if (kotaTgl) {
        ttdHtml = `<div class="ttd-date-top">${esc(kotaTgl)}</div>`;
      }

      const htmlDoc = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <title>${esc(judul1)} - ${esc(judul2)}</title>
  <style>
    @page { size: A4 landscape; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: Arial, "Segoe UI", sans-serif;
      color: #000;
      margin: 0;
      padding: 16px;
      font-size: 12px;
    }
    .judul {
      text-align: center;
      font-weight: 700;
      font-size: 15px;
      line-height: 1.35;
      margin-bottom: 14px;
    }
    table.lap {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 22px;
    }
    table.lap th, table.lap td {
      border: 1px solid #000;
      padding: 6px 8px;
      font-size: 11.5px;
    }
    table.lap th {
      text-align: center;
      font-weight: 700;
    }
    table.lap td.c { text-align: center; white-space: nowrap; }
    table.lap tr.total-row td { font-weight: 700; }
    table.ttd-table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 8px;
    }
    table.ttd-table td {
      text-align: center;
      vertical-align: top;
      font-size: 12px;
      border: none;
    }
    table.ttd-table td.ttd-col { width: 35%; line-height: 1.35; }
    table.ttd-table td.ttd-date { width: 30%; }
    table.ttd-table td.ttd-space { height: 58px; }
    .ttd-date-top {
      text-align: right;
      margin-bottom: 14px;
      font-size: 12px;
    }
    .ttd-grid {
      display: grid;
      gap: 24px 16px;
      text-align: center;
      font-size: 12px;
    }
    .ttd-jab { line-height: 1.35; }
    .ttd-space-div { height: 58px; }
    .no-print {
      text-align: right;
      margin-bottom: 12px;
    }
    @media print {
      body { padding: 0; }
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  <div class="no-print">
    <button onclick="window.print()" style="padding:6px 14px; font-size:13px; cursor:pointer;">Cetak / Simpan PDF</button>
  </div>
  <div class="judul">
    <div>${esc(judul1)}</div>
    <div>${esc(judul2)}</div>
  </div>
  <table class="lap">
    <thead>
      <tr>${theadCols}</tr>
    </thead>
    <tbody>
      ${rowsHtml}
      ${totalRowPrint}
    </tbody>
  </table>
  ${ttdHtml}
  <script>
    window.addEventListener('load', function() {
      setTimeout(function() { window.print(); }, 250);
    });
  <\/script>
</body>
</html>`;

      const win = window.open('', '_blank');
      if (!win) {
        alert('Popup diblokir browser. Izinkan popup untuk mencetak laporan.');
        return;
      }
      win.document.open();
      win.document.write(htmlDoc);
      win.document.close();
    }

    // === CRUD POS ANGGARAN (SHEET: dana) ===
    async function muatDataDana(force = false) {
      const apply = (data) => {
        danaDataCache = Array.isArray(data) ? data : [];
        sinkronOpsiPosAnggaran_();
        danaRenderTable();
      };
      try {
        const data = await fetchWithCache_('dana', { action: 'get_dana' }, { force, onUpdate: apply });
        apply(data);
      } catch (e) {
        document.getElementById('danaTableBody').innerHTML = '<tr><td colspan="6" class="text-center text-danger py-4">Gagal memuat data pos anggaran.</td></tr>';
      }
    }

    function danaRenderTable() {
      const tbody = document.getElementById('danaTableBody');
      const totalInEl = document.getElementById('danaTotalIn');
      const totalOutEl = document.getElementById('danaTotalOut');
      const totalSaldoEl = document.getElementById('danaTotalSaldo');

      // Rekap seluruh transaksi berdasarkan nama Pos Anggaran.
      // Menggunakan pbDataCache (semua transaksi), bukan daftar yang sedang difilter.
      const rekapPos = new Map();
      pbDataCache.forEach(trx => {
        const namaPos = String(trx.posAnggaran || '').trim().toLowerCase();
        if (!namaPos) return;

        if (!rekapPos.has(namaPos)) rekapPos.set(namaPos, { masuk: 0, keluar: 0 });
        const rekap = rekapPos.get(namaPos);
        const jumlah = Number(trx.jumlah || 0);
        const jenis = String(trx.jenis || '').trim().toLowerCase();

        if (jenis === 'in') rekap.masuk += jumlah;
        else if (jenis === 'out') rekap.keluar += jumlah;
      });

      if (!danaDataCache.length) {
        totalInEl.textContent = formatRupiah_(0);
        totalOutEl.textContent = formatRupiah_(0);
        totalSaldoEl.textContent = formatRupiah_(0);
        tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-4">Belum ada pos anggaran di sheet "dana".</td></tr>';
        return;
      }

      let totalIn = 0, totalOut = 0, totalSaldo = 0;
      tbody.innerHTML = danaDataCache.map((r, idx) => {
        const namaKey = String(r.nama || '').trim().toLowerCase();
        const rekap = rekapPos.get(namaKey) || { masuk: 0, keluar: 0 };
        const saldo = Number(r.saldo || 0);

        totalIn += rekap.masuk;
        totalOut += rekap.keluar;
        totalSaldo += saldo;

        const saldoClass = saldo < 0 ? 'text-danger' : 'text-primary';
        return `<tr>
          <td>${esc(r.no)}</td>
          <td class="fw-medium">${esc(r.nama)}</td>
          <td class="text-end fw-semibold text-success text-nowrap">${formatRupiah_(rekap.masuk)}</td>
          <td class="text-end fw-semibold text-danger text-nowrap">${formatRupiah_(rekap.keluar)}</td>
          <td class="text-end fw-semibold ${saldoClass} text-nowrap">${formatRupiah_(saldo)}</td>
          <td class="text-center text-nowrap">
            <div class="d-inline-flex gap-1">
              <button type="button" class="btn-icon btn-icon-edit" onclick="danaMulaiEdit(${idx})">✏️</button>
              <button type="button" class="btn-icon btn-icon-del" onclick="danaHapus(${idx})">🗑</button>
            </div>
          </td>
        </tr>`;
      }).join('');

      totalInEl.textContent = formatRupiah_(totalIn);
      totalOutEl.textContent = formatRupiah_(totalOut);
      totalSaldoEl.textContent = formatRupiah_(totalSaldo);
    }

    function danaMulaiEdit(idx) {
      const r = danaDataCache[idx]; if (!r) return;
      document.getElementById('danaEditRow').value = r.rowNumber;
      document.getElementById('danaEditNoLabel').textContent = r.no;
      document.getElementById('danaEditBanner').classList.replace('d-none', 'd-flex');
      document.getElementById('danaNama').value = r.nama || '';
      document.getElementById('danaSaldo').value = formatAngkaRibuan_(r.saldo);
      document.getElementById('danaBtnSubmit').textContent = 'Simpan Perubahan';
      document.getElementById('panelPosAnggaran').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function danaBatalEdit() {
      document.getElementById('danaEditRow').value = '';
      document.getElementById('danaEditBanner').classList.replace('d-flex', 'd-none');
      document.getElementById('danaBtnSubmit').textContent = 'Tambah Pos';
      document.getElementById('formDana').reset();
      document.getElementById('danaSaldo').value = '0';
      document.getElementById('danaStatusMsg').textContent = '';
    }

    async function danaSimpan(e) {
      e.preventDefault();
      const editRow = document.getElementById('danaEditRow').value;
      const isEdit = !!editRow;
      const nama = document.getElementById('danaNama').value.trim();
      const saldo = parseInputRibuan_(document.getElementById('danaSaldo').value);
      if (!nama) return;

      setLoading(true);
      try {
        const res = await callApi({
          action: isEdit ? 'edit_dana' : 'simpan_dana',
          rowNumber: editRow,
          nama,
          saldo
        });
        const st = document.getElementById('danaStatusMsg');
        st.className = res.status === 'success' ? 'small fw-semibold text-success' : 'small fw-semibold text-danger';
        st.textContent = res.message || '';
        if (res.status === 'success') {
          danaBatalEdit();
          await muatDataDana(true);
        }
      } finally { setLoading(false); }
    }

    async function danaHapus(idx) {
      const r = danaDataCache[idx]; if (!r) return;
      if (!await tampilConfirmHapus('Hapus Pos Anggaran?', `Pos Anggaran <strong>${esc(r.nama)}</strong> (Saldo: ${formatRupiah_(r.saldo)}) akan dihapus dari sheet "dana".`)) return;
      setLoading(true);
      try {
        const res = await callApi({ action: 'hapus_dana', rowNumber: r.rowNumber });
        if (res.status === 'success') await muatDataDana(true);
        else alert(res.message || 'Gagal menghapus pos anggaran.');
      } finally { setLoading(false); }
    }

    document.addEventListener('DOMContentLoaded', () => {
      initPage('pembukuan', () => {
        if (!isRootUser_()) { alert('Menu Pembukuan hanya untuk user root.'); window.location.replace('beranda.html'); return; }
        pbSetDefaultTanggal_();
        pbUpdateSortIcons_();
        pbUpdateJenisTheme_();
        muatDataPembukuan();
        muatDataDana();
        muatMasterUsers_();
      });
    });
