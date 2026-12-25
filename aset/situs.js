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
  jumlahRWKelurahan: 10,
  acuanZonaRW003: { 'Zona Ekonomi Rendah': 63, 'Zona Ekonomi Menengah': 54, 'Zona Ekonomi Tinggi': 10 },
  cakupan: {
    peta: 'aset/peta-cakupan-sampah.jpg',
    petaPenuh: 'unduh/Peta_Layanan_Angkutan_Sampah_Lompoe.jpg',
    rute: 'data/rute-sampah.json'
  },
  bencana: 'data/peta-bencana.json',
  kerentanan: 'data/peta-kerentanan.json',
  batas: 'data/peta-batas-rw.json',
  timKkn: 'data/tim_kkn.json'
};

var KOLOM_WAJIB = ['kode_kk', 'rw', 'gelombang_kkn', 'pekerjaan_kk', 'pendidikan_kk',
                   'daya_listrik', 'penghasilan_bulanan', 'jumlah_anggota', 'zona_ekonomi'];

var ZONA = ['Zona Ekonomi Rendah', 'Zona Ekonomi Menengah', 'Zona Ekonomi Tinggi'];

var negara = { baris: [], kolom: [], rubrik: null, rw: [], sumber: 'langsung', info: null,
               rute: null, bencana: null, kerentanan: null, batas: null, timKkn: null };

var panzoomAktif = null;
var urutKerentanan = { kunci: 'pi', arah: 'desc' };
var tabTimAktif = 'proker';
var lightboxDaftar = [];
var lightboxIndeks = 0;

// Ikon SVG inline terkurasi (Lucide, lisensi ISC) tanpa pustaka eksternal
var IKON = {
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  map: '<polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/>',
  truck: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  minus: '<line x1="5" y1="12" x2="19" y2="12"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  zoomIn: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/>',
  zoomOut: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/>',
  reset: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  expand: '<polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/>',
  arrowRight: '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>',
  refresh: '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
  layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>'
};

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

function ikon(nama, kecil) {
  var p = IKON[nama] || '';
  if (!p) return '';
  return '<svg class="ikon' + (kecil ? ' ikon-kecil' : '')
    + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" '
    + 'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
}

function jejakRoti(daftar) {
  return '<nav aria-label="Jejak halaman"><ol class="jejak">'
    + daftar.map(function (b, idx) {
        var akhir = idx === daftar.length - 1;
        var pisah = idx > 0 ? '<li class="jejak-pisah" aria-hidden="true">/</li>' : '';
        if (akhir || !b.tautan) {
          return pisah + '<li class="jejak-kini" aria-current="page">' + aman(b.judul) + '</li>';
        }
        return pisah + '<li><a href="' + aman(b.tautan) + '">' + aman(b.judul) + '</a></li>';
      }).join('')
    + '</ol></nav>';
}

function alamatCSV(gid) {
  return 'https://docs.google.com/spreadsheets/d/e/' + KONFIG.dokumen +
         '/pub?gid=' + gid + '&single=true&output=csv';
}

/** Pembaca CSV yang menghormati tanda kutip, karena isian bebas bisa memuat koma. */
function bacaCSV(teks) {
  var baris = [], medan = '', deret = [], kutip = false, i, c;
  teks = String(teks).replace(/^\uFEFF/, '');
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

/** Ubah CSV jadi daftar objek berkunci nama kolom. Baris tanpa isi dibuang. */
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

function ambilJSON(berkas) {
  return fetch(berkas)
    .then(function (r) { return r.ok ? r.json() : null; })
    .catch(function () { return null; });
}

// ---------------------------------------------------------------- rubrik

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

  return masalah.slice(0, 8);
}

// ---------------------------------------------------------------- skor

function beriZona(data, rubrik) {
  var bawah = rubrik.D['Batas atas Zona Rendah'];
  var atas = rubrik.D['Batas atas Zona Menengah'];
  var takDikenal = {}, beda = [];

  data.forEach(function (d) {
    d._skor = null; d._zona = '';
    if (!d.daya_listrik) return;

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

// ---------------------------------------------------------------- tampilan status & menu

function tampilkanGalat(judul, pesan, rincian) {
  el('memuat').hidden = true;
  el('halaman').hidden = true;
  el('galat-judul').textContent = judul;
  el('galat-pesan').textContent = pesan;
  el('galat-rinci').innerHTML = (rincian && rincian.length)
    ? '<ul><li>' + rincian.join('</li><li>') + '</li></ul>' : '';
  el('galat').hidden = false;
  perbaruiStatusHeader('galat', 'Gangguan data');
}

function perbaruiStatusHeader(jenis, teks) {
  var st = el('status-data');
  if (!st) return;
  if (st.classList) {
    st.classList.remove('cadangan');
    if (jenis === 'cadangan') st.classList.add('cadangan');
  }
  if (typeof st.querySelector === 'function') {
    var t = st.querySelector('.status-teks');
    if (t) t.textContent = teks;
  }
}

function pitaCadangan(sebab) {
  var pita = el('pita-cadangan');
  var tanggal = (negara.info && negara.info.diambil) ? negara.info.diambil : 'tanggal tidak tercatat';
  pita.textContent = 'Data langsung dari Google Sheets sedang tidak terjangkau, jadi yang '
    + 'ditampilkan adalah salinan per ' + tanggal + '. Angkanya mungkin belum yang terbaru.';
  pita.hidden = false;
  el('kaki-sumber').textContent = 'Sumber data: salinan cadangan per ' + tanggal
    + ' (' + sebab + ').';
  perbaruiStatusHeader('cadangan', 'Salinan cadangan');
}

function butirMenu(m, halamanKini) {
  var aktif = (m.kunci === halamanKini) ? ' aria-current="page"' : '';
  return '<a href="#/' + m.kunci + '"' + aktif + '>' + aman(m.judul) + '</a>';
}

function susunMenu(halamanKini) {
  var menu = [{ kunci: '', judul: 'Beranda' }];

  if (negara.rw.length) {
    menu.push({
      kunci: 'rw',
      judul: 'Data RW',
      anak: negara.rw.map(function (r) {
        return { kunci: 'rw/' + r, judul: 'RW ' + r };
      })
    });
  }
  var petaWilayah = [{ kunci: 'sampah', judul: 'Cakupan Layanan Sampah' }];
  if (negara.kerentanan && negara.kerentanan.rw && negara.kerentanan.rw.length) {
    petaWilayah.push({ kunci: 'kerentanan', judul: 'Kerentanan Wilayah' });
  }
  if (negara.batas && negara.batas.gambar) {
    petaWilayah.push({ kunci: 'batas-rw', judul: 'Batas RW' });
  }
  menu.push({ kunci: 'peta', judul: 'Peta Wilayah', anak: petaWilayah });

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
  menu.push({ kunci: 'tim-kkn', judul: 'Tim KKN' });

  el('daftar-menu').innerHTML = menu.map(function (m) {
    if (!m.anak) return '<li>' + butirMenu(m, halamanKini) + '</li>';

    var diDalam = halamanKini === m.kunci || m.anak.some(function (a) {
      return a.kunci === halamanKini || halamanKini.indexOf(a.kunci + '/') === 0;
    });
    var idSub = 'sub-' + m.kunci.replace(/[^a-z0-9]+/gi, '-');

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

function tutupSubMenu() {
  var daftar = el('daftar-menu').querySelectorAll('li.punya-anak.buka');
  for (var i = 0; i < daftar.length; i++) {
    daftar[i].classList.remove('buka');
    var t = typeof daftar[i].querySelector === 'function' ? daftar[i].querySelector('.buka-sub') : null;
    if (t) t.setAttribute('aria-expanded', 'false');
  }
}

function hitungPer(data, kolom) {
  var h = {};
  data.forEach(function (d) { var v = d[kolom] || '(kosong)'; h[v] = (h[v] || 0) + 1; });
  return h;
}

function kartuTiapRW() {
  return negara.rw.map(function (r) {
    var isi = negara.baris.filter(function (x) { return x.rw === r; });
    var berzona = isi.filter(function (x) { return x._zona; }).length;
    var gel = Object.keys(hitungPer(isi, 'gelombang_kkn')).sort().join(', ');
    var pilZona = berzona
      ? '<span class="pil-status pil-status-hijau">Dengan Zona Ekonomi</span>'
      : '<span class="pil-status pil-status-netral">Deskriptif Tanpa Zona</span>';
    return '<div class="kartu">'
      + '<div class="kartu-kepala"><span>RW ' + aman(r) + '</span><span class="pil-gelombang">Gel. ' + aman(gel) + '</span></div>'
      + '<span class="kartu-angka">' + angkaID(isi.length) + '</span>'
      + '<span class="kartu-label">kepala keluarga terdata</span>'
      + pilZona
      + '<p class="kartu-tautan"><a href="#/rw/' + aman(r) + '">Lihat data RW ' + aman(r)
      + ' ' + ikon('arrowRight', true) + '</a></p></div>';
  }).join('');
}

function segmenPetaJalan(terdata, total) {
  var slot = [];
  for (var i = 0; i < total; i++) {
    slot.push('<span class="jalan-slot' + (i < terdata ? ' terisi' : '') + '"></span>');
  }
  return '<div class="jalan-segmen" aria-hidden="true">' + slot.join('') + '</div>';
}

// ---------------------------------------------------------------- daftar RW & beranda

function halamanDaftarRW() {
  if (!negara.rw.length) {
    return '<h1>Data RW</h1><div class="catatan"><p>Belum ada RW yang terdata.</p></div>';
  }
  var jiwa = negara.baris.reduce(function (a, x) { return a + (Number(x.jumlah_anggota) || 0); }, 0);
  var rwPunyaJiwa = negara.rw.filter(function (r) {
    return negara.baris.some(function (x) { return x.rw === r && Number(x.jumlah_anggota) > 0; });
  }).length;
  var total = KONFIG.jumlahRWKelurahan;
  var maju = Math.min(100, 100 * negara.rw.length / total);
  var semuaVar = TABEL.concat(BANSOS.map(function (b) { return { kolom: b[0] }; }));

  var barisBanding = negara.rw.map(function (r) {
    var isi = negara.baris.filter(function (x) { return x.rw === r; });
    var jw = isi.reduce(function (a, x) { return a + (Number(x.jumlah_anggota) || 0); }, 0);
    var gel = Object.keys(hitungPer(isi, 'gelombang_kkn')).sort().join(', ');
    var berzona = isi.filter(function (x) { return x._zona; });
    var ringkasZona = 'Tanpa zona';
    if (berzona.length) {
      var hz = hitungPer(berzona, '_zona');
      ringkasZona = (hz[ZONA[0]] || 0) + 'R / ' + (hz[ZONA[1]] || 0) + 'M / ' + (hz[ZONA[2]] || 0) + 'T';
    }
    var adaVar = semuaVar.filter(function (s) {
      return isi.some(function (d) { return (d[s.kolom] || '') !== ''; });
    }).length;
    return '<tr><td><a href="#/rw/' + aman(r) + '"><strong>RW ' + aman(r) + '</strong></a></td>'
      + '<td>Gel. ' + aman(gel) + '</td>'
      + '<td class="angka">' + angkaID(isi.length) + '</td>'
      + '<td class="angka">' + (jw ? angkaID(jw) : 'Tidak didata') + '</td>'
      + '<td>' + aman(ringkasZona) + '</td>'
      + '<td class="angka">' + adaVar + '/' + semuaVar.length + '</td></tr>';
  }).join('');

  return jejakRoti([{ judul: 'Beranda', tautan: '#/' }, { judul: 'Data RW' }])
    + '<h1>Data RW</h1>'
    + '<div class="sambutan">'
    + '<p>Pendataan dilakukan bertahap, <strong>satu gelombang KKN mendata satu RW</strong>, '
    + 'lalu diwariskan ke gelombang berikutnya. Halaman ini memuat seluruh RW yang datanya '
    + 'sudah masuk beserta ringkasan perbandingannya.</p>'
    + '</div>'

    + '<div class="kartu-baris">'
    + '<div class="kartu"><div class="kartu-kepala"><span>Cakupan RW</span><span class="kartu-ikon">' + ikon('map') + '</span></div>'
    + '<span class="kartu-angka">' + angkaID(negara.rw.length) + ' / ' + total + '</span>'
    + '<span class="kartu-label">RW sudah terdata (' + maju.toFixed(0) + '%)</span></div>'
    + '<div class="kartu"><div class="kartu-kepala"><span>Rumah Tangga</span><span class="kartu-ikon">' + ikon('home') + '</span></div>'
    + '<span class="kartu-angka">' + angkaID(negara.baris.length) + '</span>'
    + '<span class="kartu-label">kepala keluarga terdata</span></div>'
    + '<div class="kartu"><div class="kartu-kepala"><span>Penduduk</span><span class="kartu-ikon">' + ikon('users') + '</span></div>'
    + '<span class="kartu-angka">' + angkaID(jiwa) + '</span>'
    + '<span class="kartu-label">jiwa tercatat</span>'
    + '<span class="kartu-ket">Tercatat di ' + angkaID(rwPunyaJiwa) + ' dari ' + angkaID(negara.rw.length) + ' RW</span></div>'
    + '</div>'

    + '<div class="jalan">'
    + segmenPetaJalan(negara.rw.length, total)
    + '<div class="jalan-lajur"><div class="jalan-maju" style="--lebar:' + maju.toFixed(1) + '%"></div></div>'
    + '<div class="jalan-ket"><span><strong>' + angkaID(negara.rw.length) + ' dari ' + total
    + ' RW</strong> sudah terdata</span><span>' + maju.toFixed(0) + '%</span></div>'
    + '</div>'

    + '<h2>Ringkasan perbandingan RW</h2>'
    + '<div class="gulung"><table class="tabel-lebar"><thead><tr>'
    + '<th>Wilayah</th><th>Gelombang</th><th class="angka">KK</th>'
    + '<th class="angka">Jiwa</th><th>Zona Ekonomi</th><th class="angka">Kelengkapan</th>'
    + '</tr></thead><tbody>' + barisBanding + '</tbody></table></div>'

    + '<h2>Pilih RW untuk rincian lengkap</h2>'
    + '<div class="kartu-baris">' + kartuTiapRW() + '</div>'

    + '<div class="catatan"><p><strong>Kenapa sebagian RW tidak punya zona ekonomi.</strong> '
    + 'Zona dihitung dari pekerjaan, pendidikan, dan daya listrik. RW yang instrumen '
    + 'pendataannya belum menanyakan daya listrik ditampilkan apa adanya tanpa zona. '
    + 'Rinciannya ada di <a href="#/metodologi">halaman Metodologi</a>.</p></div>';
}

function beranda() {
  var d = negara.baris;
  var jiwa = d.reduce(function (a, x) { return a + (Number(x.jumlah_anggota) || 0); }, 0);
  var rwPunyaJiwa = negara.rw.filter(function (r) {
    return d.some(function (x) { return x.rw === r && Number(x.jumlah_anggota) > 0; });
  }).length;
  var gelombang = Object.keys(hitungPer(d, 'gelombang_kkn')).sort();
  var total = KONFIG.jumlahRWKelurahan;
  var maju = Math.min(100, 100 * negara.rw.length / total);
  var jmlRute = (negara.rute && negara.rute.jumlah) ? angkaID(negara.rute.jumlah) + ' rute aktif' : 'Peta skala 1:18.500';
  var jmlSidik = (negara.kerentanan && negara.kerentanan.jumlah_rw) ? angkaID(negara.kerentanan.jumlah_rw) + ' RW dinilai' : 'Indeks SIDIK';
  var jmlBencana = (negara.bencana && negara.bencana.peta) ? angkaID(negara.bencana.peta.length) + ' lembar peta' : 'Model INARISK';

  var kartuRW = kartuTiapRW();

  return '<div class="sambutan">'
    + '<div class="hero-atas">'
    + '<span class="hero-eyebrow">' + ikon('layers', true) + ' Sistem Informasi Data Kelurahan Lompoe</span>'
    + '<div class="logo-baris" aria-label="Logo kelembagaan">'
    + '<img src="aset/logo/kel-lompoe.png" alt="Logo Kelurahan Lompoe" decoding="async">'
    + '<img src="aset/logo/kota-parepare.png" alt="Logo Pemerintah Kota Parepare" decoding="async">'
    + '<img src="aset/logo/logo-kkn.png" alt="Logo KKN 116 Proklim Kelurahan Lompoe" decoding="async">'
    + '<img src="aset/logo/kkn-unhas.png" alt="Logo KKN Universitas Hasanuddin" decoding="async">'
    + '</div></div>'
    + '<h1>SIDAK-EcoGreen Kelurahan Lompoe</h1>'
    + '<p>Portal data sosial ekonomi rumah tangga, cakupan layanan jemput sampah, kerentanan '
    + 'iklim wilayah, dan peta risiko bencana Kelurahan Lompoe, Kecamatan Bacukiki, Kota Parepare. '
    + 'Disusun bersama Pemerintah Kelurahan Lompoe untuk mendukung keputusan berbasis bukti.</p>'
    + '<div class="eco-green-grid">'
    + '<div class="eco-green-item"><strong>Eco (Sosial Ekonomi):</strong> Profil rumah tangga dan pengelompokan zona ekonomi X3-L hasil pendataan pintu ke pintu.</div>'
    + '<div class="eco-green-item"><strong>Green (Lingkungan &amp; Spasial):</strong> Cakupan rute angkutan sampah DLH, kerentanan iklim SIDIK 10 RW, dan peta risiko bencana INARISK.</div>'
    + '</div>'
    + '<div class="hero-aksi">'
    + '<a class="tombol-utama" href="#/rw">' + ikon('users', true) + ' Jelajahi Data RW</a>'
    + '<a class="tombol-sekunder" href="#/peta">' + ikon('map', true) + ' Buka Peta Wilayah</a>'
    + '</div></div>'

    + '<div class="kartu-baris">'
    + '<div class="kartu"><div class="kartu-kepala"><span>Cakupan RW</span><span class="kartu-ikon">' + ikon('map') + '</span></div>'
    + '<span class="kartu-angka">' + angkaID(negara.rw.length) + ' / ' + total + '</span>'
    + '<span class="kartu-label">RW sudah terdata</span>'
    + '<span class="kartu-ket">' + maju.toFixed(0) + '% dari target ' + total + ' RW kelurahan</span></div>'
    + '<div class="kartu"><div class="kartu-kepala"><span>Rumah Tangga</span><span class="kartu-ikon">' + ikon('home') + '</span></div>'
    + '<span class="kartu-angka">' + angkaID(d.length) + '</span>'
    + '<span class="kartu-label">kepala keluarga</span>'
    + '<span class="kartu-ket">Gabungan seluruh RW terdata</span></div>'
    + '<div class="kartu"><div class="kartu-kepala"><span>Penduduk</span><span class="kartu-ikon">' + ikon('users') + '</span></div>'
    + '<span class="kartu-angka">' + angkaID(jiwa) + '</span>'
    + '<span class="kartu-label">jiwa tercatat</span>'
    + '<span class="kartu-ket">Tercatat di ' + angkaID(rwPunyaJiwa) + ' dari ' + angkaID(negara.rw.length) + ' RW</span></div>'
    + '<div class="kartu"><div class="kartu-kepala"><span>Gelombang KKN</span><span class="kartu-ikon">' + ikon('book') + '</span></div>'
    + '<div class="gelombang-deret">' + gelombang.map(function (g) {
        return '<span class="pil-gelombang">Gel. ' + aman(g) + '</span>';
      }).join('') + '</div>'
    + '<span class="kartu-label">Universitas Hasanuddin</span>'
    + '<span class="kartu-ket">Berlanjut antar gelombang</span></div>'
    + '</div>'

    + '<h2>Modul Spasial &amp; Lingkungan</h2>'
    + '<div class="modul-grid">'
    + '<a class="kartu-modul" href="#/sampah">'
    + '<span class="kartu-ikon">' + ikon('truck') + '</span>'
    + '<span class="kartu-modul-judul">Cakupan Layanan Sampah</span>'
    + '<span class="kartu-modul-ket">Peta rute pengangkutan sampah dan jadwal penjemputan DLH Kota Parepare.</span>'
    + '<span class="kartu-modul-meta">' + jmlRute + ' ' + ikon('arrowRight', true) + '</span></a>'
    + '<a class="kartu-modul" href="#/kerentanan">'
    + '<span class="kartu-ikon">' + ikon('shield') + '</span>'
    + '<span class="kartu-modul-judul">Kerentanan Wilayah (SIDIK)</span>'
    + '<span class="kartu-modul-ket">Indeks kerentanan (V) dan potensi dampak perubahan iklim (PI) seluruh RW.</span>'
    + '<span class="kartu-modul-meta">' + jmlSidik + ' ' + ikon('arrowRight', true) + '</span></a>'
    + '<a class="kartu-modul" href="#/bencana">'
    + '<span class="kartu-ikon">' + ikon('flame') + '</span>'
    + '<span class="kartu-modul-judul">Peta Risiko Bencana</span>'
    + '<span class="kartu-modul-ket">Pemetaan multi-bahaya INARISK BNPB skala 1:25.000 dengan batas RW.</span>'
    + '<span class="kartu-modul-meta">' + jmlBencana + ' ' + ikon('arrowRight', true) + '</span></a>'
    + '</div>'

    + '<div class="jalan">'
    + '<h2>Peta jalan pendataan</h2>'
    + '<p>Disepakati bersama pemerintah kelurahan: <strong>satu gelombang KKN mendata satu '
    + 'RW</strong>, lalu diwariskan ke gelombang berikutnya hingga seluruh ' + total + ' RW terdata.</p>'
    + segmenPetaJalan(negara.rw.length, total)
    + '<div class="jalan-lajur"><div class="jalan-maju" style="--lebar:' + maju.toFixed(1) + '%"></div></div>'
    + '<div class="jalan-ket"><span><strong>' + angkaID(negara.rw.length) + ' dari ' + total
    + ' RW</strong> sudah terdata</span><span>' + maju.toFixed(0) + '%</span></div>'
    + '</div>'

    + '<h2>Cara sistem ini bekerja</h2>'
    + '<p>Dirancang supaya tetap jalan walau tidak ada anggota teknis di tim berikutnya.</p>'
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
    + 'Rinciannya ada di <a href="#/metodologi">halaman Metodologi</a>.</p></div>'
    + (negara.timKkn && negara.timKkn.foto_kegiatan && negara.timKkn.foto_kegiatan.length
      ? keretaFoto(
          negara.timKkn.foto_kegiatan,
          'kegiatan',
          'kereta-lanskap',
          'Dokumentasi Kegiatan di Lapangan',
          'Potret pendataan rumah tangga, sosialisasi, dan kolaborasi Tim KKN Gelombang 116 bersama warga serta Pemerintah Kelurahan Lompoe.',
          '<a class="tautan-seksi" href="#/tim-kkn">Lihat profil Tim KKN ' + ikon('arrowRight', true) + '</a>'
        )
      : '');
}

// ---------------------------------------------------------------- kereta foto & halaman Tim KKN

function keretaFoto(daftar, namaGrup, kelasBentuk, judul, subjudul, tautanKanan) {
  if (!daftar || !daftar.length) return '';
  var butir = daftar.map(function (f, i) {
    return '<button type="button" class="kereta-butir ' + kelasBentuk + '" '
      + 'data-lb-grup="' + aman(namaGrup) + '" data-lb-idx="' + i + '" '
      + 'aria-label="Perbesar: ' + aman(f.alt) + '">'
      + '<img src="' + aman(f.thumb) + '" alt="' + aman(f.alt) + '" loading="eager" decoding="async">'
      + '</button>';
  }).join('');

  var salinan = daftar.map(function (f, i) {
    return '<button type="button" class="kereta-butir ' + kelasBentuk + '" '
      + 'data-lb-grup="' + aman(namaGrup) + '" data-lb-idx="' + i + '" tabindex="-1" '
      + 'aria-hidden="true">'
      + '<img src="' + aman(f.thumb) + '" alt="" loading="eager" decoding="async">'
      + '</button>';
  }).join('');

  var durasi = Math.max(48, Math.round(daftar.length * 4.4));
  return '<section class="seksi-kereta" aria-label="' + aman(judul) + '">'
    + '<div class="seksi-kereta-kepala">'
    + '<div><h2>' + aman(judul) + '</h2>'
    + (subjudul ? '<p class="seksi-kereta-sub">' + aman(subjudul) + '</p>' : '')
    + '</div>'
    + (tautanKanan ? '<div>' + tautanKanan + '</div>' : '')
    + '</div>'
    + '<div class="kereta-bingkai">'
    + '<div class="kereta-rel" style="--durasi:' + durasi + 's">'
    + '<div class="kereta-grup">' + butir + '</div>'
    + '<div class="kereta-grup" aria-hidden="true">' + salinan + '</div>'
    + '</div></div>'
    + '</section>';
}

function kartuStrukturAnggota(a) {
  return '<button type="button" class="bagan-kartu bagan-interaktif" data-lompat-anggota="' + aman(a.id) + '" '
    + 'title="Lihat program kerja ' + aman(a.nama) + '">'
    + '<img class="bagan-avatar" src="' + aman(a.foto_profil) + '" alt="' + aman(a.nama) + '" loading="lazy" decoding="async">'
    + '<span class="bagan-info">'
    + '<span class="bagan-jabatan">' + aman(a.jabatan) + '</span>'
    + '<span class="bagan-nama">' + aman(a.nama) + '</span>'
    + '<span class="bagan-prodi">' + aman(a.prodi) + '</span>'
    + '</span></button>';
}

function halamanTimKKN() {
  var tk = negara.timKkn;
  if (!tk || !tk.anggota || !tk.anggota.length) {
    return jejakRoti([{ judul: 'Beranda', tautan: '#/' }, { judul: 'Tim KKN' }])
      + '<h1>Tim KKN Kelurahan Lompoe</h1>'
      + '<p class="pengantar">Data profil Tim KKN belum tersedia di berkas <code>data/tim_kkn.json</code>.</p>';
  }

  var kartuAnggota = tk.anggota.map(function (a) {
    var fotoProker = (a.foto_proker || []).map(function (fp, idx) {
      return '<button type="button" class="proker-foto-butir" '
        + 'data-lb-grup="proker-' + aman(a.id) + '" data-lb-idx="' + idx + '" '
        + 'aria-label="Perbesar: ' + aman(fp.alt) + '">'
        + '<img src="' + aman(fp.src) + '" alt="' + aman(fp.alt) + '" loading="lazy" decoding="async">'
        + '</button>';
    }).join('');

    return '<article class="kartu-anggota" id="anggota-' + aman(a.id) + '">'
      + '<div class="anggota-samping">'
      + '<div class="anggota-foto-bingkai">'
      + '<img src="' + aman(a.foto_profil) + '" alt="Foto profil ' + aman(a.nama) + '" loading="lazy" decoding="async">'
      + '</div>'
      + '<span class="anggota-jabatan">' + aman(a.jabatan) + '</span>'
      + '</div>'
      + '<div class="anggota-isi">'
      + '<div class="anggota-kepala">'
      + '<h3 class="anggota-nama">' + aman(a.nama) + '</h3>'
      + '<p class="anggota-meta">' + aman(a.prodi) + ' &middot; ' + aman(a.fakultas) + '</p>'
      + '</div>'
      + '<div class="anggota-proker">'
      + '<span class="anggota-proker-label">Program Kerja Individu</span>'
      + '<h4 class="anggota-proker-judul">' + aman(a.proker_judul) + '</h4>'
      + '<p class="anggota-proker-desk">' + aman(a.proker_deskripsi) + '</p>'
      + '</div>'
      + (fotoProker ? '<div class="proker-foto-grid">' + fotoProker + '</div>' : '')
      + '</div>'
      + '</article>';
  }).join('');

  var intiMentah = tk.anggota.filter(function (a) { return a.divisi === 'Inti'; });
  var urutanInti = { kaysa: 0, rafli: 1, iswi: 2 };
  var inti = intiMentah.slice().sort(function (a, b) {
    var pa = Object.prototype.hasOwnProperty.call(urutanInti, a.id) ? urutanInti[a.id] : 9;
    var pb = Object.prototype.hasOwnProperty.call(urutanInti, b.id) ? urutanInti[b.id] : 9;
    return pa - pb;
  });
  var humas = tk.anggota.filter(function (a) { return a.divisi === 'Humas'; });
  var pubdok = tk.anggota.filter(function (a) { return a.divisi === 'Pubdok'; });

  var baganHTML = '<div class="bagan-org">'
    + '<div class="bagan-tingkat bagan-tingkat-dpk">'
    + '<div class="bagan-kartu bagan-dpk">'
    + '<img class="bagan-avatar" src="' + aman(tk.dpk.foto) + '" alt="' + aman(tk.dpk.nama) + '" loading="lazy" decoding="async">'
    + '<span class="bagan-info">'
    + '<span class="bagan-jabatan">' + aman(tk.dpk.jabatan) + '</span>'
    + '<span class="bagan-nama">' + aman(tk.dpk.nama) + '</span>'
    + '<span class="bagan-prodi">' + aman(tk.institusi) + '</span>'
    + '</span></div></div>'
    + '<div class="bagan-garis-v" aria-hidden="true"></div>'
    + '<div class="bagan-tingkat">'
    + '<p class="bagan-label-tingkat">Pengurus Inti</p>'
    + '<div class="bagan-baris bagan-baris-inti">' + inti.map(kartuStrukturAnggota).join('') + '</div>'
    + '</div>'
    + '<div class="bagan-garis-v" aria-hidden="true"></div>'
    + '<div class="bagan-divisi-grid">'
    + '<div class="bagan-divisi-kotak">'
    + '<p class="bagan-label-tingkat">Divisi Hubungan Masyarakat (Humas)</p>'
    + '<div class="bagan-baris-kolom">' + humas.map(kartuStrukturAnggota).join('') + '</div>'
    + '</div>'
    + '<div class="bagan-divisi-kotak">'
    + '<p class="bagan-label-tingkat">Divisi Publikasi &amp; Dokumentasi (Pubdok)</p>'
    + '<div class="bagan-baris-kolom">' + pubdok.map(kartuStrukturAnggota).join('') + '</div>'
    + '</div>'
    + '</div>'
    + '<p class="bagan-petunjuk">Klik kartu anggota mana saja untuk melihat rincian program kerja dan dokumentasinya.</p>'
    + '</div>';

  var prokerAktif = tabTimAktif !== 'struktur';

  return jejakRoti([{ judul: 'Beranda', tautan: '#/' }, { judul: 'Tim KKN' }])
    + '<div class="tim-kepala">'
    + '<span class="hero-eyebrow">' + ikon('users', true) + ' ' + aman(tk.tema) + ' &middot; Gelombang ' + aman(tk.gelombang) + '</span>'
    + '<h1>Tim KKN Kelurahan Lompoe</h1>'
    + '<p class="pengantar">Profil ' + tk.anggota.length + ' mahasiswa ' + aman(tk.institusi)
    + ' yang melaksanakan pendataan lapangan, pemetaan spasial, dan program kerja tematik perubahan iklim di '
    + aman(tk.lokasi) + ' tahun ' + aman(tk.tahun) + '.</p>'
    + '</div>'
    + '<div class="tab-baris" role="tablist" aria-label="Bagian halaman Tim KKN">'
    + '<button type="button" class="tab-tombol" role="tab" id="tab-proker" data-tab-tim="proker" '
    + 'aria-controls="panel-proker" aria-selected="' + (prokerAktif ? 'true' : 'false') + '">Program Kerja (' + tk.anggota.length + ')</button>'
    + '<button type="button" class="tab-tombol" role="tab" id="tab-struktur" data-tab-tim="struktur" '
    + 'aria-controls="panel-struktur" aria-selected="' + (prokerAktif ? 'false' : 'true') + '">Struktur Organisasi</button>'
    + '</div>'
    + '<section id="panel-proker" class="tab-panel" role="tabpanel" aria-labelledby="tab-proker"' + (prokerAktif ? '' : ' hidden') + '>'
    + '<div class="daftar-anggota">' + kartuAnggota + '</div>'
    + '</section>'
    + '<section id="panel-struktur" class="tab-panel" role="tabpanel" aria-labelledby="tab-struktur"' + (prokerAktif ? ' hidden' : '') + '>'
    + baganHTML
    + '</section>'
    + keretaFoto(
        tk.foto_tim,
        'tim',
        'kereta-persegi',
        'Galeri Tim KKN',
        'Potret swafoto, kebersamaan, dan kenangan Tim KKN Gelombang ' + tk.gelombang + ' di Kelurahan Lompoe.',
        ''
      );
}

function ambilDaftarLightbox(grup) {
  var tk = negara.timKkn;
  if (!tk) return [];
  if (grup === 'kegiatan') {
    return (tk.foto_kegiatan || []).map(function (f) { return { src: f.full, alt: f.alt }; });
  }
  if (grup === 'tim') {
    return (tk.foto_tim || []).map(function (f) { return { src: f.full, alt: f.alt }; });
  }
  if (grup && grup.indexOf('proker-') === 0) {
    var id = grup.slice(7);
    var m = (tk.anggota || []).filter(function (a) { return a.id === id; })[0];
    if (m) return (m.foto_proker || []).map(function (f) { return { src: f.src, alt: f.alt }; });
  }
  return [];
}

function pastikanLightbox() {
  if (typeof document === 'undefined' || !document.body || typeof document.createElement !== 'function') return null;
  var box = el('lightbox-kkn');
  if (box) return box;
  box = document.createElement('div');
  box.id = 'lightbox-kkn';
  box.className = 'lightbox';
  box.hidden = true;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'Pratinjau foto');
  box.innerHTML = '<div class="lightbox-latar" data-lb-tutup="1"></div>'
    + '<div class="lightbox-kotak">'
    + '<button type="button" class="lightbox-tutup" id="lb-tutup" aria-label="Tutup pratinjau">&times;</button>'
    + '<div class="lightbox-tahap">'
    + '<button type="button" class="lightbox-nav lightbox-kiri" id="lb-kiri" aria-label="Foto sebelumnya">&#8249;</button>'
    + '<img id="lb-gambar" src="" alt="">'
    + '<button type="button" class="lightbox-nav lightbox-kanan" id="lb-kanan" aria-label="Foto berikutnya">&#8250;</button>'
    + '</div>'
    + '<div class="lightbox-bawah">'
    + '<p class="lightbox-ket" id="lb-ket"></p>'
    + '<span class="lightbox-hitung" id="lb-hitung"></span>'
    + '</div></div>';
  document.body.appendChild(box);

  box.addEventListener('click', function (e) {
    if (e.target && e.target.getAttribute && e.target.getAttribute('data-lb-tutup')) tutupLightbox();
  });
  el('lb-tutup').addEventListener('click', tutupLightbox);
  el('lb-kiri').addEventListener('click', function () { geserLightbox(-1); });
  el('lb-kanan').addEventListener('click', function () { geserLightbox(1); });
  return box;
}

function tampilkanLightboxIndeks() {
  if (!lightboxDaftar.length) return;
  var item = lightboxDaftar[lightboxIndeks];
  var img = el('lb-gambar');
  var ket = el('lb-ket');
  var hit = el('lb-hitung');
  if (img) { img.src = item.src; img.alt = item.alt; }
  if (ket) ket.textContent = item.alt;
  if (hit) hit.textContent = (lightboxIndeks + 1) + ' / ' + lightboxDaftar.length;
  var kiri = el('lb-kiri');
  var kanan = el('lb-kanan');
  if (kiri) kiri.hidden = lightboxDaftar.length <= 1;
  if (kanan) kanan.hidden = lightboxDaftar.length <= 1;
}

function bukaLightbox(grup, idx) {
  var daftar = ambilDaftarLightbox(grup);
  if (!daftar.length) return;
  var box = pastikanLightbox();
  if (!box) return;
  lightboxDaftar = daftar;
  lightboxIndeks = Math.max(0, Math.min(daftar.length - 1, Number(idx) || 0));
  tampilkanLightboxIndeks();
  box.hidden = false;
  if (document.body && document.body.classList) document.body.classList.add('lightbox-terbuka');
  var t = el('lb-tutup');
  if (t && typeof t.focus === 'function') t.focus();
}

function geserLightbox(delta) {
  if (!lightboxDaftar.length) return;
  lightboxIndeks = (lightboxIndeks + delta + lightboxDaftar.length) % lightboxDaftar.length;
  tampilkanLightboxIndeks();
}

function tutupLightbox() {
  var box = el('lightbox-kkn');
  if (box) box.hidden = true;
  if (typeof document !== 'undefined' && document.body && document.body.classList) {
    document.body.classList.remove('lightbox-terbuka');
  }
}

// ---------------------------------------------------------------- metodologi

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
          + '<td class="angka"><span class="pil-gelombang">' + aman(s) + '</span></td></tr>';
      }).join('')
    + '</tbody></table></div>';
}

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
    var berbeda = sel.some(function (x) { return x.ada; }) && sel.some(function (x) { return !x.ada; });
    if (berbeda) beda++;
    return '<tr data-beda="' + (berbeda ? '1' : '0') + '"><td>' + aman(spek.judul) + '</td>'
      + sel.map(function (x) {
          return x.ada
            ? '<td class="ada" title="Ditanyakan"><span class="tanda tanda-ada">' + ikon('check', true) + '</span><span class="sr">ada</span></td>'
            : '<td class="tidak" title="Tidak ditanyakan"><span class="tanda tanda-tidak">' + ikon('minus', true) + '</span><span class="sr">tidak</span></td>';
        }).join('') + '</tr>';
  }).join('');

  return '<p>Dari ' + semua.length + ' variabel yang ditampilkan situs ini, <strong>'
    + beda + ' di antaranya tidak ditanyakan secara seragam</strong> di semua RW. '
    + 'Tabel ini dihitung langsung dari datanya, bukan diketik tangan, jadi selalu jujur.</p>'
    + '<div class="filter-baris">'
    + '<button type="button" class="pil-tautan aktif" data-matriks-filter="semua" aria-pressed="true">Semua ' + semua.length + ' variabel</button>'
    + '<button type="button" class="pil-tautan" data-matriks-filter="beda" aria-pressed="false">Hanya yang berbeda (' + beda + ')</button>'
    + '</div>'
    + '<div class="gulung"><table class="matriks tabel-lebar" id="tabel-matriks"><thead><tr><th>Variabel</th>'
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

  var c = negara.baris.filter(function (d) { return d._zona; })[0];
  var contoh = '';
  if (c) {
    contoh = '<div class="tabel-blok" id="met-contoh"><h3>Contoh perhitungan nyata</h3>'
      + '<p class="tabel-ket">Memakai satu rumah tangga yang benar-benar ada di data, kode <code>'
      + aman(c.kode_kk) + '</code>.</p>'
      + '<div class="gulung"><table><thead><tr><th>Variabel</th><th>Jawaban</th>'
      + '<th class="angka">Skor</th></tr></thead><tbody>'
      + '<tr><td>Pekerjaan</td><td>' + aman(c.pekerjaan_kk) + '</td><td class="angka">' + r.A[c.pekerjaan_kk] + '</td></tr>'
      + '<tr><td>Pendidikan</td><td>' + aman(c.pendidikan_kk) + '</td><td class="angka">' + r.B[c.pendidikan_kk] + '</td></tr>'
      + '<tr><td>Daya listrik</td><td>' + aman(c.daya_listrik) + '</td><td class="angka">' + r.C[c.daya_listrik] + '</td></tr>'
      + '<tr><td><strong>Jumlah</strong></td><td></td><td class="angka"><strong>' + c._skor + '</strong></td></tr></tbody></table></div>'
      + '<p class="kartu-meta">Skor <strong>' + c._skor + '</strong> masuk rentang <strong>'
      + aman(c._zona.replace('Zona Ekonomi ', '')) + '</strong>.</p></div>';
  }

  var sumber = negara.rw.map(function (kode) {
    var isi = negara.baris.filter(function (d) { return d.rw === kode; });
    var berzona = isi.filter(function (d) { return d._zona; }).length;
    return '<tr><td><a href="#/rw/' + aman(kode) + '"><strong>RW ' + aman(kode) + '</strong></a></td>'
      + '<td class="angka">' + angkaID(isi.length) + '</td>'
      + '<td>Gel. ' + aman(Object.keys(hitungPer(isi, 'gelombang_kkn')).sort().join(', ')) + '</td>'
      + '<td>' + (berzona ? '<span class="pil-status pil-status-hijau">Ya</span>'
                          : '<span class="pil-status pil-status-netral">Tidak, daya listrik tidak ditanyakan</span>') + '</td></tr>';
  }).join('');

  return jejakRoti([{ judul: 'Beranda', tautan: '#/' }, { judul: 'Metodologi' }])
    + '<h1>Metodologi</h1>'
    + '<div class="sambutan"><p>Halaman ini menjelaskan asal-usul setiap angka di situs ini. Rubrik yang ditampilkan '
    + 'di bawah <strong>dibaca langsung dari basis data yang sama</strong> dengan yang dipakai '
    + 'menghitung, sehingga mustahil berbeda dengan angka yang tampil di halaman RW.</p></div>'

    + '<div class="loncat-bar"><div class="loncat-bagian">'
    + '<button type="button" class="pil-tautan" data-gulir="met-zona">Zona Ekonomi</button>'
    + '<button type="button" class="pil-tautan" data-gulir="met-rubrik">Rubrik A-C</button>'
    + (c ? '<button type="button" class="pil-tautan" data-gulir="met-contoh">Contoh Hitung</button>' : '')
    + '<button type="button" class="pil-tautan" data-gulir="met-sumber">Sumber RW</button>'
    + '<button type="button" class="pil-tautan" data-gulir="met-matriks">Matriks Instrumen</button>'
    + '<button type="button" class="pil-tautan" data-gulir="met-privasi">Privasi &amp; Pemutakhiran</button>'
    + '</div></div>'

    + '<h2 id="met-zona">Zona ekonomi</h2>'
    + '<p>Zona menggambarkan kondisi ekonomi rumah tangga secara ringkas, disusun dari tiga '
    + 'variabel yang seluruhnya berupa data aktual hasil wawancara. Variabel pendapatan '
    + '<strong>tidak dipakai</strong> karena tidak ditanyakan pada seluruh RW, dan '
    + 'menurunkannya dari variabel lain akan menghasilkan angka yang tidak dapat '
    + 'dipertanggungjawabkan.</p>'
    + '<div class="rumus">'
    + '<div class="rumus-persamaan">Skor total = Pekerjaan + Pendidikan + Daya listrik</div>'
    + '<div>Rentang skor <strong>' + min + '</strong> sampai <strong>' + maks + '</strong> (dibaca langsung dari lembar Rubrik).</div>'
    + '<div class="ambang-baris">'
    + '<span class="label label-rendah">' + min + '-' + bawah + ': Rendah</span>'
    + '<span class="label label-menengah">' + (bawah + 1) + '-' + atas + ': Menengah</span>'
    + '<span class="label label-tinggi">' + (atas + 1) + '-' + maks + ': Tinggi</span>'
    + '</div></div>'

    + '<div id="met-rubrik">'
    + '<div class="tabel-blok"><h3>A. Skor pekerjaan</h3>' + tabelRubrik(r.A, 'Kategori pekerjaan') + '</div>'
    + '<div class="tabel-blok"><h3>B. Skor pendidikan</h3>' + tabelRubrik(r.B, 'Pendidikan terakhir') + '</div>'
    + '<div class="tabel-blok"><h3>C. Skor daya listrik</h3>' + tabelRubrik(r.C, 'Daya terpasang') + '</div>'
    + '</div>'
    + contoh

    + '<h2 id="met-sumber">Sumber data tiap RW</h2>'
    + '<div class="gulung"><table><thead><tr><th>Wilayah</th>'
    + '<th class="angka">Rumah tangga</th><th>Gelombang pendata</th><th>Diberi zona</th>'
    + '</tr></thead><tbody>' + sumber + '</tbody></table></div>'

    + '<h2 id="met-matriks">Perbedaan instrumen antar RW</h2>'
    + matriksInstrumen()
    + '<div class="catatan"><p><strong>Ini keterbatasan yang disampaikan terbuka, bukan '
    + 'kesalahan yang disembunyikan.</strong> Setiap gelombang KKN sebelumnya menyusun '
    + 'kuesionernya sendiri, sehingga sebagian pertanyaan berbeda. Data yang tidak pernah '
    + 'ditanyakan dibiarkan kosong, <strong>tidak diisi angka nol</strong>, karena nol berarti '
    + 'sudah ditanya dan jawabannya nol. Mulai gelombang yang memakai formulir terkunci, '
    + 'seluruh RW akan ditanyai hal yang sama.</p></div>'

    + '<div class="tata-kelola-grid" id="met-privasi">'
    + '<div class="tata-kelola-kartu"><h2>' + ikon('shield') + ' Perlindungan data warga</h2>'
    + '<p>Nama, nomor induk kependudukan, nomor kartu keluarga, dan alamat <strong>tidak '
    + 'pernah dikirim ke halaman ini</strong>. Keempatnya berhenti di basis data internal '
    + 'milik pemerintah kelurahan. Yang ditampilkan hanya angka gabungan dan kode rumah '
    + 'tangga yang tidak dapat ditelusuri ke orang tertentu.</p></div>'
    + '<div class="tata-kelola-kartu"><h2>' + ikon('refresh') + ' Pemutakhiran</h2>'
    + '<p>Halaman ini membaca basis data setiap kali dibuka, jadi angkanya mengikuti data '
    + 'terakhir yang dimasukkan petugas. Bila basis data sedang tidak dapat dijangkau, situs '
    + 'menampilkan salinan terakhir beserta keterangan tanggalnya di bagian atas halaman.</p></div>'
    + '</div>';
}

// ---------------------------------------------------------------- tabel RW

var TABEL = [
  { kolom: 'pekerjaan_kk', judul: 'Pekerjaan kepala keluarga', blok: 'A', grup: 'ekonomi' },
  { kolom: 'pendidikan_kk', judul: 'Pendidikan terakhir kepala keluarga', blok: 'B', grup: 'demografi' },
  { kolom: 'penghasilan_bulanan', judul: 'Penghasilan rumah tangga per bulan', grup: 'ekonomi',
    urut: ['Tidak berpenghasilan', 'Rp0 - Rp1.000.000', 'Rp1.000.001 - Rp3.000.000',
           'Di atas Rp3.000.000'] },
  { kolom: 'daya_listrik', judul: 'Daya listrik terpasang', blok: 'C', grup: 'ekonomi' },
  { kolom: 'status_bansos', judul: 'Status penerimaan bantuan sosial', grup: 'bansos',
    urut: ['Tidak Ada', 'Penerima', 'Double Assistance'] },
  { kolom: 'status_tempat_tinggal', judul: 'Status tempat tinggal', grup: 'perumahan' },
  { kolom: 'kelayakan_rumah', judul: 'Kelayakan bangunan rumah', urut: ['Layak', 'Tidak layak'], grup: 'perumahan' },
  { kolom: 'kelayakan_toilet', judul: 'Kelayakan jamban', urut: ['Layak', 'Tidak layak'], grup: 'perumahan' },
  { kolom: 'sanitasi_rumah_tangga', judul: 'Kondisi sanitasi rumah tangga', grup: 'perumahan',
    urut: ['Layak', 'Cukup layak', 'Kurang layak', 'Tidak layak', 'Tidak ada'] },
  { kolom: 'sumber_air', judul: 'Sumber air bersih utama', grup: 'perumahan' },
  { kolom: 'akses_air_bersih', judul: 'Akses air bersih', urut: ['Ya', 'Tidak'], grup: 'perumahan' },
  { kolom: 'status_imb', judul: 'Kepemilikan IMB atau PBG', urut: ['Ada', 'Tidak ada'], grup: 'perumahan' },
  { kolom: 'jenis_kelamin_kk', judul: 'Jenis kelamin kepala keluarga', grup: 'demografi' },
  { kolom: 'status_pernikahan_kk', judul: 'Status pernikahan kepala keluarga', grup: 'demografi',
    urut: ['Belum kawin', 'Kawin', 'Cerai hidup', 'Cerai mati'] },
  { kolom: 'agama_kk', judul: 'Agama kepala keluarga', grup: 'demografi' },
  { kolom: 'jumlah_anggota', judul: 'Jumlah anggota rumah tangga', angka: true, grup: 'demografi' }
];

var GRUP_RW = [
  { kunci: 'ekonomi', judul: 'Ekonomi & Pekerjaan' },
  { kunci: 'demografi', judul: 'Demografi & Pendidikan' },
  { kunci: 'perumahan', judul: 'Perumahan, Air & Sanitasi' },
  { kunci: 'bansos', judul: 'Bantuan Sosial' }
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

function tabelFrekuensi(isi, spek) {
  var terisi = isi.filter(function (d) { return (d[spek.kolom] || '') !== ''; });
  if (!terisi.length) return '';

  var h = {};
  terisi.forEach(function (d) { var v = d[spek.kolom]; h[v] = (h[v] || 0) + 1; });

  var kunci = Object.keys(h);
  var urut;
  if (spek.blok && negara.rubrik[spek.blok]) {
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

  var rasio = isi.length ? (terisi.length / isi.length) : 1;
  var lencanaKurang = rasio < 0.8
    ? '<span class="pil-status pil-status-kuning">Terisi ' + Math.round(rasio * 100)
      + '% (' + angkaID(terisi.length) + '/' + angkaID(isi.length) + ' KK)</span>'
    : '';
  var ket = terisi.length === isi.length
    ? 'Seluruh ' + angkaID(isi.length) + ' rumah tangga menjawab.'
    : 'Terisi ' + angkaID(terisi.length) + ' dari ' + angkaID(isi.length)
      + ' rumah tangga. Persentase dihitung dari yang terisi saja.';

  return '<div class="tabel-blok" data-judul="' + aman(spek.judul.toLowerCase()) + '">'
    + '<div class="tabel-blok-kepala"><h3>' + aman(spek.judul) + '</h3>' + lencanaKurang + '</div>'
    + '<p class="tabel-ket">' + ket + '</p>'
    + '<div class="gulung"><table><thead><tr><th>' + aman(spek.judul) + '</th>'
    + '<th class="angka">Rumah tangga</th><th class="angka">Persen</th>'
    + '<th class="bilah-sel"><span class="sr">Proporsi</span></th></tr></thead>'
    + '<tbody>' + barisTabel(pasangan, terisi.length, rasio < 0.5) + '</tbody></table></div></div>';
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

  return '<div class="tabel-blok" data-judul="bantuan sosial yang diterima pkh bpnt rastra cpp bpjs">'
    + '<h3>Bantuan sosial yang diterima</h3>'
    + '<p class="tabel-ket">Satu rumah tangga dapat menerima lebih dari satu program, '
    + 'sehingga persentasenya tidak berjumlah 100 persen.'
    + (belum.length ? ' Program berikut tidak ditanyakan pada RW ini: '
        + aman(belum.map(function (b) { return b[1].split(' (')[0]; }).join(', ')) + '.' : '')
    + '</p>'
    + '<div class="gulung"><table><thead><tr><th>Program</th>'
    + '<th class="angka">Penerima</th><th class="angka">Persen</th>'
    + '<th class="bilah-sel"><span class="sr">Proporsi</span></th></tr></thead>'
    + '<tbody>' + barisTabel(pasangan, isi.length) + '</tbody></table></div></div>';
}

function kelengkapan(isi) {
  var semua = TABEL.concat(BANSOS.map(function (b) { return { kolom: b[0], judul: b[1] }; }));
  var adaCount = 0;
  var butir = semua.map(function (spek) {
    var ada = isi.some(function (d) { return (d[spek.kolom] || '') !== ''; });
    if (ada) adaCount++;
    return '<li><span class="tanda ' + (ada ? 'tanda-ada">' + ikon('check', true) : 'tanda-tidak">' + ikon('minus', true))
      + '</span><span>' + aman(spek.judul) + (ada ? '' : ' <em>(tidak ditanyakan)</em>') + '</span></li>';
  }).join('');
  return '<h2 id="bag-kelengkapan">Kelengkapan variabel (' + adaCount + '/' + semua.length + ')</h2>'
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

  var pindahRW = '<div class="pindah-rw" aria-label="Pindah RW">'
    + negara.rw.map(function (r) {
        return '<a class="pil-tautan' + (r === kode ? ' aktif' : '') + '" href="#/rw/' + aman(r) + '">RW ' + aman(r) + '</a>';
      }).join('')
    + '</div>';

  var kartu = '<div class="kartu"><div class="kartu-kepala"><span>Rumah Tangga</span><span class="kartu-ikon">' + ikon('home') + '</span></div>'
    + '<span class="kartu-angka">' + angkaID(isi.length) + '</span>'
    + '<span class="kartu-label">kepala keluarga</span></div>';
  if (jiwa) {
    kartu += '<div class="kartu"><div class="kartu-kepala"><span>Penduduk</span><span class="kartu-ikon">' + ikon('users') + '</span></div>'
      + '<span class="kartu-angka">' + angkaID(jiwa) + '</span>'
      + '<span class="kartu-label">jiwa tercatat</span></div>'
      + '<div class="kartu"><div class="kartu-kepala"><span>Rata-rata</span><span class="kartu-ikon">' + ikon('layers') + '</span></div>'
      + '<span class="kartu-angka">' + (jiwa / punyaJiwa).toFixed(2).replace('.', ',') + '</span>'
      + '<span class="kartu-label">jiwa per rumah tangga</span></div>';
  }
  var gelList = Object.keys(hitungPer(isi, 'gelombang_kkn')).sort();
  kartu += '<div class="kartu"><div class="kartu-kepala"><span>Gelombang KKN</span><span class="kartu-ikon">' + ikon('book') + '</span></div>'
    + '<div class="gelombang-deret">' + gelList.map(function (g) {
        return '<span class="pil-gelombang">Gel. ' + aman(g) + '</span>';
      }).join('') + '</div>'
    + '<span class="kartu-label">gelombang KKN pendata</span></div>';

  var isiZona;
  if (berzona.length) {
    var h = hitungPer(berzona, '_zona');
    var pasangan = ZONA.map(function (z) { return [z.replace('Zona Ekonomi ', ''), h[z] || 0]; });
    var bilahSegmen = '<div class="bilah-zona" aria-hidden="true">'
      + pasangan.map(function (p, i) {
          var kls = ['rendah', 'menengah', 'tinggi'][i];
          var pct = (100 * p[1] / berzona.length).toFixed(1);
          return '<span style="width:' + pct + '%;background:var(--zona-' + kls + ')" title="' + aman(p[0]) + ': ' + pct + '%"></span>';
        }).join('')
      + '</div>';
    isiZona = '<div class="tabel-blok" id="bag-zona"><h2>Sebaran zona ekonomi</h2>'
      + '<p class="tabel-ket">Dihitung dari pekerjaan, pendidikan, dan daya listrik, '
      + 'memakai rubrik yang tersimpan di Google Sheets. Mengubah satu angka di rubrik '
      + 'langsung mengubah tabel ini.</p>'
      + bilahSegmen
      + '<div class="gulung"><table><thead><tr><th>Zona</th>'
      + '<th class="angka">Rumah tangga</th><th class="angka">Persen</th>'
      + '<th class="bilah-sel"><span class="sr">Proporsi</span></th></tr></thead><tbody>'
      + pasangan.map(function (p, i) {
          var kls = ['rendah', 'menengah', 'tinggi'][i];
          var lebar = 100 * p[1] / berzona.length;
          return '<tr><td><span class="label label-' + kls + '">' + aman(p[0]) + '</span></td>'
            + '<td class="angka">' + angkaID(p[1]) + '</td>'
            + '<td class="angka">' + persenID(p[1], berzona.length) + '</td>'
            + '<td class="bilah-sel"><span class="bilah" style="--lebar:'
            + lebar.toFixed(1) + '%;background:var(--zona-' + kls + ')"></span></td></tr>';
        }).join('')
      + '</tbody></table></div></div>';
  } else {
    isiZona = '<div class="catatan" id="bag-zona"><p><strong>RW ini ditampilkan tanpa zona ekonomi.</strong> '
      + 'Instrumen pendataannya tidak menanyakan daya listrik, salah satu dari tiga variabel '
      + 'pembentuk zona. Menggantinya dengan variabel lain akan menghasilkan angka yang '
      + 'terlihat sebanding padahal tidak, jadi sengaja tidak dilakukan.</p></div>';
  }

  var bagianTabel = [];
  var tombolLoncat = [];
  if (berzona.length) tombolLoncat.push('<button type="button" class="pil-tautan" data-gulir="bag-zona">Zona Ekonomi</button>');

  GRUP_RW.forEach(function (g) {
    var htmlGrup = TABEL.filter(function (s) { return s.grup === g.kunci; })
      .map(function (s) { return tabelFrekuensi(isi, s); }).join('');
    if (g.kunci === 'bansos') htmlGrup += tabelBansos(isi);
    if (htmlGrup) {
      bagianTabel.push('<section class="seksi-rw" id="bag-' + g.kunci + '"><h2>' + aman(g.judul) + '</h2>' + htmlGrup + '</section>');
      tombolLoncat.push('<button type="button" class="pil-tautan" data-gulir="bag-' + g.kunci + '">' + aman(g.judul) + '</button>');
    }
  });
  tombolLoncat.push('<button type="button" class="pil-tautan" data-gulir="bag-kelengkapan">Kelengkapan</button>');

  return jejakRoti([{ judul: 'Beranda', tautan: '#/' }, { judul: 'Data RW', tautan: '#/rw' }, { judul: 'RW ' + kode }])
    + '<div class="kepala-halaman"><h1>RW ' + aman(kode) + '</h1>' + pindahRW + '</div>'
    + '<div class="kartu-baris">' + kartu + '</div>'
    + '<div class="loncat-bar">'
    + '<div class="loncat-bagian">' + tombolLoncat.join('') + '</div>'
    + '<input type="search" class="cari-variabel" id="cari-variabel" placeholder="Cari variabel di RW ' + aman(kode) + '..." aria-label="Cari variabel">'
    + '</div>'
    + isiZona
    + '<p class="tabel-ket">Tabel di bawah hanya menampilkan variabel yang memang ditanyakan pada RW ini. '
    + 'Variabel yang tidak pernah ditanyakan tidak dimunculkan sebagai angka nol.</p>'
    + bagianTabel.join('')
    + kelengkapan(isi);
}

// ---------------------------------------------------------------- wadah peta interaktif (Stage 5.2)

function wadahPetaInteraktif(opsi) {
  var w = opsi.lebar || 1800, h = opsi.tinggi || 1391;
  return '<div class="ruang-peta">'
    + '<div class="peta-panel" id="peta-panel">'
    + '<div class="peta-alat">'
    + '<div class="peta-alat-grup">'
    + '<button type="button" class="tombol-peta" data-peta-aksi="besar" aria-label="Perbesar peta" title="Perbesar">' + ikon('zoomIn', true) + ' <span>Perbesar</span></button>'
    + '<button type="button" class="tombol-peta" data-peta-aksi="kecil" aria-label="Perkecil peta" title="Perkecil">' + ikon('zoomOut', true) + '</button>'
    + '<button type="button" class="tombol-peta" data-peta-aksi="ulang" aria-label="Atur ulang tampilan peta" title="Atur ulang">' + ikon('reset', true) + '</button>'
    + '<button type="button" class="tombol-peta" data-peta-aksi="penuh" aria-label="Layar penuh" title="Layar penuh">' + ikon('expand', true) + '</button>'
    + '</div>'
    + '<a class="tombol-peta tombol-peta-unduh" href="' + aman(opsi.unduh) + '" download>'
    + ikon('download', true) + ' Unduh Peta (' + aman(opsi.skala) + ')</a>'
    + '</div>'
    + '<div class="peta-kanvas" id="peta-kanvas">'
    + '<img id="peta-gambar" src="' + aman(opsi.gambar) + '" width="' + w + '" height="' + h
    + '" alt="' + aman(opsi.alt) + '">'
    + '</div>'
    + '<div class="peta-kaki">' + aman(opsi.keterangan)
    + ' Gunakan tombol di atas atau geser gambar untuk memperbesar, atau '
    + '<a href="' + aman(opsi.unduh) + '" target="_blank" rel="noopener">buka berkas penuh di tab baru</a>.'
    + '</div></div>'
    + '<aside class="peta-samping">' + opsi.samping + '</aside>'
    + '</div>';
}

// ---------------------------------------------------------------- peta sampah, wilayah, batas, kerentanan

function labelTipeCakupan(kode) {
  if (kode === 'jalan') return 'Ruas Jalan';
  if (kode === 'kawasan') return 'Kawasan Perumahan';
  if (kode === 'jalan+kawasan') return 'Ruas Jalan & Kawasan';
  return kode || '-';
}

function halamanSampah() {
  var c = KONFIG.cakupan;
  var r = negara.rute;
  var WARNA = { 'Setiap hari': '#7ac043', '2 hari sekali': '#f2e02e', '3 hari sekali': '#e8302a' };

  var kartu = '';
  if (r && r.per_frekuensi) {
    kartu = '<div class="kartu-baris">'
      + '<div class="kartu"><div class="kartu-kepala"><span>Total Rute</span><span class="kartu-ikon">' + ikon('truck') + '</span></div>'
      + '<span class="kartu-angka">' + angkaID(r.jumlah) + '</span>'
      + '<span class="kartu-label">rute terdata</span></div>'
      + r.per_frekuensi.map(function (f) {
          return '<div class="kartu"><span class="kartu-angka">' + angkaID(f.jumlah)
            + '</span><span class="kartu-label">' + aman(f.label) + '</span></div>';
        }).join('')
      + '</div>';
  }

  var legenda = '<h2>Cara membaca peta</h2><ul class="legenda">'
    + Object.keys(WARNA).map(function (k) {
        return '<li><span class="garis" style="background:' + WARNA[k] + '"></span>'
          + '<span>Rute pengangkutan <strong>' + aman(k.toLowerCase()) + '</strong></span></li>';
      }).join('')
    + '<li><span class="petak"></span><span>Kawasan perumahan yang dilewati angkutan sampah</span></li>'
    + '<li><span class="garis garis-putus"></span><span>Batas administrasi kelurahan</span></li></ul>';

  var sumber = (r && r.sumber && r.sumber.length)
    ? '<p class="tabel-ket">Skala 1:18.500. Sumber: ' + r.sumber.map(aman).join('; ') + '.</p>'
    : '<p class="tabel-ket">Skala 1:18.500.</p>';

  var tabel = '';
  if (r && r.rute && r.rute.length) {
    var tombolFilter = '<div class="filter-baris">'
      + '<button type="button" class="pil-tautan aktif" data-rute-filter="semua" aria-pressed="true">Semua (' + angkaID(r.rute.length) + ')</button>'
      + (r.per_frekuensi ? r.per_frekuensi.map(function (f) {
          return '<button type="button" class="pil-tautan" data-rute-filter="' + aman(f.label)
            + '" aria-pressed="false">' + aman(f.label) + ' (' + angkaID(f.jumlah) + ')</button>';
        }).join('') : '')
      + '</div>';

    tabel = '<h2>Daftar rute pengangkutan</h2>'
      + '<p class="tabel-ket">Frekuensi di tabel ini memakai istilah yang sama dengan legenda peta.</p>'
      + tombolFilter
      + '<div class="gulung"><table id="tabel-rute"><thead><tr>'
      + '<th>Jalan atau kawasan</th><th>Penjemputan</th><th>Bentuk cakupan</th>'
      + '</tr></thead><tbody>'
      + r.rute.map(function (d) {
          var w = WARNA[d.legenda] || 'transparent';
          var leg = d.legenda || d.frekuensi;
          return '<tr data-frekuensi="' + aman(leg) + '"><td>' + aman(d.jalan_cakupan) + '</td>'
            + '<td><span class="titik" style="background:' + w + '"></span>' + aman(leg) + '</td>'
            + '<td>' + aman(labelTipeCakupan(d.tipe_cakupan)) + '</td></tr>';
        }).join('')
      + '</tbody></table></div>';
  }

  return jejakRoti([{ judul: 'Beranda', tautan: '#/' }, { judul: 'Peta Wilayah', tautan: '#/peta' }, { judul: 'Cakupan Layanan Sampah' }])
    + '<h1>Cakupan Layanan Jemput Sampah</h1>'
    + '<div class="sambutan"><p>Peta di bawah menunjukkan jangkauan layanan jemput sampah di Kelurahan Lompoe. '
    + 'Seluruh jalan di dalam batas kelurahan termasuk cakupan layanan; yang membedakan '
    + 'adalah seberapa sering sampah dijemput.</p></div>'
    + kartu
    + wadahPetaInteraktif({
        gambar: c.peta, unduh: c.petaPenuh, skala: '1:18.500', lebar: 1800, tinggi: 1274,
        alt: 'Peta layanan angkutan sampah Kelurahan Lompoe berskala 1 banding 18.500.',
        keterangan: 'Peta Layanan Angkutan Sampah Kelurahan Lompoe, skala 1:18.500.',
        samping: legenda + sumber
      })
    + tabel
    + '<h2>Yang perlu diperhatikan</h2>'
    + '<div class="catatan">'
    + '<p>Peta ini menggambarkan <strong>rute pengangkutan</strong>, yaitu jalan yang '
    + 'dilalui kendaraan angkutan sampah beserta seberapa sering. Rumah yang tidak persis '
    + 'berada di garis rute umumnya tetap terlayani lewat titik kumpul terdekat.</p>'
    + '<p>Keadaan di lapangan dapat berubah, misalnya karena kendaraan sedang diperbaiki '
    + 'atau jalan tidak dapat dilalui. Peta menggambarkan jadwal yang seharusnya, bukan '
    + 'jaminan harian.</p></div>';
}

function desimal(n, digit) {
  return Number(n).toFixed(digit == null ? 2 : digit).replace('.', ',');
}

function halamanPeta() {
  var punyaKerentanan = !!(negara.kerentanan && negara.kerentanan.rw && negara.kerentanan.rw.length);
  var punyaBatas = !!(negara.batas && negara.batas.gambar);
  var jumlah = 1 + (punyaKerentanan ? 1 : 0) + (punyaBatas ? 1 : 0);
  var kataJumlah = jumlah === 3 ? 'Tiga' : (jumlah === 2 ? 'Dua' : 'Satu');

  var kartu = '<a class="kartu-peta" href="#/sampah">'
    + '<div class="kartu-peta-bingkai"><img src="' + aman(KONFIG.cakupan.peta) + '" width="1800" height="1274" alt="Pratinjau peta layanan angkutan sampah Kelurahan Lompoe" loading="lazy"></div>'
    + '<div class="kartu-peta-isi"><span class="kartu-peta-judul">Cakupan Layanan Sampah</span>'
    + '<span class="kartu-peta-anak">Rute dan frekuensi penjemputan sampah rumah tangga</span>'
    + '<div class="kartu-peta-meta"><span class="pil-status pil-status-hijau">Skala 1:18.500</span><span class="pil-status pil-status-netral">DLH Parepare</span></div></div></a>';

  if (punyaKerentanan) {
    var k = negara.kerentanan;
    kartu += '<a class="kartu-peta" href="#/kerentanan">'
      + '<div class="kartu-peta-bingkai"><img src="' + aman(k.gambar) + '" width="1800" height="1391" alt="Pratinjau peta kerentanan wilayah per RW" loading="lazy"></div>'
      + '<div class="kartu-peta-isi"><span class="kartu-peta-judul">Kerentanan Wilayah</span>'
      + '<span class="kartu-peta-anak">Tingkat kerentanan iklim (V) dan potensi dampak (PI) tiap RW</span>'
      + '<div class="kartu-peta-meta"><span class="pil-status pil-status-hijau">Skala ' + aman(k.skala) + '</span><span class="pil-status pil-status-netral">SIDIK ' + angkaID(k.jumlah_rw) + ' RW</span></div></div></a>';
  }

  if (punyaBatas) {
    kartu += '<a class="kartu-peta" href="#/batas-rw">'
      + '<div class="kartu-peta-bingkai"><img src="' + aman(negara.batas.gambar) + '" width="1800" height="1391" alt="Pratinjau peta batas RW Kelurahan Lompoe" loading="lazy"></div>'
      + '<div class="kartu-peta-isi"><span class="kartu-peta-judul">Batas RW</span>'
      + '<span class="kartu-peta-anak">Pembagian administratif Kelurahan Lompoe ke dalam 10 RW</span>'
      + '<div class="kartu-peta-meta"><span class="pil-status pil-status-hijau">Skala ' + aman(negara.batas.skala) + '</span><span class="pil-status pil-status-netral">Ina-Geoportal</span></div></div></a>';
  }

  return jejakRoti([{ judul: 'Beranda', tautan: '#/' }, { judul: 'Peta Wilayah' }])
    + '<h1>Peta Wilayah</h1>'
    + '<div class="sambutan">'
    + '<p>' + kataJumlah + ' peta wilayah berikut menjawab pertanyaan yang berbeda tentang Kelurahan Lompoe. '
    + '<strong>Peta cakupan layanan sampah</strong> menunjukkan rute dan jadwal penjemputan, '
    + (punyaKerentanan ? '<strong>peta kerentanan wilayah</strong> memetakan tingkat kerentanan iklim tiap RW, ' : '')
    + (punyaBatas ? 'dan <strong>peta batas RW</strong> menjadi acuan pembagian administratif seluruh peta lainnya.' : '')
    + '</p><p>Masing-masing berasal dari sumber dan metode berbeda, sehingga angkanya tidak dapat dijumlahkan melainkan dibaca berdampingan.</p></div>'
    + '<div class="petak-peta">' + kartu + '</div>';
}

function halamanBatasRW() {
  var b = negara.batas;
  if (!b || !b.gambar) {
    return '<h1>Batas RW</h1><div class="catatan"><p>Peta batas RW belum dapat dimuat. '
      + 'Berkas <code>data/peta-batas-rw.json</code> tidak terbaca.</p></div>';
  }

  var kurang = b.jumlah_rw_kelurahan - b.rw_di_legenda;
  var samping = '<h2>Keterangan peta</h2>'
    + '<p class="tabel-ket">Skala peta <strong>' + aman(b.skala) + '</strong>. Mencakup '
    + angkaID(b.jumlah_rw_kelurahan) + ' rukun warga di Kelurahan Lompoe.</p>'
    + (kurang > 0
        ? '<div class="catatan catatan-peringatan"><p><strong>Keterbukaan legenda:</strong> '
          + 'Legenda pada gambar peta hanya mencantumkan ' + angkaID(b.rw_di_legenda) + ' dari '
          + angkaID(b.jumlah_rw_kelurahan) + ' RW, sedangkan wilayah dan label seluruh RW tetap '
          + 'tergambar utuh pada peta. Ini adalah kekurangan berkas sumber dan direkomendasikan '
          + 'untuk dilengkapi pada pemutakhiran berikutnya.</p></div>'
        : '')
    + '<p class="tabel-ket">Sumber: ' + b.sumber.map(aman).join('; ') + '.</p>'
    + '<p class="kartu-tautan"><a href="#/peta">Lihat seluruh peta wilayah ' + ikon('arrowRight', true) + '</a></p>';

  return jejakRoti([{ judul: 'Beranda', tautan: '#/' }, { judul: 'Peta Wilayah', tautan: '#/peta' }, { judul: 'Batas RW' }])
    + '<h1>' + aman(b.judul) + '</h1>'
    + '<div class="sambutan"><p>Peta ini menunjukkan pembagian wilayah Kelurahan Lompoe ke dalam '
    + angkaID(b.jumlah_rw_kelurahan) + ' rukun warga. Batas inilah yang dipakai memotong '
    + 'wilayah pada peta kerentanan maupun peta risiko bencana.</p></div>'
    + wadahPetaInteraktif({
        gambar: b.gambar, unduh: b.unduh, skala: b.skala, lebar: 1800, tinggi: 1391,
        alt: b.judul + ', skala ' + b.skala + '. Tiap RW diwarnai berbeda dan diberi label nomornya di atas citra satelit.',
        keterangan: b.judul + ', skala ' + b.skala + '.',
        samping: samping
      });
}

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

function bangunBarisKerentanan(k, warna) {
  var daftar = k.rw.slice().sort(function (a, b) {
    var mul = urutKerentanan.arah === 'asc' ? 1 : -1;
    if (urutKerentanan.kunci === 'rw') return (Number(a.rw) - Number(b.rw)) * mul;
    if (urutKerentanan.kunci === 'v') return (a.indeks_kerentanan - b.indeks_kerentanan) * mul;
    return (a.indeks_potensi_dampak - b.indeks_potensi_dampak) * mul;
  });

  return daftar.map(function (d) {
    var kode3 = String(d.rw);
    while (kode3.length < 3) kode3 = '0' + kode3;
    var adaSurvey = negara.rw.indexOf(kode3) !== -1;
    var tautanKK = adaSurvey ? ' <a class="pil-tautan" href="#/rw/' + aman(kode3) + '">Data KK</a>' : '';
    var selisih = Math.abs(d.peringkat_v - d.peringkat_pi);
    var lencanaGeser = selisih >= 2
      ? ' <span class="pil-status pil-status-kuning" title="Selisih peringkat V dan PI">#' + d.peringkat_v + ' V &rarr; #' + d.peringkat_pi + ' PI</span>'
      : '';
    return '<tr><td><strong>RW ' + aman(d.rw) + '</strong>' + tautanKK + lencanaGeser + '</td>'
      + '<td class="angka">' + angkaID(d.n_sampel) + '</td>'
      + '<td class="angka">' + desimal(d.indeks_kerentanan) + '</td>'
      + '<td class="angka">' + angkaID(d.peringkat_v) + '</td>'
      + '<td class="angka">' + desimal(d.indeks_potensi_dampak) + '</td>'
      + '<td class="angka">' + angkaID(d.peringkat_pi) + '</td>'
      + '<td><span class="label" style="background:' + aman(warna[d.kelas] || '#888')
      + ';color:#14221d">' + aman(d.kelas) + '</span></td></tr>';
  }).join('');
}

function halamanKerentanan() {
  var k = negara.kerentanan;
  if (!k || !k.rw || !k.rw.length) {
    return '<h1>Kerentanan Wilayah</h1>'
      + '<div class="catatan"><p>Data petanya belum dapat dimuat. Berkas '
      + '<code>data/peta-kerentanan.json</code> tidak terbaca.</p></div>';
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
          + '<span class="kartu-label">RW kerentanan ' + aman(n.toLowerCase()) + '</span></div>';
      }).join('')
    + '</div>';

  var legenda = '<h2>Cara membaca peta</h2>'
    + '<p class="tabel-ket">Warna dan rentang angka disalin langsung dari legenda gambar peta.</p>'
    + '<ul class="legenda">'
    + k.legenda.map(function (l) {
        return '<li><span class="kotak" style="background:' + aman(l.warna) + '"></span>'
          + '<span>Kerentanan <strong>' + aman(l.label.toLowerCase()) + '</strong>, indeks '
          + aman(l.rentang) + '</span></li>';
      }).join('')
    + '</ul>'
    + '<p class="tabel-ket">Skala peta ' + aman(k.skala) + '. Sumber: ' + k.sumber.map(aman).join('; ') + '.</p>';

  var sortAttr = function (kunci) {
    if (urutKerentanan.kunci !== kunci) return 'none';
    return urutKerentanan.arah === 'asc' ? 'ascending' : 'descending';
  };

  var tabel = '<h2>Indeks tiap RW</h2>'
    + '<p class="tabel-ket">Klik judul kolom Wilayah, Kerentanan (V), atau Potensi dampak (PI) untuk mengurutkan. '
    + 'RW yang sudah memiliki sensus rumah tangga ditautkan langsung ke halaman Data KK.</p>'
    + '<div class="gulung"><table class="tabel-lebar" id="tabel-kerentanan"><thead><tr>'
    + '<th aria-sort="' + sortAttr('rw') + '"><button type="button" class="tombol-urut" data-urut="rw">Wilayah &#8597;</button></th>'
    + '<th class="angka">Sampel</th>'
    + '<th class="angka" aria-sort="' + sortAttr('v') + '"><button type="button" class="tombol-urut" data-urut="v">Kerentanan (V) &#8597;</button></th>'
    + '<th class="angka">Peringkat V</th>'
    + '<th class="angka" aria-sort="' + sortAttr('pi') + '"><button type="button" class="tombol-urut" data-urut="pi">Potensi dampak (PI) &#8597;</button></th>'
    + '<th class="angka">Peringkat PI</th>'
    + '<th>Kelas</th></tr></thead><tbody id="isi-kerentanan">' + bangunBarisKerentanan(k, warna) + '</tbody></table></div>';

  return jejakRoti([{ judul: 'Beranda', tautan: '#/' }, { judul: 'Peta Wilayah', tautan: '#/peta' }, { judul: 'Kerentanan Wilayah' }])
    + '<h1>' + aman(k.judul) + '</h1>'
    + '<div class="sambutan"><p>Peta ini menunjukkan tingkat kerentanan tiap RW di Kelurahan Lompoe terhadap '
    + 'dampak perubahan iklim. Warna yang lebih merah berarti kerentanannya lebih tinggi. '
    + 'Penilaian dilakukan pada satuan <strong>RW</strong>, bukan per rumah tangga.</p></div>'
    + kartu
    + wadahPetaInteraktif({
        gambar: k.gambar, unduh: k.unduh, skala: k.skala, lebar: 1800, tinggi: 1391,
        alt: k.judul + ' di Kelurahan Lompoe, skala ' + k.skala + '.',
        keterangan: k.judul + ', skala ' + k.skala + '.',
        samping: legenda
      })
    + tabel
    + '<h2>Dua angka yang perlu dibaca bersama</h2>'
    + '<div class="catatan">'
    + '<p><strong>V adalah kerentanan wilayah itu sendiri</strong>, disusun dari seberapa '
    + 'peka warganya terhadap gangguan dan seberapa besar kemampuannya bertahan. '
    + '<strong>PI adalah potensi dampaknya</strong>, yaitu V dipadukan dengan seberapa besar '
    + 'wilayah itu terpapar. Pewarnaan peta memakai PI.</p>'
    + '<p>Keduanya tidak selalu searah, dan perbedaannya bermakna. ' + contohSelisih() + ' '
    + 'Membaca satu angka saja akan menghilangkan nuansa itu, karena itu keduanya '
    + 'disajikan berdampingan pada tabel di atas.</p></div>'
    + '<h2>Yang perlu diperhatikan</h2>'
    + '<div class="catatan">'
    + '<p><strong>Peta ini berasal dari survei yang berbeda dengan pendataan SIDAK-EcoGreen.</strong> '
    + 'Angkanya dihitung dari survei kerentanan iklim terhadap ' + angkaID(k.jumlah_sampel)
    + ' rumah tangga yang tersebar di ' + angkaID(k.jumlah_rw)
    + ' RW sebagai <strong>sampel</strong>, bukan sensus.</p>'
    + '<p><strong>Kerentanan wilayah bukan zona ekonomi.</strong> Zona ekonomi dihitung per rumah tangga '
    + 'dari pekerjaan, pendidikan, dan daya listrik. Kerentanan pada halaman ini dihitung per RW dari '
    + 'keterpaparan, kepekaan, dan kapasitas adaptasi. Keduanya tidak dapat dibandingkan langsung maupun dijumlahkan.</p>'
    + '<p><strong>Kelas adalah pembagian, bukan batas alam.</strong> RW yang nilainya berdekatan dengan '
    + 'ambang dapat berpindah kelas karena selisih kecil, jadi perhatikan angkanya.</p></div>'
    + '<p><a href="#/peta">Lihat seluruh peta wilayah</a></p>';
}

// ---------------------------------------------------------------- peta risiko bencana (Stage 6)

function bencanaBelumSiap() {
  return '<h1>Peta Risiko Bencana</h1>'
    + '<div class="catatan"><p>Daftar petanya belum dapat dimuat. Berkas '
    + '<code>data/peta-bencana.json</code> tidak terbaca.</p></div>';
}

function legendaBencana() {
  var b = negara.bencana;
  var dariBawah = b.legenda.map(function (l) { return l.warna; }).slice().reverse();
  return '<h2>Cara membaca peta</h2>'
    + '<p class="tabel-ket">Warna berikut disalin dari legenda pada gambar petanya.</p>'
    + '<div class="tangga">'
    + '<span class="tangga-bilah" style="--tangga:linear-gradient(to top, ' + dariBawah.join(', ') + ')"></span>'
    + '<ul class="tangga-label">'
    + b.legenda.map(function (l) {
        return '<li><span class="kotak" style="background:' + aman(l.warna) + '"></span>'
          + '<span>' + aman(l.label) + '</span></li>';
      }).join('')
    + '</ul></div>'
    + '<ul class="legenda">'
    + '<li><span class="garis" style="background:#ff4df0"></span><span>Batas RW Kelurahan Lompoe</span></li>'
    + '<li><span class="garis" style="background:#8b1a1a"></span><span>Batas wilayah administrasi desa atau kelurahan</span></li>'
    + '</ul>';
}

function sumberBencana() {
  var b = negara.bencana;
  return '<p class="tabel-ket">Skala peta ' + aman(b.skala) + '. Sumber: '
    + b.sumber.map(aman).join('; ') + '.</p>';
}

function catatanBencana() {
  return '<div class="catatan">'
    + '<p><strong>Peta ini berasal dari model nasional, bukan dari survei lapangan.</strong> '
    + 'Tingkatannya dihitung INARISK milik Badan Nasional Penanggulangan Bencana untuk '
    + 'seluruh Indonesia, lalu dipotong mengikuti batas Kelurahan Lompoe.</p>'
    + '<p><strong>Peta ini bukan peta kerentanan wilayah.</strong> Peta di halaman ini berasal dari model '
    + 'nasional, sedangkan kerentanan wilayah dihitung dari wawancara rumah tangga di lapangan. '
    + 'Angkanya tidak dapat dibandingkan langsung, dan tidak boleh dijumlahkan.'
    + (negara.kerentanan && negara.kerentanan.rw && negara.kerentanan.rw.length
        ? ' Peta kerentanan wilayah ada di <a href="#/kerentanan">halaman tersendiri</a>.' : '')
    + '</p></div>';
}

function halamanBencana() {
  var b = negara.bencana;
  if (!b || !b.peta || !b.peta.length) return bencanaBelumSiap();

  var kartu = b.peta.map(function (p) {
    var klsPil = p.jenis === 'kerentanan' ? 'pil-status-kuning' : 'pil-status-merah';
    var teksPil = p.jenis === 'kerentanan' ? 'Kerentanan' : 'Risiko Bencana';
    return '<a class="kartu-peta" href="#/bencana/' + aman(p.slug) + '">'
      + '<div class="kartu-peta-bingkai"><img src="' + aman(p.gambar) + '" width="1800" height="1391" alt="Pratinjau ' + aman(p.judul) + ' di Kelurahan Lompoe" loading="lazy"></div>'
      + '<div class="kartu-peta-isi"><span class="kartu-peta-judul">' + aman(p.menu) + '</span>'
      + '<span class="kartu-peta-anak">' + aman(p.judul) + '</span>'
      + '<div class="kartu-peta-meta"><span class="pil-status ' + klsPil + '">' + teksPil + '</span>'
      + '<span class="pil-status pil-status-netral">Skala ' + aman(b.skala) + '</span></div></div></a>';
  }).join('');

  var jenis = {};
  b.peta.forEach(function (p) { jenis[p.jenis] = (jenis[p.jenis] || 0) + 1; });
  var catatanJenis = '';
  if (Object.keys(jenis).length > 1) {
    var namaKerentanan = b.peta.filter(function (p) { return p.jenis === 'kerentanan'; })
      .map(function (p) { return p.menu.toLowerCase(); }).join(', ');
    catatanJenis = '<div class="catatan catatan-peringatan"><p><strong>Satu lembar mengukur hal yang sedikit '
      + 'berbeda.</strong> Sebagian besar peta di sini menggambarkan <em>risiko bencana</em>, '
      + 'sedangkan lembar ' + aman(namaKerentanan) + ' menggambarkan <em>kerentanan</em>. '
      + 'Risiko memperhitungkan besarnya ancaman, kerentanan memperhitungkan kesiapan wilayah.</p></div>';
  }

  return jejakRoti([{ judul: 'Beranda', tautan: '#/' }, { judul: 'Peta Risiko Bencana' }])
    + '<h1>Peta Risiko Bencana</h1>'
    + '<div class="sambutan">'
    + '<p>Kelurahan Lompoe dipetakan menurut ' + angkaID(b.peta.length) + ' jenis ancaman '
    + 'bencana berskala ' + aman(b.skala) + ' dengan batas RW yang sama. Pilih salah satu peta '
    + 'di bawah untuk melihat tampilan zoom interaktif dan tautan unduhan resolusi penuh.</p></div>'
    + '<div class="petak-peta">' + kartu + '</div>'
    + catatanJenis + catatanBencana() + sumberBencana();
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
  var klsPil = p.jenis === 'kerentanan' ? 'pil-status-kuning' : 'pil-status-merah';
  var pindahBahaya = '<div class="pindah-rw" aria-label="Pilih jenis bahaya">'
    + b.peta.map(function (x) {
        return '<a class="pil-tautan' + (x.slug === slug ? ' aktif' : '') + '" href="#/bencana/' + aman(x.slug) + '">' + aman(x.menu) + '</a>';
      }).join('')
    + '</div>';

  return jejakRoti([{ judul: 'Beranda', tautan: '#/' }, { judul: 'Peta Risiko Bencana', tautan: '#/bencana' }, { judul: p.menu }])
    + '<div class="kepala-halaman"><h1>' + aman(p.judul) + '</h1>'
    + '<span class="pil-status ' + klsPil + '">' + (p.jenis === 'kerentanan' ? 'Kerentanan' : 'Risiko Bencana') + '</span></div>'
    + '<div class="loncat-bar">' + pindahBahaya + '</div>'
    + '<div class="sambutan"><p>Peta ini menunjukkan tingkat ' + aman(kataJenis) + ' '
    + aman(p.menu.toLowerCase()) + ' di Kelurahan Lompoe, Kecamatan Bacukiki, Kota '
    + 'Parepare, beserta batas tiap RW dalam gradasi warna menerus dari hijau (rendah) hingga merah (tinggi).</p></div>'
    + wadahPetaInteraktif({
        gambar: p.gambar, unduh: p.unduh, skala: b.skala, lebar: 1800, tinggi: 1391,
        alt: p.judul + ' di Kelurahan Lompoe, skala ' + b.skala + '.',
        keterangan: p.judul + ', skala ' + b.skala + '.',
        samping: legendaBencana() + sumberBencana()
      })
    + catatanBencana()
    + '<p><a href="#/bencana">Lihat seluruh peta risiko bencana</a></p>';
}

// ---------------------------------------------------------------- interaksi halaman & Panzoom

function bersihkanPanzoom() {
  if (panzoomAktif && typeof panzoomAktif.destroy === 'function') {
    try { panzoomAktif.destroy(); } catch (e) {}
  }
  panzoomAktif = null;
}

function pasangInteraksiHalaman() {
  bersihkanPanzoom();
  var hal = el('halaman');
  if (!hal || typeof hal.querySelector !== 'function') return;

  // 1. Panzoom pada ruang peta interaktif
  var img = hal.querySelector('#peta-gambar');
  var kanvas = hal.querySelector('#peta-kanvas');
  var panel = hal.querySelector('#peta-panel');
  if (img && kanvas && typeof window.Panzoom === 'function') {
    panzoomAktif = window.Panzoom(img, { maxScale: 4, minScale: 1, contain: 'outside' });
    kanvas.addEventListener('wheel', function (e) {
      if (panzoomAktif && typeof panzoomAktif.zoomWithWheel === 'function') {
        panzoomAktif.zoomWithWheel(e);
      }
    });
  }
  if (panel && typeof panel.querySelectorAll === 'function') {
    var tombolPeta = panel.querySelectorAll('[data-peta-aksi]');
    for (var i = 0; i < tombolPeta.length; i++) {
      tombolPeta[i].addEventListener('click', function () {
        var aksi = this.getAttribute('data-peta-aksi');
        if (aksi === 'besar' && panzoomAktif) panzoomAktif.zoomIn();
        else if (aksi === 'kecil' && panzoomAktif) panzoomAktif.zoomOut();
        else if (aksi === 'ulang' && panzoomAktif) panzoomAktif.reset();
        else if (aksi === 'penuh') panel.classList.toggle('layar-penuh');
      });
    }
  }

  // 2. Gulir halus pada tombol loncat bagian
  var loncat = hal.querySelectorAll('[data-gulir]');
  for (var j = 0; j < loncat.length; j++) {
    loncat[j].addEventListener('click', function () {
      var target = el(this.getAttribute('data-gulir'));
      if (target && typeof target.scrollIntoView === 'function') {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  }

  // 3. Pencarian variabel di halaman RW
  var cari = hal.querySelector('#cari-variabel');
  if (cari) {
    cari.addEventListener('input', function () {
      var q = this.value.toLowerCase().trim();
      var blok = hal.querySelectorAll('.tabel-blok[data-judul]');
      for (var k = 0; k < blok.length; k++) {
        var judul = blok[k].getAttribute('data-judul') || '';
        blok[k].hidden = !!(q && judul.indexOf(q) === -1);
      }
    });
  }

  // 4. Filter frekuensi rute sampah
  var fRute = hal.querySelectorAll('[data-rute-filter]');
  if (fRute.length) {
    for (var m = 0; m < fRute.length; m++) {
      fRute[m].addEventListener('click', function () {
        var pilih = this.getAttribute('data-rute-filter');
        for (var x = 0; x < fRute.length; x++) {
          var aktif = fRute[x] === this;
          fRute[x].classList.toggle('aktif', aktif);
          fRute[x].setAttribute('aria-pressed', aktif ? 'true' : 'false');
        }
        var baris = hal.querySelectorAll('#tabel-rute tbody tr');
        for (var y = 0; y < baris.length; y++) {
          var frek = baris[y].getAttribute('data-frekuensi');
          baris[y].hidden = (pilih !== 'semua' && frek !== pilih);
        }
      });
    }
  }

  // 5. Filter matriks instrumen metodologi
  var fMat = hal.querySelectorAll('[data-matriks-filter]');
  if (fMat.length) {
    for (var n = 0; n < fMat.length; n++) {
      fMat[n].addEventListener('click', function () {
        var pilih = this.getAttribute('data-matriks-filter');
        for (var x = 0; x < fMat.length; x++) {
          var aktif = fMat[x] === this;
          fMat[x].classList.toggle('aktif', aktif);
          fMat[x].setAttribute('aria-pressed', aktif ? 'true' : 'false');
        }
        var baris = hal.querySelectorAll('#tabel-matriks tbody tr');
        for (var y = 0; y < baris.length; y++) {
          baris[y].hidden = (pilih === 'beda' && baris[y].getAttribute('data-beda') !== '1');
        }
      });
    }
  }

  // 6. Pengurutan tabel SIDIK kerentanan
  var tombolUrut = hal.querySelectorAll('[data-urut]');
  if (tombolUrut.length && negara.kerentanan) {
    for (var u = 0; u < tombolUrut.length; u++) {
      tombolUrut[u].addEventListener('click', function () {
        var k = this.getAttribute('data-urut');
        if (urutKerentanan.kunci === k) {
          urutKerentanan.arah = urutKerentanan.arah === 'desc' ? 'asc' : 'desc';
        } else {
          urutKerentanan.kunci = k;
          urutKerentanan.arah = k === 'rw' ? 'asc' : 'desc';
        }
        var warna = {};
        negara.kerentanan.legenda.forEach(function (l) { warna[l.label] = l.warna; });
        var tbody = hal.querySelector('#isi-kerentanan');
        if (tbody) tbody.innerHTML = bangunBarisKerentanan(negara.kerentanan, warna);
        var ths = hal.querySelectorAll('#tabel-kerentanan thead th[aria-sort]');
        for (var t = 0; t < ths.length; t++) ths[t].setAttribute('aria-sort', 'none');
        if (this.parentNode) {
          this.parentNode.setAttribute('aria-sort', urutKerentanan.arah === 'asc' ? 'ascending' : 'descending');
        }
      });
    }
  }

  // 7. Tab Tim KKN (Program Kerja / Struktur Organisasi) & lompat dari bagan
  var tombolTab = hal.querySelectorAll('[data-tab-tim]');
  function aktifkanTabTim(nama) {
    tabTimAktif = nama === 'struktur' ? 'struktur' : 'proker';
    for (var tb = 0; tb < tombolTab.length; tb++) {
      var cocok = tombolTab[tb].getAttribute('data-tab-tim') === tabTimAktif;
      tombolTab[tb].setAttribute('aria-selected', cocok ? 'true' : 'false');
    }
    var pProker = el('panel-proker');
    var pStruktur = el('panel-struktur');
    if (pProker) pProker.hidden = tabTimAktif !== 'proker';
    if (pStruktur) pStruktur.hidden = tabTimAktif !== 'struktur';
  }
  if (tombolTab.length) {
    for (var tb = 0; tb < tombolTab.length; tb++) {
      tombolTab[tb].addEventListener('click', function () {
        aktifkanTabTim(this.getAttribute('data-tab-tim'));
      });
    }
  }
  var tombolLompat = hal.querySelectorAll('[data-lompat-anggota]');
  if (tombolLompat.length) {
    for (var la = 0; la < tombolLompat.length; la++) {
      tombolLompat[la].addEventListener('click', function () {
        var idTarget = this.getAttribute('data-lompat-anggota');
        aktifkanTabTim('proker');
        var kartu = el('anggota-' + idTarget);
        if (kartu && typeof kartu.scrollIntoView === 'function') {
          kartu.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      });
    }
  }

  // 8. Lightbox foto (proker, kereta foto tim, kereta foto kegiatan)
  var tombolLb = hal.querySelectorAll('[data-lb-grup]');
  if (tombolLb.length) {
    for (var lb = 0; lb < tombolLb.length; lb++) {
      tombolLb[lb].addEventListener('click', function () {
        bukaLightbox(this.getAttribute('data-lb-grup'), this.getAttribute('data-lb-idx'));
      });
    }
  }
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
  else if (bagian[0] === 'tim-kkn') isi = halamanTimKKN();
  else { isi = beranda(); jalur = ''; }

  susunMenu(jalur);
  el('halaman').innerHTML = isi;
  el('halaman').hidden = false;
  el('memuat').hidden = true;
  pasangInteraksiHalaman();
  window.scrollTo(0, 0);
}

// ---------------------------------------------------------------- mulai

function mulai() {
  var tombol = el('tombol-menu');
  tombol.addEventListener('click', function () {
    var nav = el('navigasi');
    var buka = nav.classList.toggle('buka');
    tombol.setAttribute('aria-expanded', buka ? 'true' : 'false');
    var lbl = el('label-tombol-menu');
    if (lbl) lbl.textContent = buka ? 'Tutup menu' : 'Buka menu';
  });
  window.addEventListener('hashchange', function () {
    el('navigasi').classList.remove('buka');
    tombol.setAttribute('aria-expanded', 'false');
    var lbl = el('label-tombol-menu');
    if (lbl) lbl.textContent = 'Buka menu';
    gambar();
  });

  el('daftar-menu').addEventListener('click', function (e) {
    var t = e.target;
    while (t && t !== this && !(t.getAttribute && t.getAttribute('data-sub'))) t = t.parentNode;
    if (!t || t === this) return;
    e.preventDefault();
    var induk = t.parentNode.parentNode;
    var buka = induk.classList.contains('buka');
    tutupSubMenu();
    if (!buka) {
      induk.classList.add('buka');
      t.setAttribute('aria-expanded', 'true');
    }
  });

  document.addEventListener('keydown', function (e) {
    var box = el('lightbox-kkn');
    var lbTerbuka = box && !box.hidden;
    if (e.key === 'Escape' || e.keyCode === 27) {
      tutupSubMenu();
      tutupLightbox();
      var panel = el('peta-panel');
      if (panel && panel.classList) panel.classList.remove('layar-penuh');
    } else if (lbTerbuka && (e.key === 'ArrowLeft' || e.keyCode === 37)) {
      geserLightbox(-1);
    } else if (lbTerbuka && (e.key === 'ArrowRight' || e.keyCode === 39)) {
      geserLightbox(1);
    }
  });
  document.addEventListener('click', function (e) {
    var t = e.target;
    while (t) {
      if (t === el('daftar-menu')) return;
      t = t.parentNode;
    }
    tutupSubMenu();
  });

  // Semua berkas JSON pelengkap (termasuk rute sampah) ikut ditunggu bersama di Promise.all
  // agar kunjungan langsung ke #/sampah tidak mengalami race condition.
  fetch(KONFIG.cadangan.info)
    .then(function (r) { return r.ok ? r.json() : null; })
    .catch(function () { return null; })
    .then(function (info) {
      negara.info = info;
      return Promise.all([
        ambil(KONFIG.gid.data, KONFIG.cadangan.data),
        ambil(KONFIG.gid.rubrik, KONFIG.cadangan.rubrik),
        ambilJSON(KONFIG.bencana),
        ambilJSON(KONFIG.kerentanan),
        ambilJSON(KONFIG.batas),
        ambilJSON(KONFIG.cakupan.rute),
        ambilJSON(KONFIG.timKkn)
      ]);
    })
    .then(function (hasil) {
      var d = keObjek(hasil[0].teks);
      var rubrik = bacaRubrik(hasil[1].teks);
      negara.bencana = hasil[2];
      negara.kerentanan = hasil[3];
      negara.batas = hasil[4];
      negara.rute = hasil[5];
      negara.timKkn = hasil[6];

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

      if (hasil[0].sumber === 'cadangan') {
        pitaCadangan(hasil[0].sebab);
      } else {
        perbaruiStatusHeader('langsung', 'Data langsung');
        if (negara.info && negara.info.diambil) {
          el('kaki-sumber').textContent = 'Sumber data: Google Sheets SIDAK-EcoGreen, dibaca langsung '
            + 'saat halaman dibuka. Salinan cadangan tersimpan per ' + negara.info.diambil + '.';
        }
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
