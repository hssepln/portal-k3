# Portal K3

Portal K3 berisi frontend statis untuk GitHub Pages dan API autentikasi/otorisasi terpisah di Cloudflare Workers dengan database Cloudflare D1. Backend wajib aktif untuk login dan penyimpanan data.

## Akun dan hak akses

- Username `root` dibuat otomatis saat database masih kosong, ketika masuk pertama kali dengan password bootstrap yang dikonfigurasi sebagai Cloudflare Worker secret.
- Hanya ROOT yang dapat membuat user. Jika belum dibuat oleh ROOT, akun lain tidak dapat masuk.
- ROOT dapat membuat akun di tingkatan PLN Pusat, Unit Induk, Unit Pelaksana, Unit Layanan, Gardu Induk, atau Lainnya.
- Setiap akun memiliki nama unit serta akses `admin` atau `input_only`. Admin dapat melakukan CRUD catatan dengan tingkatan dan nama unit yang sama; user biasa hanya dapat menambah catatan. ROOT dapat mengelola semua unit.
- Password disimpan sebagai hash PBKDF2. API memakai token sesi berumur delapan jam, membatasi percobaan login, dan memeriksa hak akses di server.

## Menyiapkan backend

Backend memerlukan akun Cloudflare Workers dan D1. Dari root repository, dengan Node.js dan akses ke akun Cloudflare:

1. Buat database: `npx wrangler@4 d1 create portal-k3-db`.
2. Salin UUID database dari output perintah ke nilai `database_id` di `wrangler.toml`.
3. Terapkan skema: `npx wrangler@4 d1 execute portal-k3-db --remote --file=worker/schema.sql`.
4. Atur secret bootstrap tanpa menaruh password di kode atau repository: `npx wrangler@4 secret put ROOT_BOOTSTRAP_PASSWORD`. Masukkan password ROOT awal secara privat saat diminta.
5. Deploy API: `npx wrangler@4 deploy`. Catat URL Worker yang dicetak.
6. Isi `api-config.js` dengan URL Worker tersebut, contoh: `window.PORTAL_API_URL = 'https://portal-k3-api.<subdomain>.workers.dev';`, lalu commit dan push agar GitHub Pages memakai backend.

`APP_ORIGIN` di `wrangler.toml` harus sama persis dengan origin frontend (saat ini `https://hssepln.github.io`). Ubah nilainya jika frontend dihosting pada origin lain, lalu deploy ulang Worker.

Setelah backend siap, login pertama dengan username `root` dan password bootstrap (sesuai password awal yang telah ditentukan) akan membuat akun ROOT. Masukkan password bootstrap hanya pada secret Cloudflare, jangan ditambahkan ke file kode. ROOT lalu membuat akun unit dari menu **User**. Akun user baru memerlukan password sementara minimal 8 karakter; user dapat memperbaruinya menjadi minimal 12 karakter melalui menu yang sama.

Situs frontend: https://hssepln.github.io/portal-k3/
