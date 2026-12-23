document.addEventListener('DOMContentLoaded', () => {
  initPage('beranda', (u) => {
    const giClean = bersihkanJikaKosong_(u.gi);
    const unitText = [u.upt, u.ultg, giClean].filter(Boolean).join(' • ') || '-';
    document.getElementById('detailNama').textContent = u.nama || '-';
    document.getElementById('detailNip').textContent = u.nip || '-';
    document.getElementById('detailJabatan').textContent = u.jabatan || '-';
    document.getElementById('detailUnit').textContent = unitText;
    document.getElementById('detailGi').textContent = giClean || '-';
  });
});
