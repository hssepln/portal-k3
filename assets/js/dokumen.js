    let dataDokumen = [];
    let filterKategori = 'SEMUA';
    let modalDokInstance = null;

    document.addEventListener('DOMContentLoaded', () => {
      initPage('dokumen', () => {
        modalDokInstance = new bootstrap.Modal(document.getElementById('modalDokumen'));
        if (isRootUser_()) {
          document.getElementById('areaBtnTambahDok').innerHTML =
            `<button type="button" class="btn btn-sm btn-success" onclick="bukaModalTambah()">+ Tambah Dokumen</button>`;
        }
        muatDokumen(true);
      });
    });

    async function muatDokumen(force = false) {
      if (force) setLoading(true, 'Memuat Dokumen...', 'Mengambil data SOP / IK / Regulasi terbaru.');
      try {
        if (!force) {
          const cached = getCache_('dokumen');
          if (Array.isArray(cached) && cached.length > 0) {
            dataDokumen = cached;
            renderTabelDokumen();
          }
        }

        const res = await callApi({ action: 'get_dokumen' });
        if (res && res.status === 'unauthorized') return;

        if (res && res.status === 'error') {
          document.getElementById('tbodyDokumen').innerHTML =
            `<tr><td colspan="6" class="text-center text-danger py-4">Server error: ${esc(res.message || 'Gagal membaca data dokumen.')}</td></tr>`;
          return;
        }

        const rows = Array.isArray(res?.data) ? res.data : [];
        dataDokumen = rows;
        setCache_('dokumen', rows);
        renderTabelDokumen();
      } catch (err) {
        document.getElementById('tbodyDokumen').innerHTML =
          `<tr><td colspan="6" class="text-center text-danger py-4">Gagal memuat dokumen: ${esc(err.message)}</td></tr>`;
      } finally {
        setLoading(false);
      }
    }

    function setFilterKategori(kat, btn) {
      filterKategori = kat;
      document.querySelectorAll('#filterKatGroup .kat-pill').forEach(el => el.classList.remove('active'));
      if (btn) btn.classList.add('active');
      renderTabelDokumen();
    }

    function resetFilterDokumen() {
      filterKategori = 'SEMUA';
      document.getElementById('inputCariDok').value = '';
      const firstPill = document.querySelector('#filterKatGroup .kat-pill');
      document.querySelectorAll('#filterKatGroup .kat-pill').forEach(el => el.classList.remove('active'));
      if (firstPill) firstPill.classList.add('active');
      renderTabelDokumen();
    }

    function getBadgeKategori_(kat) {
      const k = String(kat || '').trim().toLowerCase();
      if (k === 'sop') return 'badge-sop';
      if (k === 'ik') return 'badge-ik';
      if (k === 'regulasi') return 'badge-regulasi';
      return 'badge-lain';
    }

    function renderTabelDokumen() {
      const q = (document.getElementById('inputCariDok').value || '').trim().toLowerCase();
      const normKat = (v) => String(v || '').trim().toLowerCase();

      document.getElementById('statTotalDok').textContent = dataDokumen.length;
      document.getElementById('statSOP').textContent = dataDokumen.filter(d => normKat(d.kategori) === 'sop').length;
      document.getElementById('statIK').textContent = dataDokumen.filter(d => normKat(d.kategori) === 'ik').length;
      document.getElementById('statRegulasi').textContent = dataDokumen.filter(d => normKat(d.kategori) === 'regulasi').length;

      const filtered = dataDokumen.filter(d => {
        const cocokKat = filterKategori === 'SEMUA' || normKat(d.kategori) === normKat(filterKategori);
        const teks = [d.judul, d.nomorDokumen, d.keterangan, d.versi, d.kategori].join(' ').toLowerCase();
        return cocokKat && (!q || teks.includes(q));
      });

      const tbody = document.getElementById('tbodyDokumen');
      if (filtered.length === 0) {
        if (dataDokumen.length > 0 && (filterKategori !== 'SEMUA' || q)) {
          tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted py-4">Tidak ada dokumen yang cocok dengan filter. <button type="button" class="btn btn-sm btn-link p-0 align-baseline" onclick="resetFilterDokumen()">Reset filter</button></td></tr>`;
        } else {
          tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted py-4">Belum ada dokumen yang tersimpan di server.</td></tr>`;
        }
        return;
      }

      const root = isRootUser_();
      tbody.innerHTML = filtered.map((d, idx) => `
        <tr>
          <td class="ps-3">${esc(d.no || idx + 1)}</td>
          <td>
            <div class="fw-semibold">${esc(d.judul || '-')}</div>
            ${d.keterangan ? `<div class="small text-muted">${esc(d.keterangan)}</div>` : ''}
          </td>
          <td><span class="badge rounded-pill ${getBadgeKategori_(d.kategori)}">${esc(d.kategori || '-')}</span></td>
          <td>${esc(d.nomorDokumen || '-')}</td>
          <td>${esc(d.versi || '-')}</td>
          <td class="text-end text-nowrap pe-3">
            ${d.fileUrl ? `<a href="${esc(d.fileUrl)}" target="_blank" rel="noopener" class="btn btn-sm btn-outline-primary py-1 px-2" title="Buka Dokumen">👁</a>` : `<span class="small text-muted me-1">-</span>`}
            ${root ? `
              <button type="button" class="btn btn-sm btn-outline-secondary py-1 px-2" onclick="bukaModalEdit(${d.rowNumber})" title="Edit Dokumen">✏️</button>
              <button type="button" class="btn btn-sm btn-outline-danger py-1 px-2" onclick="hapusDokumen(${d.rowNumber}, '${escAttr(d.judul)}')" title="Hapus Dokumen">🗑</button>
            ` : ''}
          </td>
        </tr>
      `).join('');
    }

    function bukaModalTambah() {
      document.getElementById('formDokumen').reset();
      document.getElementById('dokRowNumber').value = '';
      document.getElementById('modalDokTitle').textContent = 'Tambah Dokumen';
      modalDokInstance.show();
    }

    function bukaModalEdit(rowNumber) {
      const d = dataDokumen.find(x => Number(x.rowNumber) === Number(rowNumber));
      if (!d) return;
      document.getElementById('formDokumen').reset();
      document.getElementById('dokRowNumber').value = d.rowNumber;
      document.getElementById('dokJudul').value = d.judul || '';
      document.getElementById('dokKategori').value = d.kategori || 'SOP';
      document.getElementById('dokNomor').value = d.nomorDokumen || '';
      document.getElementById('dokVersi').value = d.versi || '';
      document.getElementById('dokKeterangan').value = d.keterangan || '';
      document.getElementById('dokFileUrl').value = d.fileUrl || '';
      document.getElementById('modalDokTitle').textContent = 'Edit Dokumen';
      modalDokInstance.show();
    }

    function bacaFileKeBase64_(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('Gagal membaca file.'));
        reader.readAsDataURL(file);
      });
    }

    async function simpanDokumen(e) {
      e.preventDefault();
      const rowNumber = document.getElementById('dokRowNumber').value;
      const isEdit = Boolean(rowNumber);
      const fileInput = document.getElementById('dokFileInput');
      const file = fileInput.files && fileInput.files[0];

      const payload = {
        action: isEdit ? 'edit_dokumen' : 'simpan_dokumen',
        rowNumber: isEdit ? Number(rowNumber) : undefined,
        judul: document.getElementById('dokJudul').value.trim(),
        kategori: document.getElementById('dokKategori').value,
        nomorDokumen: document.getElementById('dokNomor').value.trim(),
        versi: document.getElementById('dokVersi').value.trim(),
        keterangan: document.getElementById('dokKeterangan').value.trim(),
        fileUrl: document.getElementById('dokFileUrl').value.trim()
      };

      if (!payload.fileUrl && !file) {
        alert('Upload file atau masukkan link dokumen terlebih dahulu.');
        return;
      }

      setLoading(true, 'Menyimpan Dokumen...', file ? 'Mengunggah file ke Google Drive.' : 'Menyimpan ke Spreadsheet.');
      try {
        if (file) {
          payload.fileBase64 = await bacaFileKeBase64_(file);
          payload.fileName = file.name;
        }
        const res = await callApi(payload);
        if (res.status === 'success') {
          modalDokInstance.hide();
          await muatDokumen(true);
          alert(res.message || 'Dokumen tersimpan.');
        } else {
          alert(res.message || 'Gagal menyimpan dokumen.');
        }
      } catch (err) {
        alert('Error: ' + err.message);
      } finally {
        setLoading(false);
      }
    }

    async function hapusDokumen(rowNumber, judul) {
      const yakin = await tampilConfirmHapus('Hapus Dokumen?', `Yakin ingin menghapus <strong>${esc(judul)}</strong>?`);
      if (!yakin) return;
      setLoading(true, 'Menghapus Dokumen...');
      try {
        const res = await callApi({ action: 'hapus_dokumen', rowNumber });
        if (res.status === 'success') {
          await muatDokumen(true);
        } else {
          alert(res.message || 'Gagal menghapus dokumen.');
        }
      } catch (err) {
        alert('Error: ' + err.message);
      } finally {
        setLoading(false);
      }
    }
  
