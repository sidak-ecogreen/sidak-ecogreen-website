/* SIDAK-EcoGreen Kelurahan Lompoe
 *
 * NAMA: yang tampil ke pembaca adalah SIDAK-EcoGreen (K24). Nama teknis SENGAJA tetap
 * SIDAK-ECO dan tidak boleh ikut diganti: folder 09_Website_SIDAKECO, skrip
 * build_situs_sidakeco.py, akun Google, serta kedua dokumen Sheets yang benar-benar
 * bernama "SIDAK-ECO Induk" dan "SIDAK-ECO Tayang". Menggantinya akan memutus tautan yang
 * sudah tersebar dan membuat panduan serah terima menunjuk dokumen yang tidak ada.
 *
 * Situs statis yang membaca Google Sheets langsung dari peramban pengunjung.
 * Tidak ada server, tidak ada basis data, tidak ada langkah bangun ulang.
 *
 * Prinsip yang tidak boleh dilanggar:
 *   1. Menambah RW cukup menambah baris di Sheet. Kode TIDAK BOLEH menyebut nomor RW.
 *   2. Skor dan zona dihitung dari lembar Rubrik, TIDAK BOLEH ditulis mati di sini.
 *   3. Bila ada yang tidak beres, tampilkan pesan galat yang terbaca orang awam.
 *      Angka nol yang terlihat benar jauh lebih berbahaya daripada halaman galat.
 *
 * Rujukan: 04_Dokumen/Skema_Data_SIDAK_ECO.md
 */
'use strict';

var KONFIG = {
  // Dokumen B "SIDAK-ECO Tayang". Dokumen A yang memuat nama dan NIK tidak pernah disentuh.
  dokumen: '2PACX-1vR9rG735-u5GbUNJIPpyaEhm0yoMGYiJqlvL0n7gfvCmEcYhDx0lSGhvis4g_L2xZT0-XBQMnjz2qZd',
  gid: { data: '0', rubrik: '1559802042' },
  cadangan: {
    data: 'data/cadangan-data.csv',
    rubrik: 'data/cadangan-rubrik.csv',
    info: 'data/cadangan-info.json'
  },
  batasWaktuMs: 12000,
  // Jumlah RW di Kelurahan Lompoe, dipakai sebagai penyebut peta jalan pendataan.
  // Bukan daftar RW mana saja, itu tetap dideteksi sendiri dari data.
  // Angka 10 mengikuti cakupan survei kerentanan iklim SIDIK yang menjangkau 10 RW.
  jumlahRWKelurahan: 10,
  // Angka acuan hasil pipeline lokal. Dipakai memeriksa apakah hitungan peramban benar.
  acuanZonaRW003: { 'Zona Ekonomi Rendah': 63, 'Zona Ekonomi Menengah': 54, 'Zona Ekonomi Tinggi': 10 },
  // Halaman Cakupan Layanan Sampah. Berkasnya disiapkan build_situs_sidakeco.py dari
  // 03_Final/Peta_Sampah dan 01_Mentah/rute_sampah_lompoe.xlsx.
  cakupan: {
    peta: 'aset/peta-cakupan-sampah.jpg',
    petaPenuh: 'unduh/Peta_Layanan_Angkutan_Sampah_Lompoe.jpg',
    rute: 'data/rute-sampah.json'
  },
  // Peta risiko bencana. Daftar lembar, judul, legenda, dan sumbernya dibaca dari berkas
  // ini, TIDAK ditulis mati di sini. Menambah lembar peta cukup menaruh berkasnya di
  // 08_Aset/peta_bencana lalu menjalankan build_situs_sidakeco.py, sama seperti menambah
  // RW cukup menambah baris di Sheet.
  bencana: 'data/peta-bencana.json',
  // Peta kerentanan wilayah berbasis SIDIK. Angka tabelnya berasal dari berkas hasil
  // build_sidik.py, bukan dari Google Sheets, sebab SIDIK adalah survei terpisah.
  kerentanan: 'data/peta-kerentanan.json',
  batas: 'data/peta-batas-rw.json'
};

// Kolom yang mutlak harus ada. Kalau salah satu hilang, situs berhenti dengan pesan jelas.
var KOLOM_WAJIB = ['kode_kk', 'rw', 'gelombang_kkn', 'pekerjaan_kk', 'pendidikan_kk',
                   'daya_listrik', 'penghasilan_bulanan', 'jumlah_anggota', 'zona_ekonomi'];

var ZONA = ['Zona Ekonomi Rendah', 'Zona Ekonomi Menengah', 'Zona Ekonomi Tinggi'];

var negara = { baris: [], kolom: [], rubrik: null, rw: [], sumber: 'langsung', info: null,
               rute: null, bencana: null, kerentanan: null, batas: null };

// ---------------------------------------------------------------- alat

function el(id) { return document.getElementById(id); }

function aman(t) {
  return String(t == null ? '' : t)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function angkaID(n) {
  return Number(n).toLocaleString('id-ID');
}

function alamatCSV(gid) {
  return 'https://docs.google.com/spreadsheets/d/e/' + KONFIG.dokumen +
         '/pub?gid=' + gid + '&single=true&output=csv';
}

/** Pembaca CSV yang menghormati tanda kutip, karena isian bebas bisa memuat koma. */
function bacaCSV(teks) {
  var baris = [], medan = '', deret = [], kutip = false, i, c;
  teks = String(teks).replace(/^﻿/, '');
  for (i = 0; i < teks.length; i++) {
    c = teks[i];
    if (kutip) {
      if (c === '"' && teks[i + 1] === '"') { medan += '"'; i++; }
      else if (c === '"') kutip = false;
      else medan += c;
    } else if (c === '"') kutip = true;
    else if (c === ',') { deret.push(medan); medan = ''; }
    else if (c === '\n') { deret.push(medan); baris.push(deret); deret = []; medan = ''; }
    else if (c !== '\r') medan += c;
  }
  if (medan !== '' || deret.length) { deret.push(medan); baris.push(deret); }
  return baris;
}

/** Ubah CSV jadi daftar objek berkunci nama kolom. Baris tanpa kode_kk dibuang. */
function keObjek(teks) {
  var baris = bacaCSV(teks);
  if (!baris.length) return { kolom: [], data: [] };
  var kolom = baris[0].map(function (k) { return String(k).trim(); });
  var data = [];
  for (var n = 1; n < baris.length; n++) {
    var o = {}, kosong = true;
    for (var k = 0; k < kolom.length; k++) {
      var v = (baris[n][k] || '').trim();
      o[kolom[k]] = v;
      if (v !== '') kosong = false;
    }
    if (!kosong) data.push(o);
  }
  return { kolom: kolom, data: data };
}

// ---------------------------------------------------------------- pengambilan

function ambilDenganBatasWaktu(url) {
  if (typeof AbortController === 'undefined') return fetch(url);
  var kendali = new AbortController();
  var jam = setTimeout(function () { kendali.abort(); }, KONFIG.batasWaktuMs);
  return fetch(url, { signal: kendali.signal }).then(function (r) {
    clearTimeout(jam); return r;
  }, function (e) { clearTimeout(jam); throw e; });
}

/**
 * Coba ambil data langsung dari Sheet. Kalau gagal karena apa pun, pakai salinan
 * cadangan yang tersimpan di dalam situs, lalu beri tahu pengunjung secara terbuka.
 */
function ambil(gid, berkasCadangan) {
  return ambilDenganBatasWaktu(alamatCSV(gid)).then(function (r) {
    if (!r.ok) throw new Error('Google membalas HTTP ' + r.status);
    return r.text();
  }).then(function (teks) {
    return { teks: teks, sumber: 'langsung' };
  }).catch(function (e) {
    return fetch(berkasCadangan).then(function (r) {
      if (!r.ok) throw new Error('salinan cadangan juga tidak terbaca');
      return r.text();
    }).then(function (teks) {
      return { teks: teks, sumber: 'cadangan', sebab: e.message || String(e) };
    });
  });
}

/**
 * Ambil berkas JSON pelengkap yang ada di dalam situs sendiri.
 *
 * Kegagalannya sengaja TIDAK dilempar: berkas seperti daftar peta bencana bersifat
 * pelengkap, dan hilangnya tidak boleh menjatuhkan seluruh situs jadi halaman galat.
 * Yang terjadi cukup menunya tidak muncul, dan halamannya menjelaskan sendiri.
 */
function ambilJSON(berkas) {
  return fetch(berkas)
    .then(function (r) { return r.ok ? r.json() : null; })
    .catch(function () { return null; });
}

// ---------------------------------------------------------------- rubrik

/**
 * Baca lembar Rubrik jadi empat blok A sampai D, dikenali dari awalan judulnya.
 * Dicari berdasarkan judul, BUKAN nomor baris, supaya menambah atau menggeser baris
 * di Sheet tidak merusak apa pun.
 */
function bacaRubrik(teks) {
  var blok = {}, kini = null;
  bacaCSV(teks).forEach(function (r) {
    var kiri = (r[0] || '').trim(), kanan = (r[1] || '').trim();
    if (/^[A-D]\. /.test(kiri)) { kini = kiri.charAt(0); blok[kini] = {}; return; }
    var n = Number(kanan);
    if (kini && kiri && kanan !== '' && isFinite(n)) blok[kini][kiri] = n;
  });
  return blok;
}

// ---------------------------------------------------------------- penjaga

function periksaData(kolom, data, rubrik) {
  var masalah = [];

  KOLOM_WAJIB.forEach(function (k) {
    if (kolom.indexOf(k) === -1) {
      masalah.push('Kolom <code>' + aman(k) + '</code> tidak ada di lembar Data. ' +
                   'Kemungkinan namanya diubah atau kolomnya terhapus.');
    }
  });

  ['A', 'B', 'C', 'D'].forEach(function (b) {
    if (!rubrik[b] || !Object.keys(rubrik[b]).length) {
      masalah.push('Blok <code>' + b + '</code> tidak ditemukan di lembar Rubrik. ' +
                   'Judul bloknya harus diawali "' + b + '. ".');
    }
  });

  if (rubrik.D) {
    ['Batas atas Zona Rendah', 'Batas atas Zona Menengah'].forEach(function (k) {
      if (typeof rubrik.D[k] !== 'number') {
        masalah.push('Ambang <code>' + aman(k) + '</code> tidak terbaca di blok D lembar Rubrik.');
      }
    });
  }

  if (!data.length) masalah.push('Lembar Data tidak berisi satu baris pun.');

  data.forEach(function (d) {
    if (!/^\d{3}$/.test(d.rw)) {
      masalah.push('Baris <code>' + aman(d.kode_kk || '(tanpa kode)') + '</code> punya kolom ' +
                   'rw berisi <code>' + aman(d.rw) + '</code>, seharusnya 3 digit seperti 003.');
    }
  });

  // cukup laporkan beberapa contoh, jangan membanjiri layar
  return masalah.slice(0, 8);
}

// ---------------------------------------------------------------- skor

/**
 * Hitung skor dan zona dari lembar Rubrik.
 *
 * WAJIB dihitung di sini, tidak boleh mengandalkan kolom zona_ekonomi yang tersimpan:
 * skrip Google Form tidak mengisi kolom itu, sehingga setiap baris baru dari gelombang
 * berikutnya akan berzona kosong. Kolom tersimpan hanya dipakai sebagai pembanding.
 */
function beriZona(data, rubrik) {
  var bawah = rubrik.D['Batas atas Zona Rendah'];
  var atas = rubrik.D['Batas atas Zona Menengah'];
  var takDikenal = {}, beda = [];

  data.forEach(function (d) {
    d._skor = null; d._zona = '';
    if (!d.daya_listrik) return;          // RW tanpa daya listrik tidak diberi zona (K17)

    var bagian = [[rubrik.A, d.pekerjaan_kk, 'pekerjaan'],
                  [rubrik.B, d.pendidikan_kk, 'pendidikan'],
                  [rubrik.C, d.daya_listrik, 'daya listrik']];
    var total = 0, gagal = false;
    bagian.forEach(function (b) {
      if (gagal) return;
      var v = b[0][b[1]];
      if (typeof v !== 'number') {
        takDikenal[b[2] + ': ' + b[1]] = true;
        gagal = true;
        return;
      }
      total += v;
    });
    if (gagal) return;

    d._skor = total;
    d._zona = total <= bawah ? ZONA[0] : (total <= atas ? ZONA[1] : ZONA[2]);
    if (d.zona_ekonomi && d.zona_ekonomi !== d._zona) {
      beda.push(d.kode_kk + ': tersimpan ' + d.zona_ekonomi + ', terhitung ' + d._zona);
    }
  });

  return { takDikenal: Object.keys(takDikenal), beda: beda };
}

// ---------------------------------------------------------------- tampilan

function tampilkanGalat(judul, pesan, rincian) {
  el('memuat').hidden = true;
  el('halaman').hidden = true;
  el('galat-judul').textContent = judul;
  el('galat-pesan').textContent = pesan;
  el('galat-rinci').innerHTML = (rincian && rincian.length)
    ? '<ul><li>' + rincian.join('</li><li>') + '</li></ul>' : '';
  el('galat').hidden = false;
}

function pitaCadangan(sebab) {
  var pita = el('pita-cadangan');
  var tanggal = (negara.info && negara.info.diambil) ? negara.info.diambil : 'tanggal tidak tercatat';
  pita.textContent = 'Data langsung dari Google Sheets sedang tidak terjangkau, jadi yang '
    + 'ditampilkan adalah salinan per ' + tanggal + '. Angkanya mungkin belum yang terbaru.';
  pita.hidden = false;
  el('kaki-sumber').textContent = 'Sumber data: salinan cadangan per ' + tanggal
    + ' (' + sebab + ').';
}

/** Satu butir menu, dipakai baik untuk menu utama maupun sub-menu. */
function butirMenu(m, halamanKini) {
  var aktif = (m.kunci === halamanKini) ? ' aria-current="page"' : '';
  return '<a href="#/' + m.kunci + '"' + aktif + '>' + aman(m.judul) + '</a>';
}

function susunMenu(halamanKini) {
  var menu = [{ kunci: '', judul: 'Beranda' }];

  // Tiap RW dikelompokkan di bawah satu induk, BUKAN sejajar di bilah menu. Kelurahan
  // Lompoe punya 10 RW dan satu gelombang KKN mendata satu RW, jadi daftarnya tumbuh
  // terus. Sepuluh butir sejajar akan meluber dan mendorong menu lain keluar layar.
  if (negara.rw.length) {
    menu.push({
      kunci: 'rw',
      judul: 'Data RW',
      anak: negara.rw.map(function (r) {
        return { kunci: 'rw/' + r, judul: 'RW ' + r };
      })
    });
  }
  // Kedua peta wilayah dikelompokkan di bawah satu induk. Anaknya hanya dimasukkan bila
  // bahannya benar-benar ada, sehingga induk tidak pernah berisi menu yang menuju halaman
  // kosong. Halaman cakupan sampah selalu ada karena berkasnya lokal.
  var petaWilayah = [{ kunci: 'sampah', judul: 'Cakupan Layanan Sampah' }];
  if (negara.kerentanan && negara.kerentanan.rw && negara.kerentanan.rw.length) {
    petaWilayah.push({ kunci: 'kerentanan', judul: 'Kerentanan Wilayah' });
  }
  if (negara.batas && negara.batas.gambar) {
    petaWilayah.push({ kunci: 'batas-rw', judul: 'Batas RW' });
  }
  menu.push({ kunci: 'peta', judul: 'Peta Wilayah', anak: petaWilayah });

  // Sub-menunya terbentuk dari daftar peta, bukan diketik satu per satu. Menambah lembar
  // peta tidak menuntut perubahan kode apa pun. Kalau manifesnya gagal dimuat, menunya
  // tidak muncul sama sekali, bukan muncul sebagai menu kosong yang menyesatkan.
  if (negara.bencana && negara.bencana.peta && negara.bencana.peta.length) {
    menu.push({
      kunci: 'bencana',
      judul: 'Peta Risiko Bencana',
      anak: negara.bencana.peta.map(function (p) {
        return { kunci: 'bencana/' + p.slug, judul: p.menu };
      })
    });
  }

  menu.push({ kunci: 'metodologi', judul: 'Metodologi' });

  el('daftar-menu').innerHTML = menu.map(function (m) {
    if (!m.anak) return '<li>' + butirMenu(m, halamanKini) + '</li>';

    // Induk ditandai sedang dibuka bila halaman kini adalah induknya sendiri ATAU salah
    // satu anaknya, supaya pengunjung tidak kehilangan jejak posisinya di sub-halaman.
    //
    // Keanggotaan diperiksa dari daftar anaknya, BUKAN dari awalan alamat. Anak tidak
    // selalu beralamat di bawah induknya: halaman cakupan sampah tetap di #/sampah supaya
    // tautan yang mungkin sudah dirujuk di modul dan tangkapan layar tidak berubah.
    var diDalam = halamanKini === m.kunci || m.anak.some(function (a) {
      return a.kunci === halamanKini || halamanKini.indexOf(a.kunci + '/') === 0;
    });
    var idSub = 'sub-' + m.kunci.replace(/[^a-z0-9]+/gi, '-');

    // Daftar turun dibuka lewat TOMBOL, bukan lewat sorotan tetikus. Versi pertama memakai
    // :hover dan :focus-within, dan itu keliru: pada layar sentuh serta sebagian trackpad,
    // keadaan hover menempel setelah diketuk sehingga daftarnya tidak mau menutup dan
    // menutupi isi halaman. Tombol punya keadaan yang jelas dan bisa ditutup kembali.
    return '<li class="punya-anak' + (diDalam ? ' di-dalam' : '') + '">'
      + '<span class="induk">'
      + butirMenu(m, halamanKini)
      + '<button class="buka-sub" type="button" aria-expanded="false" '
      + 'aria-controls="' + idSub + '" data-sub="1">'
      + '<span class="sr">Tampilkan daftar ' + aman(m.judul) + '</span></button>'
      + '</span>'
      + '<ul class="sub-menu" id="' + idSub + '">'
      + m.anak.map(function (a) { return '<li>' + butirMenu(a, halamanKini) + '</li>'; }).join('')
      + '</ul></li>';
  }).join('');
}

/** Tutup semua daftar turun. Dipanggil tiap pindah halaman, tekan Escape, atau klik di luar. */
function tutupSubMenu() {
  var daftar = el('daftar-menu').querySelectorAll('li.punya-anak.buka');
  for (var i = 0; i < daftar.length; i++) {
    daftar[i].classList.remove('buka');
    var t = daftar[i].querySelector('.buka-sub');
    if (t) t.setAttribute('aria-expanded', 'false');
  }
}

function hitungPer(data, kolom) {
  var h = {};
  data.forEach(function (d) { var v = d[kolom] || '(kosong)'; h[v] = (h[v] || 0) + 1; });
  return h;
}

/**
 * Kartu ringkas tiap RW. Dipakai bersama oleh beranda dan halaman Data RW, supaya
 * keduanya mustahil menampilkan angka yang berbeda untuk hal yang sama.
 */
function kartuTiapRW() {
  return negara.rw.map(function (r) {
    var isi = negara.baris.filter(function (x) { return x.rw === r; });
    var berzona = isi.filter(function (x) { return x._zona; }).length;
    var gel = Object.keys(hitungPer(isi, 'gelombang_kkn')).sort().join(', ');
    return '<div class="kartu">'
      + '<span class="kartu-angka">' + angkaID(isi.length) + '</span>'
      + '<span class="kartu-label">kepala keluarga di RW ' + aman(r) + '</span>'
      + '<p style="margin:.6em 0 0;font-size:.88rem;color:var(--teks-lembut)">'
      + 'Didata gelombang ' + aman(gel) + (berzona ? '' : ', ditampilkan tanpa zona ekonomi')
      + '</p>'
      + '<p style="margin:.5em 0 0"><a href="#/rw/' + aman(r) + '">Lihat data RW ' + aman(r)
      + '</a></p></div>';
  }).join('');
}

/** Halaman induk Data RW, berisi daftar seluruh RW yang sudah terdata. */
function halamanDaftarRW() {
  if (!negara.rw.length) {
    return '<h1>Data RW</h1><div class="catatan"><p>Belum ada RW yang terdata.</p></div>';
  }
  var jiwa = negara.baris.reduce(function (a, x) {
    return a + (Number(x.jumlah_anggota) || 0);
  }, 0);
  var total = KONFIG.jumlahRWKelurahan;
  var maju = Math.min(100, 100 * negara.rw.length / total);

  return '<h1>Data RW</h1>'
    + '<div class="sambutan">'
    + '<p>Pendataan dilakukan bertahap, <strong>satu gelombang KKN mendata satu RW</strong>, '
    + 'lalu diwariskan ke gelombang berikutnya. Halaman ini memuat seluruh RW yang datanya '
    + 'sudah masuk. Pilih salah satu untuk melihat rincian rumah tangganya.</p>'
    + '</div>'

    + '<div class="kartu-baris">'
    + '<div class="kartu"><span class="kartu-angka">' + angkaID(negara.rw.length) + '</span>'
    + '<span class="kartu-label">RW sudah terdata</span></div>'
    + '<div class="kartu"><span class="kartu-angka">' + angkaID(negara.baris.length)
    + '</span><span class="kartu-label">kepala keluarga</span></div>'
    + '<div class="kartu"><span class="kartu-angka">' + angkaID(jiwa) + '</span>'
    + '<span class="kartu-label">jiwa tercatat</span></div>'
    + '</div>'

    + '<div class="jalan">'
    + '<div class="jalan-lajur"><div class="jalan-maju" style="--lebar:' + maju.toFixed(1)
    + '%"></div></div>'
    + '<div class="jalan-ket"><span><strong>' + angkaID(negara.rw.length) + ' dari ' + total
    + ' RW</strong> sudah terdata</span><span>' + maju.toFixed(0) + '%</span></div>'
    + '</div>'

    + '<div class="kartu-baris">' + kartuTiapRW() + '</div>'

    + '<div class="catatan"><p><strong>Kenapa sebagian RW tidak punya zona ekonomi.</strong> '
    + 'Zona dihitung dari pekerjaan, pendidikan, dan daya listrik. RW yang instrumen '
    + 'pendataannya belum menanyakan daya listrik ditampilkan apa adanya tanpa zona. '
    + 'Rinciannya ada di <a href="#/metodologi">halaman Metodologi</a>.</p></div>';
}

function beranda() {
  var d = negara.baris;
  var jiwa = d.reduce(function (a, x) { return a + (Number(x.jumlah_anggota) || 0); }, 0);
  var gelombang = Object.keys(hitungPer(d, 'gelombang_kkn')).sort();
  var total = KONFIG.jumlahRWKelurahan;
  var maju = Math.min(100, 100 * negara.rw.length / total);

  var kartuRW = kartuTiapRW();

  return '<div class="sambutan">'
    + '<h1>Selamat datang di SIDAK-EcoGreen Kelurahan Lompoe</h1>'
    + '<p>SIDAK-EcoGreen adalah pendataan kondisi sosial ekonomi rumah tangga beserta '
    + 'cakupan layanan jemput sampah di Kelurahan Lompoe, Kecamatan Bacukiki, Kota Parepare. '
    + 'Datanya dikumpulkan langsung dari rumah ke rumah oleh mahasiswa KKN Universitas '
    + 'Hasanuddin bersama pemerintah kelurahan.</p>'
    // Nama ini masih baru bagi warga, jadi artinya dijelaskan sekali di beranda alih-alih
    // dibiarkan jadi singkatan yang tidak berarti apa-apa.
    + '<p><strong>Eco</strong> menunjuk kondisi ekonomi rumah tangga yang mulai didata sejak '
    + 'gelombang sebelumnya, <strong>Green</strong> menunjuk sisi lingkungan yang '
    + 'ditambahkan berupa cakupan layanan sampah dan peta risiko bencana.</p>'
    + '<p>Tujuannya sederhana: <strong>menyediakan gambaran yang bisa dipakai mengambil '
    + 'keputusan</strong>, terutama untuk penataan layanan persampahan dan penyaluran bantuan, '
    + 'tanpa perlu menerka-nerka kondisi warga.</p>'
    + '</div>'

    + '<div class="kartu-baris">'
    + '<div class="kartu"><span class="kartu-angka">' + angkaID(negara.rw.length) + '</span>'
    + '<span class="kartu-label">RW sudah terdata</span></div>'
    + '<div class="kartu"><span class="kartu-angka">' + angkaID(d.length) + '</span>'
    + '<span class="kartu-label">kepala keluarga</span></div>'
    + '<div class="kartu"><span class="kartu-angka">' + angkaID(jiwa) + '</span>'
    + '<span class="kartu-label">jiwa tercatat</span></div>'
    + '<div class="kartu"><span class="kartu-angka">' + aman(gelombang.join(', ')) + '</span>'
    + '<span class="kartu-label">gelombang KKN pendata</span></div>'
    + '</div>'

    + '<div class="jalan">'
    + '<h2 style="margin-top:0">Peta jalan pendataan</h2>'
    + '<p>Mendata seluruh kelurahan sekaligus tidak realistis bagi satu tim KKN. Karena itu '
    + 'disepakati bersama pemerintah kelurahan: <strong>satu gelombang KKN mendata satu '
    + 'RW</strong>, lalu diwariskan ke gelombang berikutnya.</p>'
    + '<div class="jalan-lajur"><div class="jalan-maju" style="--lebar:' + maju.toFixed(1)
    + '%"></div></div>'
    + '<div class="jalan-ket"><span><strong>' + angkaID(negara.rw.length) + ' dari ' + total
    + ' RW</strong> sudah terdata</span><span>' + maju.toFixed(0) + '%</span></div>'
    + '</div>'

    + '<h2>Cara sistem ini bekerja</h2>'
    + '<p>Dirancang supaya tetap jalan walau tidak ada yang paham teknis di tim berikutnya.</p>'
    + '<div class="langkah">'
    + '<div><h3>Mendata</h3><p>Tim KKN mendatangi rumah warga dan mengisi formulir digital '
    + 'yang pertanyaannya sudah dikunci, sehingga jawabannya seragam antar gelombang.</p></div>'
    + '<div><h3>Tersimpan</h3><p>Jawaban langsung masuk ke basis data milik kelurahan. '
    + 'Nama dan NIK disimpan terpisah dan tidak pernah ikut ditampilkan.</p></div>'
    + '<div><h3>Tampil sendiri</h3><p>Halaman ini membaca basis data itu setiap kali dibuka. '
    + 'Menambah RW baru cukup dengan mendata, tanpa perlu mengubah situsnya.</p></div>'
    + '</div>'

    + '<h2>Rukun warga yang sudah terdata</h2>'
    + '<div class="kartu-baris">' + kartuRW + '</div>'

    + '<div class="catatan"><p><strong>Kenapa sebagian RW tidak punya zona ekonomi.</strong> '
    + 'Zona dihitung dari pekerjaan, pendidikan, dan daya listrik. RW yang instrumen '
    + 'pendataannya belum menanyakan daya listrik ditampilkan apa adanya tanpa zona. '
    + 'Itu bukan berarti datanya cacat, melainkan pertanyaannya memang berbeda. '
    + 'Rinciannya ada di <a href="#/metodologi">halaman Metodologi</a>.</p></div>';
}

/** Ubah satu blok rubrik jadi tabel, dikelompokkan menurut skornya. */
function tabelRubrik(blok, judulKiri) {
  var perSkor = {};
  Object.keys(blok).forEach(function (k) {
    (perSkor[blok[k]] = perSkor[blok[k]] || []).push(k);
  });
  var skor = Object.keys(perSkor).sort(function (a, b) { return b - a; });
  return '<div class="gulung"><table><thead><tr><th>' + aman(judulKiri) + '</th>'
    + '<th class="angka">Skor</th></tr></thead><tbody>'
    + skor.map(function (s) {
        return '<tr><td>' + perSkor[s].map(aman).join(', ') + '</td>'
          + '<td class="angka">' + aman(s) + '</td></tr>';
      }).join('')
    + '</tbody></table></div>';
}

/** Matriks terbuka: variabel mana ditanyakan di RW mana. Seluruhnya dihitung dari data. */
function matriksInstrumen() {
  var semua = TABEL.concat(BANSOS.map(function (b) { return { kolom: b[0], judul: b[1] }; }));
  var beda = 0;
  var baris = semua.map(function (spek) {
    var sel = negara.rw.map(function (r) {
      var ada = negara.baris.some(function (d) {
        return d.rw === r && (d[spek.kolom] || '') !== '';
      });
      return { r: r, ada: ada };
    });
    if (sel.some(function (x) { return x.ada; }) && sel.some(function (x) { return !x.ada; })) beda++;
    return '<tr><td>' + aman(spek.judul) + '</td>'
      + sel.map(function (x) {
          return x.ada ? '<td class="ada" title="ditanyakan">ada</td>'
                       : '<td class="tidak" title="tidak ditanyakan">tidak</td>';
        }).join('') + '</tr>';
  }).join('');

  return '<p>Dari ' + semua.length + ' variabel yang ditampilkan situs ini, <strong>'
    + beda + ' di antaranya tidak ditanyakan secara seragam</strong> di semua RW. '
    + 'Tabel ini dihitung langsung dari datanya, bukan diketik tangan, jadi selalu jujur.</p>'
    + '<div class="gulung"><table class="matriks"><thead><tr><th>Variabel</th>'
    + negara.rw.map(function (r) { return '<th class="rw">RW ' + aman(r) + '</th>'; }).join('')
    + '</tr></thead><tbody>' + baris + '</tbody></table></div>';
}

function halamanMetodologi() {
  var r = negara.rubrik;
  var bawah = r.D['Batas atas Zona Rendah'], atas = r.D['Batas atas Zona Menengah'];
  var nilai = [].concat.apply([], ['A', 'B', 'C'].map(function (b) {
    return Object.keys(r[b]).map(function (k) { return r[b][k]; });
  }));
  var min = Math.min.apply(null, nilai) * 3, maks = Math.max.apply(null, nilai) * 3;

  // contoh perhitungan memakai satu baris nyata, bukan angka karangan
  var c = negara.baris.filter(function (d) { return d._zona; })[0];
  var contoh = '';
  if (c) {
    contoh = '<h3>Contoh perhitungan</h3>'
      + '<p>Memakai satu rumah tangga yang benar-benar ada di data, kode <code>'
      + aman(c.kode_kk) + '</code>.</p>'
      + '<div class="gulung"><table><thead><tr><th>Variabel</th><th>Jawaban</th>'
      + '<th class="angka">Skor</th></tr></thead><tbody>'
      + '<tr><td>Pekerjaan</td><td>' + aman(c.pekerjaan_kk) + '</td><td class="angka">'
      + r.A[c.pekerjaan_kk] + '</td></tr>'
      + '<tr><td>Pendidikan</td><td>' + aman(c.pendidikan_kk) + '</td><td class="angka">'
      + r.B[c.pendidikan_kk] + '</td></tr>'
      + '<tr><td>Daya listrik</td><td>' + aman(c.daya_listrik) + '</td><td class="angka">'
      + r.C[c.daya_listrik] + '</td></tr>'
      + '<tr><td><strong>Jumlah</strong></td><td></td><td class="angka"><strong>'
      + c._skor + '</strong></td></tr></tbody></table></div>'
      + '<p>Skor ' + c._skor + ' masuk rentang <strong>'
      + aman(c._zona.replace('Zona Ekonomi ', '')) + '</strong>.</p>';
  }

  var sumber = negara.rw.map(function (kode) {
    var isi = negara.baris.filter(function (d) { return d.rw === kode; });
    var berzona = isi.filter(function (d) { return d._zona; }).length;
    return '<tr><td>RW ' + aman(kode) + '</td>'
      + '<td class="angka">' + angkaID(isi.length) + '</td>'
      + '<td>' + aman(Object.keys(hitungPer(isi, 'gelombang_kkn')).sort().join(', ')) + '</td>'
      + '<td>' + (berzona ? 'Ya' : 'Tidak, daya listrik tidak ditanyakan') + '</td></tr>';
  }).join('');

  return '<h1>Metodologi</h1>'
    + '<p>Halaman ini menjelaskan asal-usul setiap angka di situs ini. Rubrik yang ditampilkan '
    + 'di bawah <strong>dibaca langsung dari basis data yang sama</strong> dengan yang dipakai '
    + 'menghitung, sehingga mustahil berbeda dengan angka yang tampil di halaman RW.</p>'

    + '<h2>Zona ekonomi</h2>'
    + '<p>Zona menggambarkan kondisi ekonomi rumah tangga secara ringkas, disusun dari tiga '
    + 'variabel yang seluruhnya berupa data aktual hasil wawancara. Variabel pendapatan '
    + '<strong>tidak dipakai</strong> karena tidak ditanyakan pada seluruh RW, dan '
    + 'menurunkannya dari variabel lain akan menghasilkan angka yang tidak dapat '
    + 'dipertanggungjawabkan.</p>'
    + '<div class="rumus"><code>Skor total = Pekerjaan + Pendidikan + Daya listrik</code><br>'
    + 'Rentang ' + min + ' sampai ' + maks + '. Ambang: sampai ' + bawah + ' berarti Rendah, '
    + (bawah + 1) + ' sampai ' + atas + ' Menengah, di atas ' + atas + ' Tinggi.</div>'

    + '<h3>Skor pekerjaan</h3>' + tabelRubrik(r.A, 'Kategori pekerjaan')
    + '<h3>Skor pendidikan</h3>' + tabelRubrik(r.B, 'Pendidikan terakhir')
    + '<h3>Skor daya listrik</h3>' + tabelRubrik(r.C, 'Daya terpasang')
    + contoh

    + '<h2>Sumber data tiap RW</h2>'
    + '<div class="gulung"><table><thead><tr><th>Wilayah</th>'
    + '<th class="angka">Rumah tangga</th><th>Gelombang pendata</th><th>Diberi zona</th>'
    + '</tr></thead><tbody>' + sumber + '</tbody></table></div>'

    + '<h2>Perbedaan instrumen antar RW</h2>'
    + matriksInstrumen()
    + '<div class="catatan"><p><strong>Ini keterbatasan yang disampaikan terbuka, bukan '
    + 'kesalahan yang disembunyikan.</strong> Setiap gelombang KKN sebelumnya menyusun '
    + 'kuesionernya sendiri, sehingga sebagian pertanyaan berbeda. Data yang tidak pernah '
    + 'ditanyakan dibiarkan kosong, <strong>tidak diisi angka nol</strong>, karena nol berarti '
    + 'sudah ditanya dan jawabannya nol. Mulai gelombang yang memakai formulir terkunci, '
    + 'seluruh RW akan ditanyai hal yang sama.</p></div>'

    + '<h2>Perlindungan data warga</h2>'
    + '<p>Nama, nomor induk kependudukan, nomor kartu keluarga, dan alamat <strong>tidak '
    + 'pernah dikirim ke halaman ini</strong>. Keempatnya berhenti di basis data internal '
    + 'milik pemerintah kelurahan. Yang ditampilkan hanya angka gabungan dan kode rumah '
    + 'tangga yang tidak dapat ditelusuri ke orang tertentu.</p>'

    + '<h2>Pemutakhiran</h2>'
    + '<p>Halaman ini membaca basis data setiap kali dibuka, jadi angkanya mengikuti data '
    + 'terakhir yang dimasukkan petugas. Bila basis data sedang tidak dapat dijangkau, situs '
    + 'menampilkan salinan terakhir beserta keterangan tanggalnya di bagian atas halaman.</p>';
}

/* Daftar tabel yang MUNGKIN tampil. Yang benar-benar tampil ditentukan datanya sendiri:
   kolom yang kosong seluruhnya untuk satu RW dilewati begitu saja. Dengan begitu RW 001
   menampilkan penghasilan tanpa daya listrik, RW 003 sebaliknya, dan RW baru yang mengisi
   keduanya menampilkan dua-duanya. Semuanya tanpa menyentuh kode. */
var TABEL = [
  { kolom: 'pekerjaan_kk', judul: 'Pekerjaan kepala keluarga', blok: 'A' },
  { kolom: 'pendidikan_kk', judul: 'Pendidikan terakhir kepala keluarga', blok: 'B' },
  { kolom: 'penghasilan_bulanan', judul: 'Penghasilan rumah tangga per bulan',
    urut: ['Tidak berpenghasilan', 'Rp0 - Rp1.000.000', 'Rp1.000.001 - Rp3.000.000',
           'Di atas Rp3.000.000'] },
  { kolom: 'daya_listrik', judul: 'Daya listrik terpasang', blok: 'C' },
  { kolom: 'status_bansos', judul: 'Status penerimaan bantuan sosial',
    urut: ['Tidak Ada', 'Penerima', 'Double Assistance'] },
  { kolom: 'status_tempat_tinggal', judul: 'Status tempat tinggal' },
  { kolom: 'kelayakan_rumah', judul: 'Kelayakan bangunan rumah', urut: ['Layak', 'Tidak layak'] },
  { kolom: 'kelayakan_toilet', judul: 'Kelayakan jamban', urut: ['Layak', 'Tidak layak'] },
  { kolom: 'sanitasi_rumah_tangga', judul: 'Kondisi sanitasi rumah tangga',
    urut: ['Layak', 'Cukup layak', 'Kurang layak', 'Tidak layak', 'Tidak ada'] },
  { kolom: 'sumber_air', judul: 'Sumber air bersih utama' },
  { kolom: 'akses_air_bersih', judul: 'Akses air bersih', urut: ['Ya', 'Tidak'] },
  { kolom: 'status_imb', judul: 'Kepemilikan IMB atau PBG', urut: ['Ada', 'Tidak ada'] },
  { kolom: 'jenis_kelamin_kk', judul: 'Jenis kelamin kepala keluarga' },
  { kolom: 'status_pernikahan_kk', judul: 'Status pernikahan kepala keluarga',
    urut: ['Belum kawin', 'Kawin', 'Cerai hidup', 'Cerai mati'] },
  { kolom: 'agama_kk', judul: 'Agama kepala keluarga' },
  { kolom: 'jumlah_anggota', judul: 'Jumlah anggota rumah tangga', angka: true }
];

var BANSOS = [
  ['bansos_pkh', 'PKH (Program Keluarga Harapan)'],
  ['bansos_bpnt', 'BPNT (Bantuan Pangan Non Tunai)'],
  ['bansos_rastra', 'RASTRA (Beras Sejahtera)'],
  ['bansos_cpp', 'CPP (Cadangan Pangan Pemerintah)'],
  ['bansos_bpjs_pbi', 'BPJS PBI (iuran dibayar pemerintah)']
];

function persenID(n, dari) {
  return dari ? (100 * n / dari).toFixed(1).replace('.', ',') + '%' : '0%';
}

function barisTabel(pasangan, dari, warnaKurang) {
  return pasangan.map(function (p) {
    var lebar = dari ? (100 * p[1] / dari) : 0;
    return '<tr><td>' + aman(p[0]) + '</td>'
      + '<td class="angka">' + angkaID(p[1]) + '</td>'
      + '<td class="angka">' + persenID(p[1], dari) + '</td>'
      + '<td class="bilah-sel"><span class="bilah' + (warnaKurang ? ' bilah-sedikit' : '')
      + '" style="--lebar:' + lebar.toFixed(1) + '%"></span></td></tr>';
  }).join('');
}

/** Susun satu tabel frekuensi. Mengembalikan string kosong bila kolomnya tidak terisi. */
function tabelFrekuensi(isi, spek) {
  var terisi = isi.filter(function (d) { return (d[spek.kolom] || '') !== ''; });
  if (!terisi.length) return '';

  var h = {};
  terisi.forEach(function (d) { var v = d[spek.kolom]; h[v] = (h[v] || 0) + 1; });

  var kunci = Object.keys(h);
  var urut;
  if (spek.blok && negara.rubrik[spek.blok]) {
    // urutan mengikuti lembar Rubrik, jadi merevisi rubrik ikut mengubah urutan tabel
    urut = Object.keys(negara.rubrik[spek.blok]);
  } else if (spek.urut) {
    urut = spek.urut;
  }
  var pasangan;
  if (urut) {
    pasangan = urut.filter(function (k) { return h[k]; }).map(function (k) { return [k, h[k]]; });
    kunci.filter(function (k) { return urut.indexOf(k) === -1; })
      .sort().forEach(function (k) { pasangan.push([k, h[k]]); });
  } else if (spek.angka) {
    pasangan = kunci.sort(function (a, b) { return Number(a) - Number(b); })
      .map(function (k) { return [k + ' orang', h[k]]; });
  } else {
    pasangan = kunci.sort(function (a, b) { return h[b] - h[a] || a.localeCompare(b); })
      .map(function (k) { return [k, h[k]]; });
  }

  var ket = terisi.length === isi.length
    ? 'Seluruh ' + angkaID(isi.length) + ' rumah tangga menjawab.'
    : 'Terisi ' + angkaID(terisi.length) + ' dari ' + angkaID(isi.length)
      + ' rumah tangga. Persentase dihitung dari yang terisi saja.';

  return '<div class="tabel-blok"><h3>' + aman(spek.judul) + '</h3>'
    + '<p class="tabel-ket">' + ket + '</p>'
    + '<div class="gulung"><table><thead><tr><th>' + aman(spek.judul) + '</th>'
    + '<th class="angka">Rumah tangga</th><th class="angka">Persen</th><th></th></tr></thead>'
    + '<tbody>' + barisTabel(pasangan, terisi.length) + '</tbody></table></div></div>';
}

function tabelBansos(isi) {
  var ada = BANSOS.filter(function (b) {
    return isi.some(function (d) { return (d[b[0]] || '') !== ''; });
  });
  if (!ada.length) return '';

  var pasangan = ada.map(function (b) {
    return [b[1], isi.filter(function (d) { return d[b[0]] === 'Ya'; }).length];
  });
  var belum = BANSOS.filter(function (b) { return ada.indexOf(b) === -1; });

  return '<div class="tabel-blok"><h3>Bantuan sosial yang diterima</h3>'
    + '<p class="tabel-ket">Satu rumah tangga dapat menerima lebih dari satu program, '
    + 'sehingga persentasenya tidak berjumlah 100 persen.'
    + (belum.length ? ' Program berikut tidak ditanyakan pada RW ini: '
        + aman(belum.map(function (b) { return b[1].split(' (')[0]; }).join(', ')) + '.' : '')
    + '</p>'
    + '<div class="gulung"><table><thead><tr><th>Program</th>'
    + '<th class="angka">Penerima</th><th class="angka">Persen</th><th></th></tr></thead>'
    + '<tbody>' + barisTabel(pasangan, isi.length) + '</tbody></table></div></div>';
}

/** Daftar jujur: variabel apa yang ditanyakan pada RW ini, dan apa yang tidak. */
function kelengkapan(isi) {
  var semua = TABEL.concat(BANSOS.map(function (b) { return { kolom: b[0], judul: b[1] }; }));
  var butir = semua.map(function (spek) {
    var ada = isi.some(function (d) { return (d[spek.kolom] || '') !== ''; });
    return '<li><span class="tanda ' + (ada ? 'tanda-ada">v' : 'tanda-tidak">-') + '</span>'
      + '<span>' + aman(spek.judul) + (ada ? '' : ' <em>(tidak ditanyakan)</em>') + '</span></li>';
  }).join('');
  return '<h2>Kelengkapan variabel</h2>'
    + '<p>Instrumen pendataan berubah antar gelombang KKN, jadi tidak semua RW ditanyai hal '
    + 'yang sama. Daftar ini disajikan terbuka supaya perbandingan antar RW dilakukan dengan '
    + 'sadar, bukan sambil menduga.</p>'
    + '<ul class="kelengkapan">' + butir + '</ul>';
}

function halamanRW(kode) {
  var isi = negara.baris.filter(function (d) { return d.rw === kode; });
  if (!isi.length) return '<h1>RW ' + aman(kode) + '</h1><p>Belum ada data untuk RW ini.</p>';

  var jiwa = isi.reduce(function (a, x) { return a + (Number(x.jumlah_anggota) || 0); }, 0);
  var punyaJiwa = isi.filter(function (x) { return x.jumlah_anggota; }).length;
  var berzona = isi.filter(function (d) { return d._zona; });

  var kartu = '<div class="kartu"><span class="kartu-angka">' + angkaID(isi.length) + '</span>'
    + '<span class="kartu-label">kepala keluarga</span></div>';
  if (jiwa) {
    kartu += '<div class="kartu"><span class="kartu-angka">' + angkaID(jiwa) + '</span>'
      + '<span class="kartu-label">jiwa tercatat</span></div>'
      + '<div class="kartu"><span class="kartu-angka">'
      + (jiwa / punyaJiwa).toFixed(2).replace('.', ',') + '</span>'
      + '<span class="kartu-label">rata-rata jiwa per rumah tangga</span></div>';
  }
  kartu += '<div class="kartu"><span class="kartu-angka">'
    + aman(Object.keys(hitungPer(isi, 'gelombang_kkn')).sort().join(', '))
    + '</span><span class="kartu-label">gelombang KKN pendata</span></div>';

  var isiZona;
  if (berzona.length) {
    var h = hitungPer(berzona, '_zona');
    var pasangan = ZONA.map(function (z) { return [z.replace('Zona Ekonomi ', ''), h[z] || 0]; });
    isiZona = '<h2>Sebaran zona ekonomi</h2>'
      + '<p class="tabel-ket">Dihitung dari pekerjaan, pendidikan, dan daya listrik, '
      + 'memakai rubrik yang tersimpan di Google Sheets. Mengubah satu angka di rubrik '
      + 'langsung mengubah tabel ini.</p>'
      + '<div class="gulung"><table><thead><tr><th>Zona</th>'
      + '<th class="angka">Rumah tangga</th><th class="angka">Persen</th><th></th></tr></thead><tbody>'
      + pasangan.map(function (p, i) {
          var kls = ['rendah', 'menengah', 'tinggi'][i];
          var lebar = 100 * p[1] / berzona.length;
          return '<tr><td><span class="label label-' + kls + '">' + aman(p[0]) + '</span></td>'
            + '<td class="angka">' + angkaID(p[1]) + '</td>'
            + '<td class="angka">' + persenID(p[1], berzona.length) + '</td>'
            + '<td class="bilah-sel"><span class="bilah" style="--lebar:'
            + lebar.toFixed(1) + '%;background:var(--zona-' + kls + ')"></span></td></tr>';
        }).join('')
      + '</tbody></table></div>';
  } else {
    isiZona = '<div class="catatan"><p><strong>RW ini ditampilkan tanpa zona ekonomi.</strong> '
      + 'Instrumen pendataannya tidak menanyakan daya listrik, salah satu dari tiga variabel '
      + 'pembentuk zona. Menggantinya dengan variabel lain akan menghasilkan angka yang '
      + 'terlihat sebanding padahal tidak, jadi sengaja tidak dilakukan.</p></div>';
  }

  var tabel = TABEL.map(function (spek) { return tabelFrekuensi(isi, spek); }).join('')
    + tabelBansos(isi);

  return '<h1>RW ' + aman(kode) + '</h1>'
    + '<div class="kartu-baris">' + kartu + '</div>'
    + isiZona
    + '<h2>Gambaran rumah tangga</h2>'
    + '<p>Tabel di bawah hanya menampilkan variabel yang memang ditanyakan pada RW ini. '
    + 'Variabel yang tidak pernah ditanyakan tidak dimunculkan sebagai angka nol, karena '
    + 'nol berarti sudah ditanya dan jawabannya nol.</p>'
    + tabel
    + kelengkapan(isi);
}

/* Halaman cakupan layanan jemput sampah.
 *
 * Peta dan tabel rutenya berasal dari berkas lokal, bukan dari Google Sheets, karena data
 * rute memang belum masuk ke Sheet. Konsekuensinya halaman ini tetap tampil penuh walau
 * Sheets sedang tidak terjangkau.
 *
 * Warna legenda di halaman WAJIB sama dengan warna pada gambar peta. Peta yang dipakai
 * adalah peta GIS resmi bersumber Dinas Lingkungan Hidup Kota Parepare, dengan tiga tingkat
 * frekuensi. Bila petanya diganti dan legendanya berbeda, ubah tetapan WARNA di bawah,
 * jangan biarkan halaman menjelaskan warna yang tidak ada di gambarnya.
 */
function halamanSampah() {
  var c = KONFIG.cakupan;
  var r = negara.rute;

  // Warna mengikuti legenda peta persis. Kalau petanya diganti dan warnanya berbeda,
  // ubah di sini juga, jangan biarkan halaman menjelaskan warna yang tidak ada di gambar.
  var WARNA = { 'Setiap hari': '#7ac043', '2 hari sekali': '#f2e02e', '3 hari sekali': '#e8302a' };

  var kartu = '';
  if (r && r.per_frekuensi) {
    kartu = '<div class="kartu-baris">'
      + '<div class="kartu"><span class="kartu-angka">' + angkaID(r.jumlah) + '</span>'
      + '<span class="kartu-label">rute terdata</span></div>'
      + r.per_frekuensi.map(function (f) {
          return '<div class="kartu"><span class="kartu-angka">' + angkaID(f.jumlah)
            + '</span><span class="kartu-label">' + aman(f.label.toLowerCase())
            + '</span></div>';
        }).join('')
      + '</div>';
  }

  var legenda = '<h2>Cara membaca peta</h2><ul class="legenda">'
    + Object.keys(WARNA).map(function (k) {
        return '<li><span class="garis" style="background:' + WARNA[k] + '"></span>'
          + '<span>Rute pengangkutan <strong>' + aman(k.toLowerCase()) + '</strong></span></li>';
      }).join('')
    + '<li><span class="petak"></span><span>Kawasan perumahan yang dilewati angkutan '
    + 'sampah</span></li>'
    + '<li><span class="garis garis-putus"></span><span>Batas administrasi kelurahan</span>'
    + '</li></ul>';

  var tabel = '';
  if (r && r.rute && r.rute.length) {
    tabel = '<h2>Daftar rute</h2>'
      + '<p class="tabel-ket">Frekuensi di tabel ini memakai istilah yang sama dengan '
      + 'legenda peta.</p>'
      + '<div class="gulung"><table><thead><tr>'
      + '<th>Jalan atau kawasan</th><th>Penjemputan</th><th>Bentuk</th>'
      + '</tr></thead><tbody>'
      + r.rute.map(function (d) {
          var w = WARNA[d.legenda] || 'transparent';
          return '<tr><td>' + aman(d.jalan_cakupan) + '</td>'
            + '<td><span class="titik" style="background:' + w + '"></span>'
            + aman(d.legenda || d.frekuensi) + '</td>'
            + '<td>' + aman(d.tipe_cakupan) + '</td></tr>';
        }).join('')
      + '</tbody></table></div>';
  }

  var sumber = '';
  if (r && r.sumber && r.sumber.length) {
    sumber = '<p class="tabel-ket">Sumber peta: '
      + r.sumber.map(function (s) { return aman(s); }).join('; ') + '.</p>';
  }

  return '<h1>Cakupan Layanan Jemput Sampah</h1>'

    + '<div class="sambutan">'
    + '<p>Peta di bawah menunjukkan jangkauan layanan jemput sampah di Kelurahan Lompoe. '
    + 'Seluruh jalan di dalam batas kelurahan termasuk cakupan layanan; yang membedakan '
    + 'adalah seberapa sering sampah dijemput.</p>'
    + '</div>'

    + kartu

    + '<figure class="peta">'
    + '<a href="' + aman(c.petaPenuh) + '" target="_blank" rel="noopener">'
    + '<img src="' + aman(c.peta) + '" alt="Peta layanan angkutan sampah Kelurahan Lompoe '
    + 'berskala 1 banding 18.500. Garis hijau menandai rute yang diangkut setiap hari, '
    + 'kuning dua hari sekali, merah tiga hari sekali, dan petak kuning menandai kawasan '
    + 'perumahan yang dilewati angkutan sampah." loading="lazy"></a>'
    + '<figcaption>Peta Layanan Angkutan Sampah Kelurahan Lompoe, skala 1:18.500. '
    + 'Ketuk gambar untuk melihat versi besar, atau '
    + '<a href="' + aman(c.petaPenuh) + '" download>unduh petanya</a>.'
    + '</figcaption></figure>'

    + legenda

    + tabel
    + sumber

    + '<h2>Yang perlu diperhatikan</h2>'
    + '<div class="catatan">'
    + '<p>Peta ini menggambarkan <strong>rute pengangkutan</strong>, yaitu jalan yang '
    + 'dilalui kendaraan angkutan sampah beserta seberapa sering. Rumah yang tidak persis '
    + 'berada di garis rute umumnya tetap terlayani lewat titik kumpul terdekat.</p>'
    + '<p>Keadaan di lapangan dapat berubah, misalnya karena kendaraan sedang diperbaiki '
    + 'atau jalan tidak dapat dilalui. Peta menggambarkan jadwal yang seharusnya, bukan '
    + 'jaminan harian.</p>'
    + '</div>';
}

function desimal(n, digit) {
  return Number(n).toFixed(digit == null ? 2 : digit).replace('.', ',');
}

/* Halaman induk Peta Wilayah, berisi dua peta yang menjawab pertanyaan berbeda. */
function halamanPeta() {
  var punyaKerentanan = !!(negara.kerentanan && negara.kerentanan.rw
                           && negara.kerentanan.rw.length);

  var kartu = '<a class="kartu-peta" href="#/sampah">'
    + '<img src="' + aman(KONFIG.cakupan.peta) + '" alt="Pratinjau peta layanan angkutan '
    + 'sampah Kelurahan Lompoe" loading="lazy">'
    + '<span class="kartu-peta-judul">Cakupan Layanan Sampah</span>'
    + '<span class="kartu-peta-anak">Rute dan seberapa sering sampah dijemput</span></a>';

  if (punyaKerentanan) {
    var k = negara.kerentanan;
    kartu += '<a class="kartu-peta" href="#/kerentanan">'
      + '<img src="' + aman(k.gambar) + '" alt="Pratinjau peta kerentanan wilayah per RW" '
      + 'loading="lazy">'
      + '<span class="kartu-peta-judul">Kerentanan Wilayah</span>'
      + '<span class="kartu-peta-anak">Tingkat kerentanan iklim tiap RW</span></a>';
  }

  if (negara.batas && negara.batas.gambar) {
    kartu += '<a class="kartu-peta" href="#/batas-rw">'
      + '<img src="' + aman(negara.batas.gambar) + '" alt="Pratinjau peta batas RW '
      + 'Kelurahan Lompoe" loading="lazy">'
      + '<span class="kartu-peta-judul">Batas RW</span>'
      + '<span class="kartu-peta-anak">Pembagian wilayah kelurahan ke dalam RW</span></a>';
  }

  return '<h1>Peta Wilayah</h1>'
    + '<div class="sambutan">'
    + '<p>Dua peta berikut menjawab pertanyaan yang berbeda tentang Kelurahan Lompoe. '
    + '<strong>Peta cakupan layanan sampah</strong> menjawab di mana sampah dijemput dan '
    + 'seberapa sering. <strong>Peta kerentanan wilayah</strong> menjawab RW mana yang '
    + 'paling rentan terhadap dampak perubahan iklim.</p>'
    + '<p>Keduanya berdiri sendiri dan berasal dari sumber yang berbeda, jadi angkanya '
    + 'tidak dapat dijumlahkan. Yang berguna adalah membacanya berdampingan.</p>'
    + '</div>'
    + '<div class="petak-peta">' + kartu + '</div>';
}

/* Halaman peta batas RW. Dasar bagi seluruh peta lain, sebab batas inilah yang dipakai
 * memotong wilayah pada peta kerentanan maupun peta risiko bencana. */
function halamanBatasRW() {
  var b = negara.batas;
  if (!b || !b.gambar) {
    return '<h1>Batas RW</h1><div class="catatan"><p>Peta batas RW belum dapat dimuat. '
      + 'Berkas <code>data/peta-batas-rw.json</code> tidak terbaca.</p></div>';
  }

  var kurang = b.jumlah_rw_kelurahan - b.rw_di_legenda;

  return '<h1>' + aman(b.judul) + '</h1>'

    + '<div class="sambutan">'
    + '<p>Peta ini menunjukkan pembagian wilayah Kelurahan Lompoe ke dalam '
    + angkaID(b.jumlah_rw_kelurahan) + ' rukun warga. Batas inilah yang dipakai memotong '
    + 'wilayah pada peta kerentanan maupun peta risiko bencana, sehingga ketiganya dapat '
    + 'dibaca berdampingan tanpa perlu menerka wilayah mana yang sedang dibicarakan.</p>'
    + '</div>'

    + '<figure class="peta">'
    + '<a href="' + aman(b.unduh) + '" target="_blank" rel="noopener">'
    + '<img src="' + aman(b.gambar) + '" alt="' + aman(b.judul) + ', skala '
    + aman(b.skala) + '. Tiap RW diwarnai berbeda dan diberi label nomornya, di atas '
    + 'citra satelit." loading="lazy"></a>'
    + '<figcaption>' + aman(b.judul) + ', skala ' + aman(b.skala) + '. '
    + 'Ketuk gambar untuk melihat versi besar, atau '
    + '<a href="' + aman(b.unduh) + '" download>unduh petanya</a>.'
    + '</figcaption></figure>'

    + (kurang > 0
        ? '<div class="catatan"><p><strong>Satu kekurangan pada peta ini disampaikan '
          + 'terbuka.</strong> Legendanya hanya mencantumkan ' + angkaID(b.rw_di_legenda)
          + ' dari ' + angkaID(b.jumlah_rw_kelurahan) + ' RW, sedangkan wilayah dan label '
          + 'RW yang tidak tercantum itu tetap tergambar pada peta. Jadi petanya utuh, '
          + 'yang kurang hanya keterangan warnanya. Ini kekurangan pada berkas peta '
          + 'aslinya, dan sebaiknya diperbaiki pada pemutakhiran berikutnya.</p></div>'
        : '')

    + '<p class="tabel-ket">Skala peta ' + aman(b.skala) + '. Sumber: '
    + b.sumber.map(function (s) { return aman(s); }).join('; ') + '.</p>'

    + '<p><a href="#/peta">Lihat seluruh peta wilayah</a></p>';
}

/* Halaman peta kerentanan wilayah berbasis SIDIK.
 *
 * SIDIK adalah survei TERPISAH dari pendataan SIDAK-EcoGreen, dan itu wajib dinyatakan
 * terbuka di halaman ini. Satuan analisisnya RW, sedangkan 102 rumah tangga yang disurvei
 * berkedudukan sebagai sampel. Menyamakannya dengan zona ekonomi rumah tangga adalah
 * kekeliruan yang paling mahal di proyek ini, sebab keduanya beda sumber, beda satuan,
 * dan beda cara hitung.
 */
/**
 * Contoh RW yang peringkat V dan PI-nya paling jauh berbeda, DIHITUNG dari data.
 *
 * Sengaja tidak menyebut nomor RW secara tetap di dalam kode. Kalau angkanya kelak berubah,
 * kalimat ini ikut berubah sendiri alih-alih menjadi contoh yang diam-diam sudah salah.
 */
function contohSelisih() {
  var rw = negara.kerentanan.rw, pilih = null, jauh = -1;
  rw.forEach(function (d) {
    var beda = Math.abs(d.peringkat_v - d.peringkat_pi);
    if (beda > jauh) { jauh = beda; pilih = d; }
  });
  if (!pilih || jauh < 1) {
    return 'Pada data saat ini kedua peringkat berjalan sejajar di seluruh RW.';
  }
  return 'Selisih terbesar ada pada <strong>RW ' + aman(pilih.rw) + '</strong>, yang berada '
    + 'di peringkat ' + angkaID(pilih.peringkat_v) + ' menurut kerentanan tetapi peringkat '
    + angkaID(pilih.peringkat_pi) + ' menurut potensi dampak.';
}

function halamanKerentanan() {
  var k = negara.kerentanan;
  if (!k || !k.rw || !k.rw.length) {
    return '<h1>Kerentanan Wilayah</h1>'
      + '<div class="catatan"><p>Data petanya belum dapat dimuat. Berkas '
      + '<code>data/peta-kerentanan.json</code> tidak terbaca, jadi tidak ada yang bisa '
      + 'ditampilkan. Sampaikan hal ini kepada pengelola data kelurahan apa adanya.</p></div>';
  }

  var warna = {};
  k.legenda.forEach(function (l) { warna[l.label] = l.warna; });

  var kartu = '<div class="kartu-baris">'
    + '<div class="kartu"><span class="kartu-angka">' + angkaID(k.jumlah_rw) + '</span>'
    + '<span class="kartu-label">RW dinilai</span></div>'
    + '<div class="kartu"><span class="kartu-angka">' + angkaID(k.jumlah_sampel) + '</span>'
    + '<span class="kartu-label">rumah tangga sampel</span></div>'
    + ['Tinggi', 'Sedang', 'Rendah'].map(function (n) {
        return '<div class="kartu"><span class="kartu-angka">'
          + angkaID(k.sebaran_kelas[n] || 0) + '</span>'
          + '<span class="kartu-label">RW kerentanan ' + aman(n.toLowerCase())
          + '</span></div>';
      }).join('')
    + '</div>';

  var legenda = '<h2>Cara membaca peta</h2>'
    + '<p class="tabel-ket">Warna dan rentang angka berikut disalin dari legenda pada '
    + 'gambar petanya, jadi keduanya tidak mungkin berbeda.</p>'
    + '<ul class="legenda">'
    + k.legenda.map(function (l) {
        return '<li><span class="kotak" style="background:' + aman(l.warna) + '"></span>'
          + '<span>Kerentanan <strong>' + aman(l.label.toLowerCase()) + '</strong>, indeks '
          + aman(l.rentang) + '</span></li>';
      }).join('')
    + '</ul>';

  var baris = k.rw.map(function (d) {
    return '<tr><td>RW ' + aman(d.rw) + '</td>'
      + '<td class="angka">' + angkaID(d.n_sampel) + '</td>'
      + '<td class="angka">' + desimal(d.indeks_kerentanan) + '</td>'
      + '<td class="angka">' + angkaID(d.peringkat_v) + '</td>'
      + '<td class="angka">' + desimal(d.indeks_potensi_dampak) + '</td>'
      + '<td class="angka">' + angkaID(d.peringkat_pi) + '</td>'
      + '<td><span class="label" style="background:' + aman(warna[d.kelas] || '#888')
      + ';color:#1c2b26">' + aman(d.kelas) + '</span></td></tr>';
  }).join('');

  var tabel = '<h2>Indeks tiap RW</h2>'
    + '<p class="tabel-ket">Diurutkan dari indeks potensi dampak tertinggi. Angka pada '
    + 'tabel ini dibaca langsung dari berkas hasil perhitungan, bukan diketik ulang.</p>'
    + '<div class="gulung"><table><thead><tr>'
    + '<th>Wilayah</th><th class="angka">Sampel</th>'
    + '<th class="angka">Kerentanan (V)</th><th class="angka">Peringkat V</th>'
    + '<th class="angka">Potensi dampak (PI)</th><th class="angka">Peringkat PI</th>'
    + '<th>Kelas</th></tr></thead><tbody>' + baris + '</tbody></table></div>';

  return '<h1>' + aman(k.judul) + '</h1>'

    + '<div class="sambutan">'
    + '<p>Peta ini menunjukkan tingkat kerentanan tiap RW di Kelurahan Lompoe terhadap '
    + 'dampak perubahan iklim. Warna yang lebih merah berarti kerentanannya lebih tinggi. '
    + 'Penilaian dilakukan pada satuan <strong>RW</strong>, bukan per rumah tangga.</p>'
    + '</div>'

    + kartu

    + '<figure class="peta">'
    + '<a href="' + aman(k.unduh) + '" target="_blank" rel="noopener">'
    + '<img src="' + aman(k.gambar) + '" alt="' + aman(k.judul) + ' di Kelurahan Lompoe, '
    + 'skala ' + aman(k.skala) + '. Tiap RW diwarnai menurut kelas kerentanannya, hijau '
    + 'untuk rendah, kuning untuk sedang, dan merah untuk tinggi." loading="lazy"></a>'
    + '<figcaption>' + aman(k.judul) + ', skala ' + aman(k.skala) + '. '
    + 'Ketuk gambar untuk melihat versi besar, atau '
    + '<a href="' + aman(k.unduh) + '" download>unduh petanya</a>.'
    + '</figcaption></figure>'

    + legenda
    + tabel

    + '<h2>Dua angka yang perlu dibaca bersama</h2>'
    + '<div class="catatan">'
    + '<p><strong>V adalah kerentanan wilayah itu sendiri</strong>, disusun dari seberapa '
    + 'peka warganya terhadap gangguan dan seberapa besar kemampuannya bertahan. '
    + '<strong>PI adalah potensi dampaknya</strong>, yaitu V dipadukan dengan seberapa besar '
    + 'wilayah itu terpapar. Pewarnaan peta memakai PI.</p>'
    + '<p>Keduanya tidak selalu searah, dan perbedaannya bermakna. ' + contohSelisih() + ' '
    + 'Membaca satu angka saja akan menghilangkan nuansa itu, karena itu keduanya '
    + 'disajikan berdampingan pada tabel di atas.</p>'
    + '</div>'

    + '<h2>Yang perlu diperhatikan</h2>'
    + '<div class="catatan">'
    + '<p><strong>Peta ini berasal dari survei yang berbeda dengan pendataan '
    + 'SIDAK-EcoGreen.</strong> Angkanya dihitung dari survei kerentanan iklim terhadap '
    + angkaID(k.jumlah_sampel) + ' rumah tangga yang tersebar di ' + angkaID(k.jumlah_rw)
    + ' RW, dan rumah tangga itu berkedudukan sebagai <strong>sampel</strong>, bukan '
    + 'sensus. Karena itu angkanya menggambarkan wilayah, bukan rumah tertentu.</p>'
    + '<p><strong>Kerentanan wilayah bukan zona ekonomi.</strong> Zona ekonomi pada halaman '
    + 'tiap RW dihitung per rumah tangga dari pekerjaan, pendidikan, dan daya listrik. '
    + 'Kerentanan pada halaman ini dihitung per RW dari keterpaparan, kepekaan, dan '
    + 'kapasitas adaptasi. Keduanya menjawab pertanyaan berbeda dan tidak dapat '
    + 'dibandingkan langsung maupun dijumlahkan.</p>'
    + '<p><strong>Kelas adalah pembagian, bukan batas alam.</strong> RW yang nilainya '
    + 'berdekatan dengan ambang dapat berpindah kelas hanya karena selisih kecil, jadi '
    + 'perhatikan angkanya, bukan hanya warnanya.</p>'
    + '</div>'

    + '<p class="tabel-ket">Skala peta ' + aman(k.skala) + '. Sumber: '
    + k.sumber.map(function (s) { return aman(s); }).join('; ') + '.</p>'

    + '<p><a href="#/peta">Lihat seluruh peta wilayah</a></p>';
}

/* Halaman peta risiko bencana.
 *
 * Seluruh isinya berasal dari data/peta-bencana.json yang disiapkan
 * build_situs_sidakeco.py dari berkas asli di 08_Aset/peta_bencana. Judul, urutan menu,
 * legenda, dan daftar sumber TIDAK ditulis di sini, supaya halaman tidak pernah
 * menjelaskan legenda yang tidak ada di gambarnya.
 *
 * Tiga hal yang wajib tetap dinyatakan terbuka di halaman ini:
 *   1. Sumbernya model nasional INARISK BNPB, BUKAN survei lapangan tim KKN.
 *   2. Satu lembar berjudul "kerentanan", bukan "risiko". Keduanya tidak satu sumbu.
 *   3. Peta ini BUKAN indeks kerentanan iklim SIDIK. Beda sumber, beda cara hitung.
 *      Menyamakan keduanya persis kesalahan yang paling mahal di proyek ini.
 */
function bencanaBelumSiap() {
  return '<h1>Peta Risiko Bencana</h1>'
    + '<div class="catatan"><p>Daftar petanya belum dapat dimuat. Berkas '
    + '<code>data/peta-bencana.json</code> tidak terbaca, jadi tidak ada peta yang bisa '
    + 'ditampilkan. Sampaikan hal ini kepada pengelola data kelurahan apa adanya.</p></div>';
}

function legendaBencana() {
  var b = negara.bencana;
  // Legenda pada peta tersusun Tinggi di atas, Rendah di bawah. Gradien CSS "to top"
  // dibaca dari bawah, jadi urutannya dibalik dulu supaya bilahnya sama dengan gambarnya.
  var dariBawah = b.legenda.map(function (l) { return l.warna; }).slice().reverse();
  return '<h2>Cara membaca peta</h2>'
    + '<p class="tabel-ket">Warna berikut disalin dari legenda pada gambar petanya, jadi '
    + 'keduanya tidak mungkin berbeda.</p>'
    + '<div class="tangga">'
    + '<span class="tangga-bilah" style="--tangga:linear-gradient(to top, '
    + dariBawah.join(', ') + ')"></span>'
    + '<ul class="tangga-label">'
    + b.legenda.map(function (l) {
        return '<li><span class="kotak" style="background:' + aman(l.warna) + '"></span>'
          + '<span>' + aman(l.label) + '</span></li>';
      }).join('')
    + '</ul></div>'
    + '<ul class="legenda">'
    + '<li><span class="garis" style="background:#ff4df0"></span>'
    + '<span>Batas RW Kelurahan Lompoe</span></li>'
    + '<li><span class="garis" style="background:#8b1a1a"></span>'
    + '<span>Batas wilayah administrasi desa atau kelurahan</span></li>'
    + '</ul>';
}

function sumberBencana() {
  var b = negara.bencana;
  return '<p class="tabel-ket">Skala peta ' + aman(b.skala) + '. Sumber: '
    + b.sumber.map(function (s) { return aman(s); }).join('; ') + '.</p>';
}

/** Catatan kejujuran yang tampil di halaman induk maupun tiap lembar peta. */
function catatanBencana() {
  return '<div class="catatan">'
    + '<p><strong>Peta ini berasal dari model nasional, bukan dari survei lapangan.</strong> '
    + 'Tingkatannya dihitung INARISK milik Badan Nasional Penanggulangan Bencana untuk '
    + 'seluruh Indonesia, lalu dipotong mengikuti batas Kelurahan Lompoe. Karena itu peta '
    + 'ini berguna untuk melihat gambaran umum, bukan untuk memastikan keadaan satu rumah '
    + 'atau satu ruas jalan tertentu.</p>'
    + '<p><strong>Peta ini bukan peta kerentanan wilayah.</strong> Keduanya menjawab '
    + 'pertanyaan berbeda dengan cara berbeda: peta di halaman ini berasal dari model '
    + 'nasional, sedangkan kerentanan wilayah dihitung dari wawancara rumah tangga di '
    + 'lapangan. Angkanya tidak dapat dibandingkan langsung, dan tidak boleh dijumlahkan.'
    + (negara.kerentanan && negara.kerentanan.rw && negara.kerentanan.rw.length
        ? ' Peta kerentanan wilayah ada di <a href="#/kerentanan">halaman tersendiri</a>.'
        : '')
    + '</p></div>';
}

function halamanBencana() {
  var b = negara.bencana;
  if (!b || !b.peta || !b.peta.length) return bencanaBelumSiap();

  var kartu = b.peta.map(function (p) {
    return '<a class="kartu-peta" href="#/bencana/' + aman(p.slug) + '">'
      + '<img src="' + aman(p.gambar) + '" alt="Pratinjau ' + aman(p.judul)
      + ' di Kelurahan Lompoe" loading="lazy">'
      + '<span class="kartu-peta-judul">' + aman(p.menu) + '</span>'
      + '<span class="kartu-peta-anak">' + aman(p.judul) + '</span></a>';
  }).join('');

  // Beda "risiko" dan "kerentanan" disebut hanya bila memang ada keduanya di daftar,
  // supaya halaman tidak menjelaskan pembedaan yang tidak tampak di petanya.
  var jenis = {};
  b.peta.forEach(function (p) { jenis[p.jenis] = (jenis[p.jenis] || 0) + 1; });
  var catatanJenis = '';
  if (Object.keys(jenis).length > 1) {
    var namaKerentanan = b.peta.filter(function (p) { return p.jenis === 'kerentanan'; })
      .map(function (p) { return p.menu.toLowerCase(); }).join(', ');
    catatanJenis = '<div class="catatan"><p><strong>Satu lembar mengukur hal yang sedikit '
      + 'berbeda.</strong> Sebagian besar peta di sini menggambarkan <em>risiko bencana</em>, '
      + 'sedangkan lembar ' + aman(namaKerentanan) + ' menggambarkan <em>kerentanan</em>. '
      + 'Risiko memperhitungkan seberapa besar ancamannya, kerentanan memperhitungkan '
      + 'seberapa siap wilayahnya menghadapi. Keduanya sengaja tidak digabung jadi satu '
      + 'angka.</p></div>';
  }

  return '<h1>Peta Risiko Bencana</h1>'

    + '<div class="sambutan">'
    + '<p>Kelurahan Lompoe dipetakan menurut ' + angkaID(b.peta.length) + ' jenis ancaman '
    + 'bencana. Setiap lembar memakai batas RW yang sama, sehingga dapat dibandingkan satu '
    + 'sama lain, dan seluruhnya berskala ' + aman(b.skala) + '.</p>'
    + '<p>Pilih salah satu peta di bawah untuk melihat versi besarnya beserta keterangan '
    + 'dan tautan unduhan.</p>'
    + '</div>'

    + '<div class="petak-peta">' + kartu + '</div>'

    + catatanJenis
    + catatanBencana()
    + sumberBencana();
}

function halamanBencanaSatu(slug) {
  var b = negara.bencana;
  if (!b || !b.peta || !b.peta.length) return bencanaBelumSiap();

  var p = null;
  b.peta.forEach(function (x) { if (x.slug === slug) p = x; });
  if (!p) {
    return '<h1>Peta tidak ditemukan</h1>'
      + '<div class="catatan"><p>Tidak ada peta dengan kode <code>' + aman(slug)
      + '</code>. Kembali ke <a href="#/bencana">daftar peta risiko bencana</a>.</p></div>';
  }

  var kataJenis = p.jenis === 'kerentanan' ? 'kerentanan' : 'risiko';

  return '<h1>' + aman(p.judul) + '</h1>'

    // Tingkatannya digambar sebagai gradasi warna yang menerus, sedangkan batas RW cuma
    // garis yang ditumpangkan di atasnya. Menyebutnya "dirinci per RW" akan menjanjikan
    // ketelitian yang tidak dimiliki petanya.
    + '<div class="sambutan"><p>Peta ini menunjukkan tingkat ' + aman(kataJenis) + ' '
    + aman(p.menu.toLowerCase()) + ' di Kelurahan Lompoe, Kecamatan Bacukiki, Kota '
    + 'Parepare, beserta batas tiap RW. Tingkatannya digambar sebagai gradasi warna yang '
    + 'menerus, dari hijau untuk yang terendah sampai merah untuk yang tertinggi.</p></div>'

    + '<figure class="peta">'
    + '<a href="' + aman(p.unduh) + '" target="_blank" rel="noopener">'
    + '<img src="' + aman(p.gambar) + '" alt="' + aman(p.judul) + ' di Kelurahan Lompoe, '
    + 'skala ' + aman(b.skala) + '. Tingkatannya digambar sebagai gradasi warna, hijau '
    + 'untuk rendah sampai merah untuk tinggi, dengan garis batas tiap RW di atasnya." '
    + 'loading="lazy"></a>'
    + '<figcaption>' + aman(p.judul) + ', skala ' + aman(b.skala) + '. '
    + 'Ketuk gambar untuk melihat versi besar, atau '
    + '<a href="' + aman(p.unduh) + '" download>unduh petanya</a>.'
    + '</figcaption></figure>'

    + legendaBencana()
    + sumberBencana()
    + catatanBencana()

    + '<p><a href="#/bencana">Lihat seluruh peta risiko bencana</a></p>';
}

function halamanSederhana(judul, isi) {
  return '<h1>' + aman(judul) + '</h1><div class="catatan"><p>' + isi + '</p></div>';
}

function gambar() {
  var jalur = (location.hash || '#/').replace(/^#\/?/, '');
  var bagian = jalur.split('/');
  var isi;

  if (bagian[0] === 'rw' && bagian[1]) isi = halamanRW(bagian[1]);
  else if (bagian[0] === 'rw') isi = halamanDaftarRW();
  else if (bagian[0] === 'peta') isi = halamanPeta();
  else if (bagian[0] === 'sampah') isi = halamanSampah();
  else if (bagian[0] === 'kerentanan') isi = halamanKerentanan();
  else if (bagian[0] === 'batas-rw') isi = halamanBatasRW();
  else if (bagian[0] === 'bencana' && bagian[1]) isi = halamanBencanaSatu(bagian[1]);
  else if (bagian[0] === 'bencana') isi = halamanBencana();
  else if (bagian[0] === 'metodologi') isi = halamanMetodologi();
  else { isi = beranda(); jalur = ''; }

  // Jalur utuh dikirim ke menu, bukan potongan pertamanya saja, supaya sub-menu tahu
  // lembar mana yang sedang dibuka. Untuk halaman tanpa anak, keduanya bernilai sama.
  susunMenu(jalur);
  el('halaman').innerHTML = isi;
  el('halaman').hidden = false;
  el('memuat').hidden = true;
  window.scrollTo(0, 0);
}

// ---------------------------------------------------------------- mulai

function mulai() {
  var tombol = el('tombol-menu');
  tombol.addEventListener('click', function () {
    var nav = el('navigasi');
    var buka = nav.classList.toggle('buka');
    tombol.setAttribute('aria-expanded', buka ? 'true' : 'false');
  });
  window.addEventListener('hashchange', function () {
    el('navigasi').classList.remove('buka');
    tombol.setAttribute('aria-expanded', 'false');
    gambar();
  });

  // Pendengarnya dipasang pada wadah menu, bukan pada tiap tombol, karena isi menu
  // ditulis ulang tiap kali halaman berganti. Pendengar pada tombolnya sendiri akan ikut
  // terbuang setiap kali itu terjadi.
  el('daftar-menu').addEventListener('click', function (e) {
    var t = e.target;
    while (t && t !== this && !(t.getAttribute && t.getAttribute('data-sub'))) t = t.parentNode;
    if (!t || t === this) return;
    e.preventDefault();
    var induk = t.parentNode.parentNode;                 // button -> span.induk -> li
    var buka = induk.classList.contains('buka');
    tutupSubMenu();                                      // hanya satu boleh terbuka
    if (!buka) {
      induk.classList.add('buka');
      t.setAttribute('aria-expanded', 'true');
    }
  });

  // Dua jalan keluar yang wajib ada pada daftar turun mana pun: tekan Escape, atau klik
  // di mana saja di luar menu. Tanpa keduanya, daftar yang terlanjur terbuka menutupi isi
  // halaman dan pengunjung tidak punya cara jelas menutupnya.
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' || e.keyCode === 27) tutupSubMenu();
  });
  document.addEventListener('click', function (e) {
    var t = e.target;
    while (t) {
      if (t === el('daftar-menu')) return;
      t = t.parentNode;
    }
    tutupSubMenu();
  });

  // Tabel rute dimuat terpisah dan kegagalannya tidak menghentikan apa pun: halaman
  // cakupan tetap menampilkan peta walau berkas rutenya belum ada.
  fetch(KONFIG.cakupan.rute)
    .then(function (r) { return r.ok ? r.json() : null; })
    .catch(function () { return null; })
    .then(function (rute) { negara.rute = rute; });

  fetch(KONFIG.cadangan.info)
    .then(function (r) { return r.ok ? r.json() : null; })
    .catch(function () { return null; })
    .then(function (info) {
      negara.info = info;
      return Promise.all([
        ambil(KONFIG.gid.data, KONFIG.cadangan.data),
        ambil(KONFIG.gid.rubrik, KONFIG.cadangan.rubrik),
        // Ikut ditunggu di sini, BUKAN dimuat lepas seperti tabel rute, karena menu
        // dibangun dari daftar ini. Kalau dimuat lepas, sub-menu peta bencana kadang
        // hilang pada muat pertama dan baru muncul setelah pindah halaman.
        ambilJSON(KONFIG.bencana),
        ambilJSON(KONFIG.kerentanan),
        ambilJSON(KONFIG.batas)
      ]);
    })
    .then(function (hasil) {
      var d = keObjek(hasil[0].teks);
      var rubrik = bacaRubrik(hasil[1].teks);
      negara.bencana = hasil[2];
      negara.kerentanan = hasil[3];
      negara.batas = hasil[4];

      var masalah = periksaData(d.kolom, d.data, rubrik);
      if (masalah.length) {
        tampilkanGalat('Struktur data tidak sesuai skema',
          'Situs berhenti menampilkan angka karena bentuk datanya berubah. '
          + 'Menampilkannya apa adanya berisiko menyesatkan.', masalah);
        return;
      }

      var skor = beriZona(d.data, rubrik);
      if (skor.takDikenal.length) {
        tampilkanGalat('Ada kategori yang belum punya skor di lembar Rubrik',
          'Nilai berikut ada di data tetapi tidak ada barisnya di lembar Rubrik, '
          + 'sehingga zonanya tidak bisa dihitung. Tambahkan barisnya beserta skornya '
          + 'di lembar Rubrik, lalu muat ulang halaman ini.',
          skor.takDikenal.map(function (t) { return '<code>' + aman(t) + '</code>'; }));
        return;
      }

      negara.kolom = d.kolom;
      negara.baris = d.data;
      negara.rubrik = rubrik;
      negara.rw = [].concat.apply([], d.data.map(function (x) { return x.rw; }))
        .filter(function (v, i, a) { return a.indexOf(v) === i; }).sort();
      negara.sumber = hasil[0].sumber;

      if (hasil[0].sumber === 'cadangan') pitaCadangan(hasil[0].sebab);
      else if (negara.info && negara.info.diambil) {
        el('kaki-sumber').textContent = 'Sumber data: Google Sheets SIDAK-EcoGreen, dibaca langsung '
          + 'saat halaman dibuka. Salinan cadangan tersimpan per ' + negara.info.diambil + '.';
      }

      if (skor.beda.length && window.console) {
        console.warn('Zona terhitung berbeda dari kolom tersimpan pada '
          + skor.beda.length + ' baris:', skor.beda.slice(0, 10));
      }

      gambar();
    })
    .catch(function (e) {
      tampilkanGalat('Data tidak dapat diambil',
        'Situs tidak berhasil mengambil data, dan salinan cadangannya juga tidak terbaca.',
        ['<code>' + aman(e && e.message ? e.message : e) + '</code>']);
    });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mulai);
else mulai();
