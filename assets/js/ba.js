    let baRiwayatCache = [], baSortState = { key: 'default', dir: 'asc' };
    let baMasterUserCache = [], baMasterGiCache = [];
    let baSignerCount = 0, baActiveDetail = null, baExistingPhotos = [], baNewPhotos = [];

    function bukaTabBa(tab) {
      if (tab !== 'riwayat') tab = 'input';
      document.querySelectorAll('.page-view').forEach(el => el.classList.remove('active'));
      document.getElementById('page-ba-' + tab).classList.add('active');
      document.getElementById('topbarTitle').textContent = tab === 'riwayat' ? 'Arsip Berita Acara' : 'Input Berita Acara';
      document.querySelectorAll('#sub-ba .submenu-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === 'ba-' + tab));
      if (tab === 'input') setTimeout(baResizeAllCanvases, 60);
      if (tab === 'riwayat') baLoadRiwayat();
      toggleSidebar(false);
    }

    window.addEventListener('hashchange', () => bukaTabBa(location.hash.replace('#', '')));

    function baFormatTanggalIndo(dateStr) {
      const raw = String(dateStr || '').trim(); if (!raw) return '-';
      const m = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
      const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(raw);
      if (isNaN(d.getTime())) return raw;
      const hari = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
      const bulan = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
      return `${hari[d.getDay()]}, ${d.getDate()} ${bulan[d.getMonth()]} ${d.getFullYear()}`;
    }
    function baUpdateTanggalPreview() { const v = document.getElementById('baTanggal').value; document.getElementById('baTanggalPreview').textContent = v ? baFormatTanggalIndo(v) : '-'; }
    function baGetUnit() { const s = document.getElementById('baUnitSelect').value; return s === '__MANUAL__' ? document.getElementById('baUnitManual').value.trim() : s; }
    function baSetUnit(val) {
      const clean = String(val || '').trim() || 'UPT Madiun', sel = document.getElementById('baUnitSelect'), man = document.getElementById('baUnitManual');
      const match = Array.from(sel.options).find(o => o.value !== '__MANUAL__' && o.value.toUpperCase() === clean.toUpperCase());
      if (match) { sel.value = match.value; man.style.display = 'none'; man.value = ''; }
      else { sel.value = '__MANUAL__'; man.style.display = 'block'; man.value = clean; }
    }
    function baOnUnitChange() { document.getElementById('baUnitManual').style.display = document.getElementById('baUnitSelect').value === '__MANUAL__' ? 'block' : 'none'; }
    function baHighlight(text, q) {
      const s = String(text || ''); if (!q) return esc(s);
      const i = s.toLowerCase().indexOf(q.toLowerCase());
      return i === -1 ? esc(s) : `${esc(s.slice(0,i))}<mark>${esc(s.slice(i,i+q.length))}</mark>${esc(s.slice(i+q.length))}`;
    }

    async function baLoadMasterGI(force = false) {
      const st = document.getElementById('baMasterGiStatus');
      const apply = (data) => {
        baMasterGiCache = Array.isArray(data) ? data.filter(g => g.nama) : [];
        st.textContent = baMasterGiCache.length ? `${baMasterGiCache.length} GI tersedia dari MasterGI.` : 'MasterGI kosong. Ketik manual.';
      };
      try {
        const data = await fetchWithCache_('master_gi', { action: 'mastergi' }, { force, onUpdate: apply });
        apply(data);
      } catch (e) { st.textContent = 'MasterGI gagal dimuat. Ketik manual tetap bisa dipakai.'; }
    }
    function baRenderLokasiSuggestions(queryText) {
      const listEl = document.getElementById('baLokasiAcList'), q = String(queryText || '').trim().toLowerCase();
      const matches = !q ? baMasterGiCache : baMasterGiCache.filter(g => [g.nama, g.ultg, g.upt].join(' ').toLowerCase().includes(q));
      listEl.innerHTML = matches.length ? matches.slice(0, 60).map((g, idx) => `<div class="autocomplete-item ${idx===0?'active':''}" data-nama="${escAttr(g.nama)}" onmousedown="baSelectLokasi(this)"><span class="autocomplete-nama">${baHighlight(g.nama, q)}</span><span class="autocomplete-jabatan">${esc([g.ultg, g.upt].filter(Boolean).join(' • ') || '-')}</span></div>`).join('') : `<div class="autocomplete-empty">Tidak ada GI yang cocok.</div>`;
      listEl.classList.add('open');
    }
    function baSelectLokasi(el) { document.getElementById('baLokasi').value = el.getAttribute('data-nama') || ''; document.getElementById('baLokasiAcList').classList.remove('open'); }
    function baOnLokasiKeyDown(e) {
      const listEl = document.getElementById('baLokasiAcList'); if (!listEl.classList.contains('open')) return;
      const items = Array.from(listEl.querySelectorAll('.autocomplete-item')); if (!items.length) return;
      let idx = items.findIndex(el => el.classList.contains('active'));
      if (e.key === 'ArrowDown') { e.preventDefault(); idx = (idx + 1) % items.length; items.forEach((el,i)=>el.classList.toggle('active',i===idx)); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); idx = (idx - 1 + items.length) % items.length; items.forEach((el,i)=>el.classList.toggle('active',i===idx)); }
      else if (e.key === 'Enter') { e.preventDefault(); baSelectLokasi(items[idx>=0?idx:0]); }
      else if (e.key === 'Escape') listEl.classList.remove('open');
    }

    async function baLoadMasterUser(force = false) {
      const st = document.getElementById('baMasterUserStatus');
      const apply = (data) => {
        baMasterUserCache = Array.isArray(data) ? data.map(u => {
          const unit = String(u.ultg || 'UPT Madiun').trim(), jab = String(u.jabatan || '').trim();
          return { nama: String(u.nama || '').trim(), jabatanFull: (jab && unit && !jab.toUpperCase().endsWith(unit.toUpperCase())) ? `${jab} ${unit.toUpperCase()}` : (jab || unit) };
        }).filter(u => u.nama) : [];
        st.textContent = baMasterUserCache.length ? `${baMasterUserCache.length} pegawai tersedia. Ketik nama untuk memilih.` : 'MasterUser kosong.';
      };
      try {
        const data = await fetchWithCache_('master_user', { action: 'masteruser' }, { force, onUpdate: apply });
        apply(data);
      } catch (e) { st.textContent = 'MasterUser gagal dimuat. Ketik manual tetap bisa dipakai.'; }
    }

    function baAddSigner(init = null) {
      baSignerCount++; const id = baSignerCount;
      const nama = init?.nama || '', jab = init?.jabatan || '', sigId = init?.id || '', sigFile = init?.namaFile || '', sigData = init?.data || '';
      const div = document.createElement('div'); div.className = 'ba-signer-card'; div.id = `ba-signer-${id}`;
      div.innerHTML = `<div class="d-flex justify-content-between align-items-center mb-2"><strong class="small text-dark">Penandatangan ${id}</strong><button type="button" class="btn btn-sm btn-outline-danger py-0 px-2" onclick="baRemoveSigner(${id})">Hapus</button></div>
        <div class="row g-2 mb-2">
          <div class="col-md-6"><label class="form-label">Nama *</label><div class="autocomplete-wrap"><input type="text" class="form-control ba-sig-nama" value="${esc(nama)}" placeholder="Ketik awalan nama..." autocomplete="off" required onfocus="baCloseAllSignerSuggestions(${id}); document.getElementById('baLokasiAcList').classList.remove('open'); baRenderSignerSuggestions(${id}, this.value)" oninput="baRenderSignerSuggestions(${id}, this.value)"><div class="autocomplete-list" id="ba-ac-${id}"></div></div></div>
          <div class="col-md-6"><label class="form-label">Jabatan *</label><input type="text" class="form-control ba-sig-jabatan" value="${esc(jab)}" placeholder="Otomatis terisi saat nama dipilih" required></div>
        </div>
        <div><label class="form-label">Tanda Tangan</label><input type="hidden" class="ba-sig-existing-id" value="${esc(sigId)}"><input type="hidden" class="ba-sig-existing-file" value="${esc(sigFile)}">
        <canvas id="ba-canvas-${id}" class="ba-sig-pad"></canvas>
        <div class="d-flex flex-wrap gap-2 align-items-center mt-2"><button type="button" class="btn btn-sm btn-outline-secondary" onclick="baClearCanvas(${id})">Hapus Coretan</button><input type="file" accept="image/*" class="form-control form-control-sm" style="max-width:240px;" onchange="baUploadSigImage(event, ${id})"></div>
        ${sigId ? `<div class="mt-2 p-2 bg-white border rounded-2 d-flex align-items-center justify-content-between" id="ba-exsig-${id}">${sigData ? `<img src="${sigData}" style="max-height:54px;">` : '<span class="small text-muted">TTD tersimpan di Drive</span>'}<button type="button" class="btn btn-sm btn-outline-danger" onclick="baClearExistingSig(${id})">Lepas TTD Lama</button></div>` : ''}</div>`;
      document.getElementById('baSignersContainer').appendChild(div);
      baInitCanvas(`ba-canvas-${id}`);
    }
    function baRenderSignerSuggestions(id, queryText) {
      const listEl = document.getElementById(`ba-ac-${id}`); if (!listEl) return;
      const q = String(queryText || '').trim().toLowerCase();
      const matches = !q ? baMasterUserCache : baMasterUserCache.filter(u => (u.nama + ' ' + u.jabatanFull).toLowerCase().includes(q));
      listEl.innerHTML = matches.length ? matches.slice(0, 50).map((u, idx) => `<div class="autocomplete-item ${idx===0?'active':''}" data-nama="${escAttr(u.nama)}" data-jab="${escAttr(u.jabatanFull)}" onmousedown="baSelectSigner(${id}, this)"><span class="autocomplete-nama">${baHighlight(u.nama, q)}</span><span class="autocomplete-jabatan">${esc(u.jabatanFull || '-')}</span></div>`).join('') : `<div class="autocomplete-empty">Tidak ada pegawai yang cocok.</div>`;
      listEl.classList.add('open');
    }
    function baSelectSigner(id, el) { const card = document.getElementById(`ba-signer-${id}`); if (!card) return; card.querySelector('.ba-sig-nama').value = el.getAttribute('data-nama') || ''; card.querySelector('.ba-sig-jabatan').value = el.getAttribute('data-jab') || ''; document.getElementById(`ba-ac-${id}`).classList.remove('open'); }
    function baCloseAllSignerSuggestions(exceptId) { document.querySelectorAll('#baSignersContainer .autocomplete-list').forEach(el => { if (!exceptId || el.id !== `ba-ac-${exceptId}`) el.classList.remove('open'); }); }
    function baRemoveSigner(id) { if (document.querySelectorAll('#baSignersContainer .ba-signer-card').length <= 1) return alert('Minimal 1 penandatangan.'); document.getElementById(`ba-signer-${id}`)?.remove(); }
    function baClearExistingSig(id) { const card = document.getElementById(`ba-signer-${id}`); card.querySelector('.ba-sig-existing-id').value = ''; card.querySelector('.ba-sig-existing-file').value = ''; document.getElementById(`ba-exsig-${id}`)?.remove(); }

    function baInitCanvas(canvasId) {
      const c = document.getElementById(canvasId), ctx = c.getContext('2d');
      c.width = c.offsetWidth || 600; c.height = 140; ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.strokeStyle = '#000';
      let draw = false;
      const pos = e => { const r = c.getBoundingClientRect(); return { x: (e.touches?e.touches[0].clientX:e.clientX)-r.left, y: (e.touches?e.touches[0].clientY:e.clientY)-r.top }; };
      const start = e => { draw = true; const p = pos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); e.preventDefault(); };
      const move = e => { if (!draw) return; const p = pos(e); ctx.lineTo(p.x, p.y); ctx.stroke(); e.preventDefault(); };
      const end = () => { draw = false; };
      c.addEventListener('mousedown', start); c.addEventListener('mousemove', move); window.addEventListener('mouseup', end);
      c.addEventListener('touchstart', start, { passive: false }); c.addEventListener('touchmove', move, { passive: false }); c.addEventListener('touchend', end);
    }
    function baResizeAllCanvases() {
      document.querySelectorAll('canvas.ba-sig-pad').forEach(c => {
        const w = c.offsetWidth || 600;
        if (w > 0 && c.width !== w) {
          const tmp = document.createElement('canvas'); tmp.width = c.width; tmp.height = c.height; tmp.getContext('2d').drawImage(c,0,0);
          c.width = w; c.height = 140; const ctx = c.getContext('2d'); ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.strokeStyle = '#000'; ctx.drawImage(tmp,0,0);
        }
      });
    }
    function baClearCanvas(id) { const c = document.getElementById(`ba-canvas-${id}`); c.getContext('2d').clearRect(0,0,c.width,c.height); }
    function baIsCanvasBlank(c) { return !new Uint32Array(c.getContext('2d').getImageData(0,0,c.width,c.height).data.buffer).some(v => v !== 0); }
    function baUploadSigImage(e, id) {
      const f = e.target.files[0]; if (!f) return;
      const r = new FileReader();
      r.onload = ev => { const img = new Image(); img.onload = () => { const c = document.getElementById(`ba-canvas-${id}`), ctx = c.getContext('2d'); ctx.clearRect(0,0,c.width,c.height); const ratio = Math.min(c.width/img.width, c.height/img.height); ctx.drawImage(img,(c.width-img.width*ratio)/2,(c.height-img.height*ratio)/2,img.width*ratio,img.height*ratio); }; img.src = ev.target.result; };
      r.readAsDataURL(f);
    }

    function baUpdatePhotoQuota() { document.getElementById('baPhotoQuotaBadge').textContent = `${baExistingPhotos.length + baNewPhotos.length} / 20 foto`; }
    function baOnNewPhotosSelected(e) {
      const files = Array.from(e.target.files || []), sisa = 20 - (baExistingPhotos.length + baNewPhotos.length);
      if (sisa <= 0) { alert('Kuota maksimal 20 foto penuh.'); e.target.value = ''; return; }
      files.slice(0, sisa).forEach(file => baNewPhotos.push({ file, url: URL.createObjectURL(file), nama: file.name }));
      e.target.value = ''; baRenderNewPhotos();
    }
    function baRenderNewPhotos() {
      baUpdatePhotoQuota();
      const wrap = document.getElementById('baNewPhotosWrap'), grid = document.getElementById('baNewPhotosGrid');
      if (!baNewPhotos.length) { wrap.style.display = 'none'; grid.innerHTML = ''; return; }
      wrap.style.display = 'block';
      grid.innerHTML = baNewPhotos.map((p,i)=>`<div class="ba-photo-item new-item"><img src="${p.url}"><div class="small text-truncate mt-1">${esc(p.nama)}</div><button type="button" class="btn btn-sm btn-outline-danger py-0 mt-1" onclick="URL.revokeObjectURL(baNewPhotos[${i}].url);baNewPhotos.splice(${i},1);baRenderNewPhotos();">Hapus</button></div>`).join('');
    }
    function baRenderExistingPhotos() {
      baUpdatePhotoQuota();
      const wrap = document.getElementById('baExistingPhotosWrap'), grid = document.getElementById('baExistingPhotosGrid');
      if (!baExistingPhotos.length) { wrap.style.display = 'none'; grid.innerHTML = ''; return; }
      wrap.style.display = 'block';
      grid.innerHTML = baExistingPhotos.map((p,i)=>`<div class="ba-photo-item">${p.data?`<img src="${p.data}">`:'<div class="small text-muted py-3">Foto Drive</div>'}<div class="small text-truncate mt-1">${esc(p.nama||`Foto ${i+1}`)}</div><button type="button" class="btn btn-sm btn-outline-danger py-0 mt-1" onclick="baExistingPhotos.splice(${i},1);baRenderExistingPhotos();">Hapus</button></div>`).join('');
    }

    async function baSubmitForm(e) {
      e.preventDefault();
      const editRow = Number(document.getElementById('baEditRow').value || 0), isEdit = editRow >= 2;
      setLoading(true);
      try {
        const ttd = [];
        document.querySelectorAll('#baSignersContainer .ba-signer-card').forEach(card => {
          const c = card.querySelector('canvas'), hasNew = !baIsCanvasBlank(c);
          ttd.push({ jabatan: card.querySelector('.ba-sig-jabatan').value.trim(), nama: card.querySelector('.ba-sig-nama').value.trim(), data: hasNew ? c.toDataURL('image/png') : '', id: hasNew ? '' : card.querySelector('.ba-sig-existing-id').value.trim(), namaFile: hasNew ? '' : card.querySelector('.ba-sig-existing-file').value.trim() });
        });
        const foto = baExistingPhotos.map(f => ({ id: f.id, nama: f.nama, url: f.url }));
        for (const np of baNewPhotos) foto.push({ data: await kompresGambarKeBase64_(np.file, 1024, 0.75), nama: np.nama });
        const penutup = 'Demikian berita acara ini dibuat dengan sebenar-benarnya untuk dapat dipergunakan sebagaimana mestinya.';
        const uIn = document.getElementById('baUraian').value.trim();
        const payload = { ultg: baGetUnit() || 'UPT Madiun', tanggal: document.getElementById('baTanggal').value, lokasi: document.getElementById('baLokasi').value.trim(), jenis: document.getElementById('baJenis').value.trim(), uraian: uIn.includes(penutup) ? uIn : `${uIn}\n\n${penutup}`, keterangan: document.getElementById('baKeterangan').value.trim(), ttd, foto };
        if (isEdit) payload.row = editRow;
        const res = await callApi({ action: isEdit ? 'update' : 'simpan', data: payload });
        const st = document.getElementById('baStatusMsg');
        st.className = res.sukses ? 'small fw-semibold text-success' : 'small fw-semibold text-danger';
        st.textContent = res.pesan || (res.sukses ? 'Tersimpan!' : 'Gagal menyimpan.');
        if (res.sukses) { baResetForm(false); await baLoadRiwayat(true); if (isEdit) bukaTabBa('riwayat'); }
      } finally { setLoading(false); }
    }

    function baResetForm(clearMsg) {
      document.getElementById('baEditRow').value = '';
      document.getElementById('baEditBanner').classList.replace('d-flex', 'd-none');
      document.getElementById('baSubmitBtn').textContent = 'Simpan Berita Acara';
      document.getElementById('baForm').reset();
      document.getElementById('baTanggal').valueAsDate = new Date();
      baUpdateTanggalPreview(); baSetUnit('UPT Madiun');
      baExistingPhotos = []; baRenderExistingPhotos();
      baNewPhotos.forEach(p => URL.revokeObjectURL(p.url)); baNewPhotos = []; baRenderNewPhotos();
      document.getElementById('baSignersContainer').innerHTML = ''; baSignerCount = 0; baAddSigner(); baAddSigner();
      if (clearMsg) document.getElementById('baStatusMsg').textContent = '';
    }

    function baCekAksesUnit_(item) {
      const u = getLevelUser_(), itemUnit = normUnit_(item.ultg), itemLokasi = normUnit_(item.lokasi);
      if (u.level === 'PUSAT' || u.level === 'UIT') return true;
      if (u.level === 'UPT') return itemUnit.includes('UPT MADIUN') || itemUnit.includes('ULTG') || itemLokasi.includes('GI ');
      if (u.level === 'ULTG') return itemUnit === u.ultg;
      if (u.level === 'GI') return u.gis.some(g => itemLokasi.includes(g) || g.includes(itemLokasi));
      return false;
    }

    async function baLoadRiwayat(force = false) {
      const apply = (data) => {
        baRiwayatCache = Array.isArray(data) ? data : [];
        baRenderTable();
      };
      try {
        const data = await fetchWithCache_('ba', { action: 'list' }, { force, onUpdate: apply });
        apply(data);
      } catch (e) {
        document.getElementById('baRiwayatBody').innerHTML = '<tr><td colspan="7" class="text-center text-danger py-4">Gagal memuat arsip BA.</td></tr>';
      }
    }
    function baToggleSort(key) {
      if (baSortState.key === key) baSortState.dir = baSortState.dir === 'asc' ? 'desc' : 'asc';
      else { baSortState.key = key; baSortState.dir = (key === 'tanggal' || key === 'jumlahFoto') ? 'desc' : 'asc'; }
      baRenderTable();
    }
    function baResetFilter() {
      ['baFilterSearch','baFilterUltg','baFilterDateFrom','baFilterDateTo'].forEach(id => document.getElementById(id).value = '');
      baSortState = { key: 'default', dir: 'asc' }; baRenderTable();
    }
    function baRenderTable() {
      const q = (document.getElementById('baFilterSearch').value || '').toLowerCase();
      const ultg = (document.getElementById('baFilterUltg').value || '').toUpperCase();
      const dFrom = document.getElementById('baFilterDateFrom').value, dTo = document.getElementById('baFilterDateTo').value;
      const listAkses = baRiwayatCache.filter(baCekAksesUnit_);
      const badge = document.getElementById('badgeTotalBA'); if (badge) badge.textContent = listAkses.length;
      let list = listAkses.filter(it => (!ultg || String(it.ultg||'').toUpperCase()===ultg) && (!q || [it.nomor,it.ultg,it.tanggal,it.lokasi,it.jenis].join(' ').toLowerCase().includes(q)) && (!dFrom || String(it.tanggal||'')>=dFrom) && (!dTo || String(it.tanggal||'')<=dTo));
      if (baSortState.key !== 'default') {
        const m = baSortState.dir === 'asc' ? 1 : -1;
        list = [...list].sort((a,b) => baSortState.key === 'jumlahFoto' ? (Number(a.jumlahFoto||0)-Number(b.jumlahFoto||0))*m : String(a[baSortState.key]||'').localeCompare(String(b[baSortState.key]||''),'id',{numeric:true})*m);
      }
      document.getElementById('baRiwayatStatus').textContent = `Menampilkan ${list.length} dari ${listAkses.length} data Berita Acara.`;
      const tbody = document.getElementById('baRiwayatBody');
      if (!list.length) { tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted py-4">Tidak ada data Berita Acara.</td></tr>'; return; }
      tbody.innerHTML = list.map(it => `<tr><td class="fw-semibold">${esc(it.nomor)}</td><td>${esc(it.ultg)}</td><td>${esc(it.tanggal)}</td><td>${esc(it.lokasi)}</td><td>${esc(it.jenis)}</td><td>${Number(it.jumlahFoto||0)}</td>
        <td class="text-center text-nowrap"><div class="d-inline-flex gap-1">
          <button type="button" class="btn-icon btn-icon-view" onclick="baLihatDetail(${it.row})">👁</button>
          <button type="button" class="btn-icon btn-icon-edit" onclick="baEditDariBaris(${it.row})">✏️</button>
          <button type="button" class="btn-icon btn-icon-print" onclick="baCetakDariBaris(${it.row})">🖨</button>
          <button type="button" class="btn-icon btn-icon-del" onclick="baHapusBaris(${it.row}, '${escAttr(it.nomor)}')">🗑</button>
        </div></td></tr>`).join('');
    }

    async function baFetchDetail(row) { const res = await callApi({ action: 'detail', row: Number(row) }); if (!res.sukses) throw new Error(res.pesan || 'Gagal memuat detail.'); return res.data; }
    function baBuildDocHtml(d) {
      const ttdHtml = (d.ttd || []).map(t => `<div class="print-ttd-card"><div class="print-ttd-jabatan">${esc(t.jabatan||'-')}</div><div class="print-ttd-sig-box">${t.data?`<img src="${t.data}">`:''}</div><div class="print-ttd-nama">${esc(t.nama||'-')}</div></div>`).join('');
      const fotoHtml = (d.foto || []).map((f,i) => `<div class="print-foto-item">${f.data?`<img src="${f.data}">`:''}<div>${esc(f.nama||`Foto ${i+1}`)}</div></div>`).join('');
      return `<div class="ba-doc-sheet"><div class="print-kop"><div class="print-logo-left"><img src="${LOGO_DANANTARA_URL}" crossorigin="anonymous"></div><div class="print-kop-center"><h2>PT PLN (PERSERO)</h2><p>${esc(d.ultg||'UPT Madiun')}</p></div><div class="print-logo-right"><img src="${LOGO_PLN_URL}" crossorigin="anonymous"></div></div>
        <div class="print-title"><h1>BERITA ACARA</h1><p>Nomor: ${esc(d.nomor||'-')}</p></div>
        <table class="print-meta-table"><tr><td style="width:165px;"><strong>Unit</strong></td><td>:</td><td>${esc(d.ultg||'UPT Madiun')}</td></tr><tr><td><strong>Hari / Tanggal</strong></td><td>:</td><td>${esc(baFormatTanggalIndo(d.tanggal))}</td></tr><tr><td><strong>Lokasi / Gardu Induk</strong></td><td>:</td><td>${esc(d.lokasi||'-')}</td></tr><tr><td><strong>Jenis Kegiatan</strong></td><td>:</td><td>${esc(d.jenis||'-')}</td></tr>${d.keterangan?`<tr><td><strong>Keterangan</strong></td><td>:</td><td>${esc(d.keterangan)}</td></tr>`:''}</table>
        <div class="print-section-label">Uraian Pelaksanaan:</div><div class="print-uraian">${esc(d.uraian||'')}</div>
        ${ttdHtml?`<div class="print-ttd-grid">${ttdHtml}</div>`:''}
        ${fotoHtml?`<div class="print-dokumentasi-section"><div class="print-section-label">Dokumentasi Foto:</div><div class="print-foto-grid">${fotoHtml}</div></div>`:''}</div>`;
    }

    async function baLihatDetail(row) {
      setLoading(true);
      try { baActiveDetail = await baFetchDetail(row); document.getElementById('baDetailTitle').textContent = `Pratinjau: ${baActiveDetail.nomor}`; document.getElementById('baDetailContent').innerHTML = baBuildDocHtml(baActiveDetail); document.getElementById('modalDetailBA').classList.add('aktif'); }
      finally { setLoading(false); }
    }
    function baCloseDetail() { document.getElementById('modalDetailBA').classList.remove('aktif'); baActiveDetail = null; }
    function baEnterEdit(d) {
      baCloseDetail();
      document.getElementById('baEditRow').value = String(d.row);
      document.getElementById('baEditNomorLabel').textContent = d.nomor;
      document.getElementById('baEditBanner').classList.replace('d-none', 'd-flex');
      document.getElementById('baSubmitBtn').textContent = 'Simpan Perubahan BA';
      baSetUnit(d.ultg || 'UPT Madiun');
      document.getElementById('baTanggal').value = d.tanggal || ''; baUpdateTanggalPreview();
      document.getElementById('baLokasi').value = d.lokasi || ''; document.getElementById('baJenis').value = d.jenis || '';
      document.getElementById('baUraian').value = String(d.uraian || '').replace(/\n*\s*Demikian berita acara ini dibuat dengan sebenar-benarnya untuk dapat dipergunakan sebagaimana mestinya\.?\s*$/i, '').trim();
      document.getElementById('baKeterangan').value = d.keterangan || '';
      baExistingPhotos = Array.isArray(d.foto) ? d.foto : []; baRenderExistingPhotos();
      baNewPhotos.forEach(p => URL.revokeObjectURL(p.url)); baNewPhotos = []; baRenderNewPhotos();
      document.getElementById('baSignersContainer').innerHTML = ''; baSignerCount = 0;
      (Array.isArray(d.ttd) && d.ttd.length ? d.ttd : [{},{}]).forEach(t => baAddSigner(t));
      bukaTabBa('input');
    }
    async function baEditDariBaris(row) { setLoading(true); try { baEnterEdit(await baFetchDetail(row)); } finally { setLoading(false); } }
    function baEditDetailAktif() { if (baActiveDetail) baEnterEdit(baActiveDetail); }
    async function baCetakDariBaris(row) { setLoading(true); try { document.getElementById('printArea').innerHTML = baBuildDocHtml(await baFetchDetail(row)); await new Promise(r => setTimeout(r, 350)); window.print(); } finally { setLoading(false); } }
    async function baCetakDetailAktif() { if (!baActiveDetail) return; document.getElementById('printArea').innerHTML = baBuildDocHtml(baActiveDetail); await new Promise(r => setTimeout(r, 350)); window.print(); }
    async function baHapusBaris(row, nomor) {
      if (!await tampilConfirmHapus('Hapus Berita Acara?', `Berita Acara <strong>${esc(nomor)}</strong> beserta file di Drive akan dihapus permanen.`)) return;
      setLoading(true);
      try { const res = await callApi({ action: 'hapus', row: Number(row) }); if (res.sukses) { baCloseDetail(); await baLoadRiwayat(true); } else alert(res.pesan || 'Gagal menghapus.'); }
      finally { setLoading(false); }
    }
    function baHapusDetailAktif() { if (baActiveDetail) baHapusBaris(baActiveDetail.row, baActiveDetail.nomor); }

    document.addEventListener('click', e => { if (!e.target.closest('.autocomplete-wrap')) { document.getElementById('baLokasiAcList')?.classList.remove('open'); baCloseAllSignerSuggestions(null); } });

    document.addEventListener('DOMContentLoaded', () => {
      initPage('ba', () => {
        document.getElementById('baTanggal').valueAsDate = new Date();
        baUpdateTanggalPreview(); baAddSigner(); baAddSigner();
        baLoadMasterGI(); baLoadMasterUser(); baLoadRiwayat();
        bukaTabBa(location.hash.replace('#', '') || 'input');
      });
    });
  
