# Whiterock — Real-Time Multi-Asset & Crypto Portfolio Terminal

Dashboard portofolio satu halaman untuk kripto, saham, dan emas dengan tampilan monokrom minimalis. Harga kripto live dari CoinGecko (IDR), saham dan emas memakai harga manual, plus jadwal DCA yang bisa dieksekusi langsung dari UI.

## Preview

### Dark Mode

![Dashboard Whiterock dalam Dark Mode](docs/screenshots/dashboard-dark.png)

### Light Mode

![Dashboard Whiterock dalam Light Mode](docs/screenshots/dashboard-light.png)

## Fitur

- **Live pricing**: harga kripto IDR + perubahan 24 jam + sparkline 7 hari dari CoinGecko, dengan cache server 20 detik. Dashboard polling setiap 12 detik. Kalau CoinGecko gagal, harga terakhir tetap tampil dengan status `STALE`.
- **Portofolio multi-aset**: nilai posisi, cost basis, unrealized P&L (nominal & %), alokasi By Category / By Asset (donut), top performer.
- **CRUD holdings**: tambah aset (preset kripto BTC, ETH, SOL, BNB, XRP, DOGE, ADA, atau saham/emas dengan harga manual), edit quantity, avg price, dan harga manual, hapus dengan konfirmasi.
- **Add Asset berbasis modal**: isi total uang yang diinvestasikan dan jumlah unit. Harga beli rata-rata dihitung otomatis (`total / quantity`) dan ditampilkan langsung di form.
- **Smart DCA**:
  - Buat jadwal mingguan/bulanan. Banner muncul saat jadwal jatuh tempo (tanggal WIB).
  - Eksekusi berjalan dalam transaksi PostgreSQL (`SELECT … FOR UPDATE`), memperbarui quantity dan weighted average price.
  - Eksekusi ganda ditolak.
- **UI**: sidebar dengan live watchlist dan filter kategori, pencarian instan, skeleton loading, empty state, toast, responsif (drawer di mobile).
- **Dark mode**: toggle Sun/Moon di header. Preferensi disimpan di `localStorage`, default mengikuti tema OS, tanpa kedip tema saat reload.
- **Daftar & Masuk**: layar auth di `/` dengan tab "Daftar Akun" / "Masuk" dan tombol "1-Click Demo Login". Nama dan email user tampil di sidebar bersama tombol Logout.

## Tech Stack

| Layer | Teknologi | Keterangan |
| --- | --- | --- |
| **Framework & Frontend** | Next.js 16 (App Router), React 19 | Single-page dashboard. Route Handlers menyajikan REST API di proyek yang sama |
| **Bahasa** | TypeScript 5 (`strict`) | Tipe bersama untuk domain, kontrak API, dan komponen (`src/types/portfolio.ts`) |
| **Styling** | Tailwind CSS v4, font Inter (`next/font`) | Tema monokrom dengan dark mode berbasis class (`@custom-variant dark`) dan angka `tabular-nums` |
| **Data Fetching** | SWR | Polling `/api/portfolio` setiap 12 detik dan revalidasi setelah setiap perubahan data |
| **Visualisasi & Ikon** | Recharts, Lucide React | Donut chart alokasi, sparkline harga 7 hari, dan ikon minimalis |
| **Format Angka** | `Intl.NumberFormat` (`id-ID`) | Format Rupiah (`Rp`), persentase, konversi lot saham, dan waktu WIB |
| **Database** | PostgreSQL, `pg` (node-postgres) | SQL mentah dengan parameterized query, tanpa ORM. Tabel dan data demo dibuat otomatis |
| **Transaksi** | `BEGIN` / `COMMIT`, `SELECT … FOR UPDATE` | Eksekusi DCA atomik dan aman dari klik ganda atau request paralel |
| **Market Data** | CoinGecko Public API | Harga IDR, perubahan 24 jam, dan sparkline 7 hari dengan cache in-memory 20 detik |
| **Autentikasi** | Web Crypto (PBKDF2-SHA256), `localStorage` | Daftar & masuk sisi client untuk demo, password disimpan dalam bentuk hash |

## Prasyarat

- Node.js ≥ 20.9 (diuji dengan 24.x)
- PostgreSQL ≥ 14 berjalan lokal

## Setup

1. **Buat database** (tabel dan data demo dibuat otomatis saat request pertama):

   ```bash
   psql -h localhost -U postgres -c "CREATE DATABASE whiterock;"
   ```

   Di Windows, `psql` ada di folder instalasi PostgreSQL, misalnya `C:\Program Files\PostgreSQL\18\bin\psql.exe`.

2. **Buat `.env.local`** di root proyek (file ini di-ignore git):

   ```env
   DATABASE_URL="postgresql://postgres:postgres@localhost:5432/whiterock"
   ```

   Ganti user dan password sesuai instalasi PostgreSQL Anda. Karakter khusus pada password harus di-URL-encode.

3. **Install & jalankan:**

   ```bash
   npm install
   npm run dev
   ```

   Buka http://localhost:3000. Untuk mode production: `npm run build && npm start`.

### Data demo

Saat tabel `holdings` kosong, aplikasi mengisi 5 holding (BTC, ETH, SOL, saham BBCA, emas Antam) dan 2 jadwal DCA. Untuk reset ke data demo:

```sql
TRUNCATE dca_plans, holdings RESTART IDENTITY;
```

Seed berjalan lagi pada request berikutnya setelah server di-restart.

## Akun (Daftar & Masuk)

Akun disimpan di browser, tanpa tabel user di PostgreSQL:

| Key `localStorage` | Isi |
| --- | --- |
| `whiterock_users` | Array akun terdaftar: nama, email, hash password PBKDF2-SHA256 + salt (password tidak disimpan plaintext) |
| `whiterock_current_user` | Sesi aktif: nama, email, waktu login. Logout menghapus key ini saja. |

Akun demo: `admin@whiterock.io` / `whiterock123`. Akun ini dibuat otomatis saat "1-Click Demo Login" diklik atau saat email tersebut dipakai login pertama kali.

> **Catatan keamanan:** ini autentikasi demo sisi client. Siapa pun yang memakai profil browser yang sama bisa membaca atau mengubah data akun, endpoint `/api/*` **tidak** dilindungi, dan semua akun melihat portofolio yang sama. Hashing password membutuhkan Web Crypto, jadi aplikasi harus dibuka lewat `localhost` atau HTTPS. Ganti dengan autentikasi server-side sebelum dipakai di luar demo.

## API

| Method | Endpoint | Keterangan |
| --- | --- | --- |
| `GET` | `/api/portfolio` | Holdings + metrik, summary, alokasi, DCA jatuh tempo, status harga |
| `POST` | `/api/holdings` | Tambah holding (`CRYPTO` wajib `coingecko_id`, `STOCK`/`GOLD` wajib `manual_price`) |
| `PUT` | `/api/holdings/[id]` | Ubah `quantity`, `avg_buy_price`, `manual_price` (non-kripto) |
| `DELETE` | `/api/holdings/[id]` | Hapus holding (DCA terkait ikut terhapus) |
| `POST` | `/api/dca` | Buat jadwal DCA (`next_run_date` default hari ini WIB) |
| `POST` | `/api/dca/[id]/execute` | Eksekusi DCA yang jatuh tempo (transaksional, idempoten per periode) |

Contoh:

```bash
curl -s http://localhost:3000/api/portfolio
curl -s -X POST http://localhost:3000/api/dca/1/execute
```

Di PowerShell gunakan `curl.exe`, karena `curl` adalah alias `Invoke-WebRequest`.

## Catatan

- Semua tanggal DCA memakai kalender WIB (UTC+7). Jadwal bulanan pada tanggal 29–31 menyesuaikan ke akhir bulan pendek.
- CoinGecko public API memiliki rate limit. Cache 20 detik di server membuat beberapa tab berbagi satu panggilan.
- Jika dashboard menampilkan "Database tidak tersedia", pastikan service PostgreSQL berjalan dan `DATABASE_URL` benar.
- `cacheComponents` Next.js sengaja tidak diaktifkan karena route handler memakai `export const dynamic = "force-dynamic"`.
