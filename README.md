# SIDAK-EcoGreen Kelurahan Lompoe

Website sistem informasi data kondisi sosial ekonomi rumah tangga, cakupan layanan angkutan sampah, kerentanan wilayah (SIDIK), dan peta risiko bencana (INARISK BNPB) untuk **Kelurahan Lompoe, Kecamatan Bacukiki, Kota Parepare**.

- **Situs produksi:** https://sidak-ecogreen-lompoe.vercel.app/
- **Pengelola:** Pemerintah Kelurahan Lompoe bersama KKN Tematik Perubahan Iklim Universitas Hasanuddin
- **Arsitektur:** Situs statis murni (HTML5, CSS3, Vanilla JavaScript) tanpa langkah build, membaca Google Sheets publik secara langsung dari peramban dengan cadangan lokal otomatis.

## Struktur Berkas

- `index.html` - Kerangka halaman utama SPA berbasis hash (`#/`).
- `aset/gaya.css` - Lembar gaya global.
- `aset/situs.js` - Router, pembaca CSV Google Sheets, validasi skema, kalkulator zona ekonomi X3-L, dan renderer halaman.
- `aset/*.jpg` dan `aset/bencana/*.jpg` - Peta GIS ukuran tayang (`1800px`).
- `unduh/*.jpg` - Peta GIS resolusi penuh siap cetak (`3300-3600px`, di bawah 8 MB).
- `data/*.json` dan `data/cadangan-*.csv` - Manifes peta dan salinan cadangan data apabila Google Sheets tidak terjangkau.

## Arsitektur Data dan Privasi

1. Data lapangan masuk melalui Google Form berskema terkunci ke dokumen internal **SIDAK-ECO Induk** (Dokumen A, tidak pernah dipublikasikan).
2. Dokumen **SIDAK-ECO Tayang** (Dokumen B) menyalin hanya 42 kolom publik (`E:AT`) melalui `IMPORTRANGE` tanpa nama, NIK, nomor KK, maupun alamat.
3. Situs ini hanya membaca Dokumen B dalam mode baca-saja. Menambah data RW baru di Google Sheets otomatis memunculkan RW tersebut di situs tanpa mengubah kode.

## Menjalankan Secara Lokal

Buka server statis lokal dari root repositori (jangan membuka `index.html` via `file://` karena `fetch()` memerlukan HTTP):

```bash
python -m http.server 8000
```

Lalu buka `http://localhost:8000/` di peramban.

## Aturan Pemeliharaan

- Jangan pernah mengunggah berkas `.xlsx`, data ber-NIK, kredensial, atau folder `.vercel/` ke repositori ini.
- Nama yang tampil ke pengunjung wajib `SIDAK-EcoGreen` (bukan `SIDAK-ECO`).
- Jalankan uji regresi CSS sub-menu dan uji simulasi 10 RW sebelum melakukan deployment ke produksi.
