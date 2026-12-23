    const WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbw7VOGU5Ht7hF7EjOVe_yAgWhPFuI9_T0LZYZPDN3KppnNBzI7MibWdzKNicJS59ZiRGA/exec';
    const SESI_LOGIN_STORAGE_KEY = 'k3_madiun_user_session_v1';

    function toggleLihatPassword() {
      const passEl = document.getElementById('loginPassword');
      const eyeOpen = document.getElementById('iconEyeOpen');
      const eyeOff = document.getElementById('iconEyeOff');
      const btn = document.getElementById('btnTogglePass');
      const isPass = passEl.type === 'password';
      passEl.type = isPass ? 'text' : 'password';
      eyeOpen.style.display = isPass ? 'none' : 'block';
      eyeOff.style.display = isPass ? 'block' : 'none';
      btn.setAttribute('aria-label', isPass ? 'Sembunyikan password' : 'Lihat password');
    }

    function tampilkanLoading(aktif, judul = 'Memverifikasi...', desc = 'Mohon tunggu sebentar.') {
      const overlay = document.getElementById('loadingScreenInput');
      document.getElementById('loadingTitleInput').textContent = judul;
      document.getElementById('loadingDescInput').textContent = desc;
      overlay.classList.toggle('active', aktif);
    }

    function tampilkanToast(judul, pesan, tipe = 'error') {
      const container = document.getElementById('toastContainer');
      const toast = document.createElement('div');
      toast.className = `toast-k3 ${tipe}`;
      toast.innerHTML = `
        <div class="toast-k3-icon">${tipe === 'success' ? '✓' : '!'}</div>
        <div>
          <div style="font-size:0.84rem;font-weight:700;color:#0f172a;margin-bottom:2px;">${judul}</div>
          <div style="font-size:0.78rem;color:#475569;line-height:1.35;">${pesan}</div>
        </div>
      `;
      container.appendChild(toast);
      requestAnimationFrame(() => toast.classList.add('show'));
      setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 350);
      }, 4200);
    }

    function tampilkanGagal(pesan) {
      const card = document.getElementById('halamanLogin');
      const box = document.getElementById('alertGagalBox');
      const teks = document.getElementById('alertGagalTeks');
      const nipEl = document.getElementById('loginNip');
      const passEl = document.getElementById('loginPassword');

      teks.textContent = pesan;
      box.classList.add('show');
      nipEl.classList.add('is-invalid');
      passEl.classList.add('is-invalid');

      card.classList.remove('shake');
      void card.offsetWidth;
      card.classList.add('shake');

      tampilkanToast('Login Gagal', pesan, 'error');
    }

    function resetError() {
      document.getElementById('alertGagalBox').classList.remove('show');
      document.getElementById('loginNip').classList.remove('is-invalid');
      document.getElementById('loginPassword').classList.remove('is-invalid');
    }

    async function tanganiLoginNip(e) {
      e.preventDefault();
      resetError();

      const nip = (document.getElementById('loginNip').value || '').trim();
      const password = (document.getElementById('loginPassword').value || '').trim();
      const btn = document.getElementById('btnLoginSubmit');

      if (!nip || !password) {
        tampilkanGagal('User dan Password wajib diisi.');
        return;
      }

      btn.disabled = true;
      btn.textContent = 'Memeriksa...';
      tampilkanLoading(true);

      try {
        const res = await fetch(WEB_APP_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action: 'login', nip, password })
        });

        const text = await res.text();
        let data;
        try {
          data = JSON.parse(text);
        } catch (err) {
          throw new Error('Respons server bukan JSON valid.');
        }

        if (data.status === 'success') {
          const userData = {
            token: data.token || '',
            nip: data.nip,
            nama: data.nama,
            pusat: data.pusat,
            uit: data.uit,
            upt: data.upt,
            ultg: data.ultg,
            gi: data.gi,
            unit: data.unit,
            jabatan: data.jabatan,
            role: data.role
          };
          localStorage.setItem(SESI_LOGIN_STORAGE_KEY, JSON.stringify(userData));
          tampilkanToast('Login Berhasil', `Selamat datang, ${data.nama || data.nip}!`, 'success');
          tampilkanLoading(true, 'Login Berhasil!', 'Membuka dashboard...');

          setTimeout(() => {
            window.location.href = 'beranda.html';
          }, 850);
        } else {
          tampilkanLoading(false);
          btn.disabled = false;
          btn.textContent = 'Masuk';
          tampilkanGagal(data.message || 'User atau Password salah.');
        }
      } catch (err) {
        tampilkanLoading(false);
        btn.disabled = false;
        btn.textContent = 'Masuk';
        tampilkanGagal('Gagal terhubung ke server: ' + err.message);
      }
    }
