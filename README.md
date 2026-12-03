# AquaSense — Real-Time Water Quality Monitor

Dashboard kualitas air berbasis ESP32 dengan Next.js App Router, TypeScript, Tailwind CSS 4, Lucide React, Recharts, dan Neon PostgreSQL. Data tidak disimpan di filesystem Vercel; database tetap persisten di Neon.

## Fitur

- REST API POST/GET `/api/water-quality`, validasi angka finite, pH nullable, optional Bearer API key untuk POST.
- Timestamp dibuat database (TIMESTAMPTZ), diserialisasi sebagai ISO 8601 `+07:00`, ditampilkan dalam WIB.
- Auto refresh 5 detik selama tab terlihat, manual refresh, status ESP32 online jika pembacaan perangkat asli berumur kurang dari 15 detik; status diperbarui setiap detik. Jika API gagal, status tidak diketahui dan data lama dipertahankan.
- Kartu suhu, TDS, EC, turbidity, pH; grafik interaktif, filter 1 jam/24 jam/7 hari, tabel paginasi dan CSV.
- Data dummy ditandai `demo`, tidak mengubah status koneksi perangkat fisik. Data simulasi tetap disimpan dan ditampilkan pada grafik/tabel/KPI bersama data asli; cek label sumber sebelum analisis.
- Dark/light mode, layout responsif dan empty/error states.

## 1. Setup lokal

Prasyarat: Node.js 22+, npm, akun Neon.

1. Buat project PostgreSQL di [Neon Console](https://console.neon.tech/), pilih database dan buka **SQL Editor**.
2. Jalankan seluruh isi `db/schema.sql` sekali. Script aman dijalankan ulang pada schema yang sama.
3. Klik Connect di dashboard Neon, salin connection string (pooled URL dianjurkan).
4. Dari root project, jalankan:

```bash
npm install
cp .env.example .env.local
```

PowerShell: gunakan `Copy-Item .env.example .env.local` untuk menyalin env.

Isi `.env.local`:

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require
API_KEY=your-long-random-secret
```

Gunakan API key acak dan unik. Generate dengan Node.js:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

API key opsional untuk testing lokal; jangan membiarkannya kosong pada deployment publik. Jangan gunakan prefix `NEXT_PUBLIC_` atau commit `.env.local`.

```bash
npm run dev
```

Buka `http://localhost:3000`. Dashboard awal kosong sampai data pertama berhasil disimpan. Klik **Kirim Data Dummy**, masukkan API key jika disetel, lalu kirim beberapa kali untuk membentuk grafik. Opsi pH simulasi tersedia; default null.

## 2. API ESP32

### POST /api/water-quality

Header `Content-Type: application/json`. Jika `API_KEY` diatur, tambahkan `Authorization: Bearer YOUR_KEY`. Payload:

```json
{
  "temperature": 28.45,
  "tds": 142.5,
  "ec": 285.0,
  "turbidity": 12.4,
  "ph": null
}
```

Satuan: suhu °C, TDS ppm, EC µS/cm, turbidity NTU, pH 0–14. `ph` boleh dihilangkan atau null. Empat field lain wajib angka JSON (bukan string); suhu antara -55 dan 125; TDS, EC dan turbidity tidak negatif. Timestamp dari server, bukan jam ESP32. `X-Reading-Source: demo` hanya digunakan untuk simulasi, default `device`.

Contoh pengujian Bash/Git Bash (hapus header Authorization jika API_KEY kosong):

```bash
curl -i http://localhost:3000/api/water-quality \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer YOUR_KEY' \
  -d '{"temperature":28.45,"tds":142.5,"ec":285,"turbidity":12.4,"ph":null}'
```

Contoh respons `201 Created` (timestamp dan ID aktual otomatis):

```json
{
  "data": {
    "id": "1", "temperature": 28.45, "tds": 142.5,
    "ec": 285, "turbidity": 12.4, "ph": null,
    "source": "device", "timestamp": "2026-12-04T01:00:00.000+07:00"
  }
}
```

Error: `400` JSON/field tidak valid, `401` API key salah/hilang, `503` database tidak tersedia. Respons JSON berisi `error` dan `details` jika validasi field gagal.

### GET /api/water-quality

```bash
curl 'http://localhost:3000/api/water-quality?range=24h&limit=100'
```

- `range`: `1h`, `24h` (default), `7d`.
- `limit`: default 100, minimum 1, maksimum 1000.
- `latest`: pembacaan terbaru global, termasuk simulasi; `latestDevice`: pembacaan terakhir dari ESP32 asli, di luar batas filter jika perlu. Null bila belum ada.
- `history`: data mentah terbaru dalam rentang, descending; `total`: jumlah semua data dalam rentang; `trends`: sampel terakhir tiap bucket waktu (sekitar 240 bucket), ascending; `limit`, `range`, `serverTime`, `writeProtected`.
- Dashboard memakai limit 1000 untuk tabel dan CSV. Grafik mengambil sampel sepanjang rentang, bukan hanya 1000 terbaru. Tidak dilakukan interpolasi atau averaging; lonjakan di dalam bucket bisa terlewat. Semua pembacaan asli masih disimpan di database. Ekspor CSV mengambil 1000 pembacaan terbaru sesuai filter (bukan hanya halaman tabel). Untuk seluruh dataset di luar batas itu gunakan SQL Editor / export database.
- GET tidak perlu API key dan tidak di-cache. Jika dashboard harus privat, tambahkan autentikasi pengguna atau akses privat di depan aplikasi/API GET; jangan gunakan API key ESP32 sebagai password frontend.

## 3. Hubungkan ESP32

Gunakan kode sensor dan kalibrasi yang sudah ada. Contoh fungsi pengiriman JSON dengan HTTPClient ada di `esp32/send_reading.ino`. Integrasikan fungsi tersebut ke sketch existing, tidak menggantikan logika sensor DS18B20, TDS, EC, atau turbidity.

- URL lokal: `http://IP_LAN_KOMPUTER:3000/api/water-quality` (bukan localhost). Jalankan `npm run dev -- --hostname 0.0.0.0`, sambungkan ESP32 ke jaringan yang sama, izinkan port 3000 pada firewall lokal. Gunakan jaringan tepercaya; HTTP mengirim API key tanpa enkripsi.
- URL produksi: `https://YOUR-PROJECT.vercel.app/api/water-quality`. Untuk HTTPS, gunakan CA certificate trust anchor yang sesuai dan sinkronisasi NTP. Jangan menonaktifkan verifikasi TLS.
- Set API key ESP32 sama dengan `.env.local` atau environment variable Vercel. Jangan upload credential Wi-Fi atau API key ke GitHub.
- Kirim pembacaan sekitar setiap 5 detik supaya batas offline 15 detik sesuai. Tangani reconnect Wi-Fi dan retry dengan jeda; jangan kirim nilai invalid seperti NaN. Jika pH belum terpasang, kirim null atau tidak usah dikirim.
- Konversikan keluaran ADC melalui kalibrasi sensor dahulu. Jangan mengirim tegangan/ADC sebagai NTU atau ppm. Jika EC dihitung dari TDS, pastikan faktor konversi sesuai sensor dan larutan.

## 4. Deploy ke Vercel

1. Buat repo GitHub, push seluruh folder project (tanpa `.env.local` dan `node_modules`).
2. Buka [Vercel New Project](https://vercel.com/new), import repo, pilih framework Next.js. Gunakan Node.js 22.x atau versi yang didukung dependency.
3. Buka Settings → Environment Variables. Tambahkan `DATABASE_URL` dan `API_KEY` untuk Production (dan Preview jika diperlukan). Schema Neon harus sudah dibuat.
4. Deploy. Bila mengubah environment variable setelah deploy, redeploy.
5. Buka URL production dan tes tombol dummy atau `curl` ke endpoint HTTPS. Pastikan `201`, data muncul di dashboard dan SQL Editor.

Referensi: [Neon di Vercel Marketplace](https://vercel.com/marketplace/neon/neon), [Next.js deployment](https://nextjs.org/docs/app/getting-started/deploying).

## 5. Pengujian

```bash
npm test            # unit test logika murni, Node 22+
npm run typecheck   # butuh npm install
npm run build       # butuh npm install
npm run start       # menjalankan hasil build
```

Unit test meliputi validasi pH, nilai tidak valid, batas status, expiry koneksi, WIB/CSV, dan pembangkitan data dummy. Verifikasi integrasi setelah mengatur Neon: POST valid 201, POST invalid 400, API key salah 401, GET memuat data terbaru dan riwayat, data dummy tidak menjadikan perangkat online, pembacaan ESP32 menjadi offline setelah 15 detik tanpa pembaruan. Test UI desktop dan mobile setelah build.

Catatan verifikasi distribusi: 6 unit test lulus. Instalasi paket/build penuh serta koneksi Neon/Vercel tidak dijalankan pada lingkungan pembuat karena akses registry npm tidak tersedia dan credential belum dikonfigurasi. Jalankan perintah di atas sebelum deployment publik. Lockfile akan dibuat pada `npm install` pertama; commit lockfile tersebut untuk reproduksibilitas build berikutnya.

## 6. Ambang indikator dan batasan

| Sensor | Normal | Waspada | Bahaya |
|---|---|---|---|
| Suhu | 24–30°C | 20–<24 atau >30–35°C | <20 atau >35°C |
| TDS | <300 ppm | 300–600 ppm | >600 ppm |
| Turbidity | <5 NTU | 5–25 NTU | >25 NTU |
| EC | Ditampilkan sebagai nilai terukur (netral) | — | — |
| pH | 6,5–8,5 | 6–<6,5 atau >8,5–9 | <6 atau >9 |

Batas suhu di luar normal dan batas pH merupakan asumsi desain yang bisa disesuaikan di `lib/water.ts`. EC tidak dipaksakan punya satu ambang universal karena tergantung jenis air/tujuan pengukuran. Kartu status bukan penentuan air aman diminum: mikrobiologi dan kontaminan lain tidak terukur.

Aplikasi ini mendukung satu node ESP32; tidak ada login pengguna, device ID atau retensi otomatis. Polling setiap 5 detik adalah near-real-time, bukan WebSocket. Satu node mengirim setiap 5 detik menghasilkan sekitar 17.280 record per hari; cek kuota Neon/Vercel, biaya request, dan rencana retensi sebelum monitoring berkelanjutan. Gunakan API key, batasi akses GET bila data sensitif, dan tambahkan rate limiting untuk deployment publik yang lebih serius.
