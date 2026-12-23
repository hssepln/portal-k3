# Portal K3

Portal K3 menggunakan Google Apps Script sebagai backend dan UI, serta Google Sheets dengan ID `1QV4lukAKnhG4ayIL25BUTfsCPihlilNV6F4TdbvQ6fU` sebagai penyimpanan. Apps Script menyajikan antarmuka melalui HTML Service agar autentikasi dapat memakai `google.script.run` tanpa CORS.

## Langkah pemasangan

1. Pastikan tab berikut tersedia dan header baris pertama cocok dengan `SHEET_HEADERS` di `gas/Code.gs`: `Users`, `Units`, `Sessions`, `APD`, `BA`, `Pembukuan`, `AuditLog`.
2. Untuk mengimpor daftar gardu, buat tab `MasterGI` dengan kolom `NO`, `UIT`, `UPT`, `ULTG`, `Nama_GI`, lalu paste data master mulai A1. Login sebagai ROOT, buka menu **User**, lalu tekan **Impor unit**. Fungsi ini membuat hierarki PLN Pusat → UIT → UPT → ULTG → GI pada tab `Units`; aman dijalankan ulang dan memperbarui ID unit yang sama.
3. Jika tidak memakai import, isi tab **Units** langsung. `unit_level` menerima nama tingkatan atau angka `1`–`6` (1=PLN Pusat, 2=Unit Induk, 3=Unit Pelaksana, 4=Unit Layanan, 5=Gardu Induk, 6=Lainnya). Setiap `unit_id` harus unik; `parent_unit_id` mengacu pada `unit_id` induk dan kosong untuk PLN Pusat. Status `AKTIF` atau kosong berarti aktif; status `NONAKTIF` akan dikecualikan. Baris yang belum memiliki ID, tingkatan, dan nama lengkap dilewati. ROOT memilih unit dari daftar ini saat membuat pengguna. Tab lain biarkan berisi header saja.
4. Dari spreadsheet, buka **Extensions → Apps Script**. Buat/paste file Apps Script `Code.gs` dari `gas/Code.gs`, serta file HTML bernama `App`, `Styles`, dan `Client` dari file sepadan di folder `gas/`.
5. Di pengaturan project Apps Script, tambahkan Script Property `ROOT_BOOTSTRAP_PASSWORD` dengan nilai awal yang Anda tentukan. Jangan masukkan password ke Sheet atau source code.
6. Jalankan `setupPortal()` dari editor Apps Script dan setujui izin yang diminta. Fungsi ini memeriksa header dan membuat tab yang belum ada; data yang sudah terisi tidak dihapus.
7. Pilih **Deploy → New deployment → Web app**, jalankan sebagai pemilik script, lalu atur akses sesuai kebijakan akun Google Anda agar pengguna aplikasi dapat membuka web app. Buka URL deployment tersebut—bukan URL GitHub Pages—untuk memakai login.

Saat login pertama dengan `root` dan password bootstrap, akun ROOT dibuat otomatis jika tab `Users` masih kosong. Dari menu **User**, ROOT dapat melihat daftar, membuat akun, mengubah nama/unit/role/status, mereset password, serta menghapus akun. Nonaktifkan atau hapus akun akan mencabut semua sesi login milik akun tersebut. Akun ROOT utama tidak dapat diubah atau dihapus dari daftar user. Admin dapat CRUD catatan pada unitnya; user biasa hanya dapat menambah catatan. Password disimpan sebagai HMAC-SHA256 dengan salt acak dan pepper rahasia di Script Properties; password asli tidak disimpan di spreadsheet. Sesi juga disimpan dalam bentuk hash di tab `Sessions`.

UI Apps Script dihasilkan dari frontend utama. Jika `app.js` atau `style.css` berubah, jalankan `node scripts/build-gas-app.mjs` lalu salin ulang file HTML GAS. GitHub Pages saat ini hanya menyajikan frontend statis; login hanya berfungsi pada URL Web App Apps Script.
