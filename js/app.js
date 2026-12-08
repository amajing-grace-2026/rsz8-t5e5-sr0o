'use strict';
(function () {
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const GEMINI = 'https://gemini.google.com/app', VIDS = 'https://vids.google.com/';
  let P, semua = [], tab = 'ide', epNo = 1, jalan = null, ringkas = false;
  const img = new Map(); // kunci -> {blob,url}

  /* ---------- penyimpanan ---------- */
  let db;
  const bukaDb = () => new Promise((ok, no) => {
    const r = indexedDB.open('amajing-drama', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('proyek', { keyPath: 'id' }); r.result.createObjectStore('gambar'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  const tx = (toko, mode, f) => new Promise((ok, no) => { const t = db.transaction(toko, mode), q = f(t.objectStore(toko)); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); });
  const simpan = (p) => tx('proyek', 'readwrite', (s) => s.put(JSON.parse(JSON.stringify(p)))).catch(() => pesan('Gagal menyimpan. Ruang penyimpanan mungkin penuh.'));
  let tunda;
  const simpanNanti = () => { clearTimeout(tunda); const p = P; tunda = setTimeout(() => simpan(p), 300); };
  const rentang = (id) => IDBKeyRange.bound(id + ':', id + ':￿');
  async function muatGambar() {
    img.forEach((x) => URL.revokeObjectURL(x.url)); img.clear();
    const id = P.id, [k, v] = await Promise.all([tx('gambar', 'readonly', (s) => s.getAllKeys(rentang(id))), tx('gambar', 'readonly', (s) => s.getAll(rentang(id)))]);
    k.forEach((x, i) => img.set(x, { blob: v[i], url: URL.createObjectURL(v[i]) }));
  }
  const kunci = (jenis, id) => `${P.id}:${jenis}:${id}`;
  const gambar = (jenis, id) => img.get(kunci(jenis, id));
  async function isiGambar(jenis, id, blob) {
    if (!blob || !/^image\//.test(blob.type)) return pesan('Pilih file gambar.');
    const k = kunci(jenis, id);
    try { await tx('gambar', 'readwrite', (s) => s.put(blob, k)); } catch (e) { return pesan('Gambar gagal disimpan. Ruang penyimpanan mungkin penuh.'); }
    if (img.has(k)) URL.revokeObjectURL(img.get(k).url);
    img.set(k, { blob, url: URL.createObjectURL(blob) });
    gambarUlang();
  }

  /* ---------- bantu ---------- */
  let tPesan;
  function pesan(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(tPesan); tPesan = setTimeout(() => (el.hidden = true), 4500); }
  async function salin(t) {
    try { await navigator.clipboard.writeText(t); } catch (e) {
      const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select();
      const ok = document.execCommand('copy'); a.remove();
      if (!ok) return pesan('Gagal menyalin. Blok teksnya lalu salin manual.');
    }
    pesan('Prompt disalin.');
  }
  const unduh = (blob, nama) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nama; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  async function salinGambar(g) {
    try {
      const png = (async () => { const bm = await createImageBitmap(g.blob), c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; c.getContext('2d').drawImage(bm, 0, 0); return new Promise((ok) => c.toBlob(ok, 'image/png')); })();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
      pesan('Gambar disalin. Tempel di Gemini dengan Ctrl+V.');
    } catch (e) { pesan('Browser ini tidak bisa menyalin gambar. Pakai tombol Unduh.'); }
  }
  const namaFile = (s) => s.replace(/[^\w-]+/g, '-').slice(0, 50);
  const epKini = () => P.cerita.episode.find((e) => e.no === epNo) || P.cerita.episode[0];
  const pilihan = (list, v) => list.map(([k, t]) => `<option value="${esc(k)}"${String(k) === String(v) ? ' selected' : ''}>${esc(t)}</option>`).join('');
  const kotakPrompt = (ref, teks, url, nama, lain) => `<details class="prompt"><summary>Lihat prompt</summary><pre>${esc(teks)}</pre></details><div class="aksi"><button class="btn utama" data-a="salin" data-ref="${ref}">Salin prompt</button><a class="btn" href="${url}" target="_blank" rel="noopener">${nama}</a>${lain || ''}</div>`;
  const slot = (jenis, id, teks) => { const g = gambar(jenis, id); return `<div class="slot" tabindex="0" data-jenis="${jenis}" data-id="${id}">${g ? `<img src="${g.url}" alt="">` : `<span>${teks}</span>`}<label class="btn kecil">${g ? 'Ganti' : 'Pilih gambar'}<input type="file" accept="image/*" hidden data-up></label></div>`; };
  const kosong = (t) => `<div class="kartu tengah"><p>${t}</p><button class="btn utama" data-a="tab" data-t="cerita">Buka Cerita</button></div>`;
  const lanjut = (t, nama) => `<div class="aksi"><button class="btn utama" data-a="tab" data-t="${t}">Lanjut ke ${nama}</button></div>`;
  const teksHitung = (b) => `${(b.klip * b.detik / 60).toFixed(1).replace('.', ',')} menit per episode, total ${b.episode * b.klip} klip.`;

  /* ---------- tampilan ---------- */
  const V = {};
  // Setelah cerita jadi, isian tab Ide masuk ke draf agar cerita yang sudah jadi tidak berubah.
  const isian = () => (P.cerita ? (P.draf = P.draf || (P.contoh ? AD.briefBaru() : { ...P.brief })) : P.brief);
  V.ide = () => {
    const b = isian(), c = P.cerita;
    const tombol = c ? `<button class="btn utama" data-a="dariIde">Buat cerita baru dari ide ini</button>${P.contoh ? '' : `<button class="btn" data-a="tab" data-t="cerita">Buka cerita "${esc(c.judul)}"</button>`}`
      : '<button class="btn utama" data-a="tab" data-t="cerita">Lanjut ke Cerita</button><button class="btn" data-a="contoh">Lihat contoh</button>';
    return `${c && !P.contoh ? `<p class="pengantar">Proyek ini sudah berisi cerita "${esc(c.judul)}". Perubahan di sini dipakai untuk cerita baru, cerita lama tetap tersimpan.</p>` : ''}<div class="kartu">
      <label>Ide cerita<textarea data-b="ide" rows="4" placeholder="Contoh: seorang kurir ternyata anak kandung pemilik perusahaan yang memecatnya">${esc(b.ide)}</textarea></label>
      <div class="kolom"><label>Genre<select data-b="genre">${pilihan(AD.GENRE.map((x) => [x, x]), b.genre)}</select></label>
      <label>Gaya gambar<select data-b="gaya">${pilihan(AD.GAYA.map((x, i) => [i, x[0]]), b.gaya)}</select></label>
      <label>Bentuk layar<select data-b="rasio">${pilihan([['9:16', 'Tegak 9:16 (TikTok, Shorts)'], ['16:9', 'Mendatar 16:9']], b.rasio)}</select></label>
      <label>Bahasa dialog<select data-b="bahasa">${pilihan(AD.BAHASA.map((x) => [x[0], x[0]]), b.bahasa)}</select></label></div>
      <div class="kolom tiga"><label>Jumlah episode<input type="number" min="1" max="100" data-b="episode" value="${b.episode}"></label>
      <label>Klip per episode<input type="number" min="1" max="40" data-b="klip" value="${b.klip}"></label>
      <label>Detik per klip<select data-b="detik">${pilihan([[4, '4'], [6, '6'], [8, '8'], [10, '10']], b.detik)}</select></label></div>
      <p class="info" id="hitung">${teksHitung(b)}</p>
      <label>Catatan (boleh kosong)<textarea data-b="catatan" rows="2" placeholder="Contoh: lokasi di Malang, akhir bahagia">${esc(b.catatan)}</textarea></label>
      <div class="aksi">${tombol}</div></div>`;
  };

  // Pekerjaan menulis berikutnya: cerita dulu, lalu storyboard per episode.
  function langkah(ukuran) {
    if (!P.cerita) return { teks: AD.promptCerita(P), nama: 'Cerita, tokoh, lokasi, dan daftar episode' };
    for (const e of P.cerita.episode) {
      const k = AD.klipKosong(P, e.no);
      if (k.length) return { ep: e.no, teks: AD.promptEpisode(P, e.no, ukuran || 5), nama: `Storyboard episode ${e.no}, mulai klip ${k[0]}` };
    }
    return null;
  }
  V.cerita = () => {
    if (!P.cerita && !P.brief.ide.trim()) return '<div class="kartu tengah"><p>Isi ide cerita dulu.</p><button class="btn utama" data-a="tab" data-t="ide">Buka Ide</button></div>';
    const l = langkah(), c = P.cerita, key = localStorage.getItem('ad_key') || '';
    let atas = c ? '' : `<div class="kartu"><h2>Ide Anda</h2><p>${esc(P.brief.ide)}</p></div>`;
    if (c) {
      const t = P.brief.klip * c.episode.length, n = c.episode.reduce((s, e) => s + e.klip.length, 0);
      atas = `<div class="kartu"><h2>${esc(c.judul)}</h2><p>${esc(c.sinopsis)}</p><progress max="${t}" value="${n}"></progress><p class="info">${n} dari ${t} klip sudah ditulis.</p></div>`;
    }
    if (!l) return atas + `<div class="kartu tengah"><p>Semua episode sudah ditulis.</p><button class="btn utama" data-a="tab" data-t="tokoh">Lanjut ke Tokoh</button></div>`;
    const satu = l.ep > 1 ? `Tulis episode ${l.ep} saja` : 'Tulis episode 1 dulu';
    return atas + `<div class="kartu"><h2>Otomatis dengan API key Gemini</h2>
      <label>API key<input type="password" id="key" autocomplete="off" value="${esc(key)}" placeholder="Tempel API key di sini"></label>
      <p class="info">Key hanya disimpan di browser ini dan dikirim langsung ke Google. <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Ambil API key</a></p>
      <div class="aksi">${jalan ? '<button class="btn" data-a="berhenti">Berhenti</button>' : `<button class="btn utama" data-a="auto" data-mode="satu">${satu}</button><button class="btn" data-a="auto" data-mode="semua">Tulis semua ${c ? c.episode.length : P.brief.episode} episode</button>`}</div>
      <p class="status" id="status" role="status">${jalan ? esc(jalan.status) : ''}</p></div>
      <div class="kartu"><h2>Manual dengan Gemini biasa</h2><p><b>Berikutnya: ${esc(l.nama)}</b></p>
      ${kotakPrompt('langkah', l.teks, GEMINI, 'Buka Gemini')}
      <label>Jawaban Gemini<textarea id="jawaban" rows="6" placeholder="Tempel seluruh jawaban Gemini di sini"></textarea></label>
      <div class="aksi"><button class="btn utama" data-a="proses">Masukkan jawaban</button></div></div>`;
  };

  function lembar(jenis) {
    const tokoh = jenis === 'tokoh', list = tokoh ? P.cerita.tokoh : P.cerita.lokasi;
    return `<p class="pengantar">${tokoh ? 'Buat gambar setiap tokoh di Gemini, lalu simpan di sini. Gambar ini dipakai di semua klip.' : 'Buat gambar setiap lokasi tanpa orang di Gemini, lalu simpan di sini.'}</p>` + list.map((x) => `<article class="kartu lembar"><div>${slot(jenis, x.id, 'Hasil dari Gemini')}</div><div><h2>${esc(x.nama)}</h2>${tokoh ? `<p>${esc([x.peran, x.sifat].filter(Boolean).join('. '))}</p>` : ''}<p class="info">${esc(tokoh ? x.kunci : x.deskripsi)}</p>
      ${kotakPrompt(jenis + '|' + x.id, tokoh ? AD.promptTokoh(P, x) : AD.promptLokasi(P, x), GEMINI, 'Buka Gemini', `<button class="btn" data-a="ubah" data-ref="${jenis}|${x.id}">Ubah</button>`)}</div></article>`).join('');
  }
  V.tokoh = () => (P.cerita ? lembar('tokoh') + lanjut('lokasi', 'Lokasi') : kosong('Tulis ceritanya dulu.'));
  V.lokasi = () => (P.cerita ? lembar('lokasi') + lanjut('storyboard', 'Storyboard') : kosong('Tulis ceritanya dulu.'));

  const adaAcuan = (ep, k) => { const a = AD.klipAcuan(ep, k); return !!(a && gambar('klip', ep.no + '-' + a.no)); };
  const pilihEp = () => `<label>Episode<select id="pilihEp">${pilihan(P.cerita.episode.map((e) => [e.no, `${e.no}. ${e.judul}${e.klip.length ? '' : ' (belum ditulis)'}`]), epKini().no)}</select></label>`;
  function isiKlip(ep, k) {
    const id = ep.no + '-' + k.no, hasil = gambar('klip', id), ac = adaAcuan(ep, k);
    const lamp = AD.lampiran(P, ep, k, ac).map((x, i) => {
      const g = gambar(x.jenis, x.id);
      return `<li><div class="mini">${g ? `<img src="${g.url}" alt="">` : 'Belum ada gambar'}</div><b>${i + 1}. ${esc(x.label)}</b><span>${esc(x.nama)}</span>${g ? `<button class="btn kecil" data-a="sg" data-k="${x.jenis}|${x.id}">Salin gambar</button><button class="btn kecil" data-a="ug" data-k="${x.jenis}|${x.id}">Unduh</button>` : `<button class="btn kecil" data-a="tab" data-t="${x.jenis}">Buat gambar</button>`}</li>`;
    }).join('');
    return `<p>${esc(k.ringkasan)}</p>${k.dialog.map((d) => `<p class="dialog"><b>${esc(d.id ? AD.tokohDari(P, d.id).nama : 'Narator')}:</b> ${esc(d.teks)}</p>`).join('')}
      ${AD.dialogPanjang(P, k) ? '<p class="awas">Dialog terlalu panjang untuk klip ini. Pendekkan lewat tombol Ubah klip.</p>' : ''}
      <button class="btn kecil" data-a="ubah" data-ref="klip|${id}">Ubah klip</button>
      <section class="langkah"><h3>A. Gabungkan gambar di Gemini</h3><p>Lampirkan gambar ini ke Gemini <b>sesuai urutan</b>, lalu tempel prompt.</p><ol class="lamp">${lamp}</ol>
      ${kotakPrompt('gabung|' + id, AD.promptGabung(P, ep, k, ac), GEMINI, 'Buka Gemini')}
      <p>Simpan hasil gabungannya di sini:</p>${slot('klip', id, 'Gambar gabungan')}</section>
      <section class="langkah"><h3>B. Buat video di Google Vids</h3><p>Unggah gambar gabungan dari langkah A, lalu tempel prompt.</p>
      ${kotakPrompt('vids|' + id, ringkas ? AD.promptVidsRingkas(P, ep, k) : AD.promptVids(P, ep, k), VIDS, 'Buka Google Vids', hasil ? `<button class="btn" data-a="ug" data-k="klip|${id}">Unduh gambar gabungan</button>` : '')}
      <label class="cek"><input type="checkbox" data-cek="ringkas" ${ringkas ? 'checked' : ''}> Pakai prompt pendek (kalau Vids menolak yang panjang)</label>
      <label class="cek"><input type="checkbox" data-cek="video" data-id="${id}" ${k.selesai.video ? 'checked' : ''}> Video klip ini sudah jadi</label></section>`;
  }
  V.storyboard = () => {
    if (!P.cerita) return kosong('Tulis ceritanya dulu.');
    const ep = epKini();
    return `<div class="kartu">${pilihEp()}<p>${esc(ep.ringkasan)}</p><p class="info">${ep.klip.filter((k) => k.selesai.video).length} dari ${P.brief.klip} video jadi.</p>${ep.klip.length ? '<button class="btn kecil" data-a="hapusEp">Tulis ulang episode ini</button>' : ''}</div>` +
      (ep.klip.length ? ep.klip.map((k) => `<details class="kartu klip" data-klip="${ep.no}-${k.no}"><summary><b>${k.no}</b><span>${esc(k.judul || 'Klip ' + k.no)}<small>${esc([AD.lokasiDari(P, k.lokasi).nama, ...k.pemain.map((x) => AD.tokohDari(P, x.id).nama)].join(' · '))}</small></span><em>${k.selesai.video ? 'Video jadi' : gambar('klip', ep.no + '-' + k.no) ? 'Gambar jadi' : 'Belum'}</em></summary><div class="isi"></div></details>`).join('') : kosong('Episode ini belum ditulis.'));
  };
  V.lembar = () => {
    if (!P.cerita) return kosong('Tulis ceritanya dulu.');
    const ep = epKini(), c = P.cerita, pakai = new Set(ep.klip.flatMap((k) => k.pemain.map((x) => x.id))), lok = new Set(ep.klip.map((k) => k.lokasi));
    const fig = (j, id, cap) => { const g = gambar(j, id); return `<figure>${g ? `<img src="${g.url}" alt="">` : '<div class="nihil"></div>'}<figcaption>${cap}</figcaption></figure>`; };
    return `<div class="kartu nocetak">${pilihEp()}<div class="aksi"><button class="btn utama" data-a="cetak">Cetak atau simpan PDF</button></div></div><div class="kertas"><h1>${esc(c.judul)}</h1><p>Episode ${ep.no}: ${esc(ep.judul)}</p>
      <div class="palet">${c.palet.map((x) => `<i style="background:${x}"></i>`).join('')}</div>
      <h2>Tokoh</h2><div class="deret">${c.tokoh.filter((x) => !ep.klip.length || pakai.has(x.id)).map((x) => fig('tokoh', x.id, esc(x.nama))).join('')}</div>
      <h2>Lokasi</h2><div class="deret">${c.lokasi.filter((x) => !ep.klip.length || lok.has(x.id)).map((x) => fig('lokasi', x.id, esc(x.nama))).join('')}</div>
      <h2>Storyboard</h2><div class="deret">${ep.klip.map((k) => fig('klip', ep.no + '-' + k.no, `<b>${k.no}. ${esc(k.judul)}</b><br>${esc(k.ringkasan)}<small>${esc([k.kamera.shot, k.kamera.gerak].filter(Boolean).join(' · '))}</small>`)).join('') || 'Belum ditulis.'}</div></div>`;
  };
  V.simpan = () => `<div class="kartu"><h2>Simpan</h2><p>Proyek tersimpan otomatis di browser ini. Cadangan berisi cerita dan prompt, tanpa gambar.</p><div class="aksi">${P.cerita ? '<button class="btn utama" data-a="txt">Unduh semua prompt</button>' : ''}<button class="btn" data-a="json">Unduh cadangan</button><label class="btn">Buka cadangan<input type="file" accept=".json,application/json" hidden id="buka"></label></div></div>
    <div class="kartu"><h2>Proyek ini</h2><div class="aksi"><button class="btn" data-a="baru">Proyek baru</button><button class="btn bahaya" data-a="hapus">Hapus proyek ini</button></div></div>`;

  const TAB = [['ide', 'Ide'], ['cerita', 'Cerita'], ['tokoh', 'Tokoh'], ['lokasi', 'Lokasi'], ['storyboard', 'Storyboard'], ['lembar', 'Lembar'], ['simpan', 'Simpan']];
  function isiDetail(d) {
    const [e, n] = d.dataset.klip.split('-').map(Number), ep = P.cerita.episode.find((x) => x.no === e);
    $('.isi', d).innerHTML = d.open ? isiKlip(ep, ep.klip.find((k) => k.no === n)) : '';
  }
  function gambarUlang() {
    const buka = new Set($$('details.klip[open]').map((d) => d.dataset.klip)), y = scrollY, jw = $('#jawaban') ? $('#jawaban').value : '';
    $('#tabs').innerHTML = TAB.map(([k, t]) => `<button data-a="tab" data-t="${k}" ${k === tab ? 'class="on" aria-current="page"' : ''}>${t}</button>`).join('');
    $('#proyek').innerHTML = pilihan(semua.map((p) => [p.id, p.cerita ? (p.contoh ? 'Contoh: ' : '') + p.cerita.judul : p.brief.ide.slice(0, 40) || 'Proyek baru']), P.id);
    $('#proyek').disabled = !!jalan;
    $('#isi').innerHTML = (P.contoh ? '<div class="kartu contoh"><span>Ini hanya <b>contoh</b>, bukan cerita Anda.</span><button class="btn utama kecil" data-a="tutupContoh">Buat cerita sendiri</button></div>' : '') + V[tab]();
    $$('details.klip').forEach((d) => { if (buka.has(d.dataset.klip)) { d.open = true; isiDetail(d); } });
    if ($('#jawaban')) $('#jawaban').value = jw;
    scrollTo(0, y);
  }
  function pindah(t) {
    tab = t; gambarUlang(); scrollTo(0, 0);
    const on = $('#tabs .on'); $('#tabs').scrollLeft = on.offsetLeft - 60;
  }
  async function pakai(p) { clearTimeout(tunda); if (P && semua.includes(P)) await simpan(P); P = p; epNo = 1; localStorage.setItem('ad_kini', p.id); $('#isi').innerHTML = ''; await muatGambar(); }

  /* ---------- Gemini API ---------- */
  const MODEL = ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-flash-latest', 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest'];
  let modelOke = null;
  const tidur = (ms, sig) => new Promise((ok) => { const t = setTimeout(ok, ms); sig.addEventListener('abort', () => { clearTimeout(t); ok(); }, { once: true }); });
  async function tanya(teks, key, sig, kabar) {
    for (let putaran = 0; putaran < 3; putaran++) {
      let sibuk = false;
      for (const m of new Set([modelOke, ...MODEL].filter(Boolean))) {
        if (sig.aborted) throw new Error('berhenti');
        const c = new AbortController(), stop = () => c.abort(), w = setTimeout(stop, 240000);
        sig.addEventListener('abort', stop);
        try {
          const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
            method: 'POST', signal: c.signal, headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
            body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: teks }] }], generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 60000 } }),
          });
          const j = await r.json().catch(() => ({}));
          if (r.ok) {
            const cand = (j.candidates || [])[0], out = ((cand && cand.content && cand.content.parts) || []).filter((x) => !x.thought).map((x) => x.text || '').join('');
            if (out) { modelOke = m; return out; }
            sibuk = true;
          } else {
            const msg = (j.error && j.error.message) || '';
            if (r.status === 401 || r.status === 403 || /api key/i.test(msg)) throw new Error('API key ditolak Google. Periksa lagi key Anda.');
            if (r.status !== 404 && r.status !== 400) sibuk = true;
          }
        } catch (e) {
          if (sig.aborted) throw new Error('berhenti');
          if (/^API key/.test(e.message)) throw e;
          sibuk = true;
        } finally { clearTimeout(w); sig.removeEventListener('abort', stop); }
      }
      if (!sibuk) throw new Error('Model Gemini tidak tersedia untuk key ini.');
      if (putaran < 2) { kabar('Gemini sibuk atau kuota habis. Mencoba lagi dalam 40 detik…'); await tidur(40000, sig); }
    }
    throw new Error('Gemini sibuk, kuota habis, atau internet terputus. Hasil sejauh ini tersimpan. Tekan tombolnya lagi nanti untuk melanjutkan.');
  }
  async function otomatis(mode) {
    const key = $('#key').value.trim();
    if (!key) return pesan('Isi API key dulu, atau pakai cara manual di bawah.');
    if (!P.brief.ide.trim() && !P.cerita) { pindah('ide'); return pesan('Isi ide cerita dulu.'); }
    localStorage.setItem('ad_key', key);
    const ac = new AbortController(), p = P; jalan = { ac, status: 'Memulai…' };
    const kabar = (t) => { jalan.status = t; if ($('#status')) $('#status').textContent = t; };
    gambarUlang();
    let target = null, akhir = '', gagal = 0;
    try {
      for (;;) {
        const l = langkah(8);
        if (!l) { akhir = 'Semua episode selesai ditulis.'; break; }
        if (mode === 'satu' && l.ep) { if (target == null) target = l.ep; if (l.ep !== target) { akhir = `Episode ${target} selesai. Periksa dulu di Storyboard.`; break; } }
        kabar('Menulis: ' + l.nama + '…');
        const out = await tanya(l.teks, key, ac.signal, kabar);
        if (ac.signal.aborted) throw new Error('berhenti');
        try { const h = AD.baca(out); if (h.putus && !l.ep) throw new Error('Jawaban terpotong.'); AD.masukkan(p, h.data); gagal = 0; }
        catch (e) { if (++gagal >= 3) throw new Error('Gemini tiga kali memberi jawaban yang tidak terbaca. ' + e.message); continue; }
        await simpan(p); if (tab === 'cerita') gambarUlang();
      }
    } catch (e) { akhir = e.message === 'berhenti' ? 'Dihentikan. Hasil sejauh ini tersimpan.' : e.message; }
    jalan = null; gambarUlang(); if ($('#status')) $('#status').textContent = akhir; pesan(akhir);
  }

  /* ---------- ubah isi ---------- */
  const LABEL = { nama: 'Nama', peran: 'Peran', sifat: 'Sifat', sebutan: 'Sebutan untuk AI video (Inggris)', kunci: 'Penampilan (Inggris)', suara: 'Suara (Inggris)', deskripsi: 'Deskripsi (Inggris)', cahaya: 'Cahaya', ambience: 'Suara latar', judul: 'Judul', ringkasan: 'Ringkasan', shot: 'Ukuran gambar', sudut: 'Sudut kamera', lensa: 'Lensa', komposisi: 'Komposisi', gerak: 'Gerakan', fokus: 'Fokus', posisi: 'Posisi', hadap: 'Arah hadap', awal: 'Pose awal', ekspresi: 'Ekspresi', pakaian: 'Ganti pakaian', perubahan: 'Perubahan emosi', interaksi: 'Interaksi', latar: 'Latar', sfx: 'Efek suara', musik: 'Musik', akhir: 'Gambar terakhir', teks: 'Ucapan', cara: 'Cara bicara', dari: 'Mulai (detik)', sampai: 'Selesai (detik)' };
  function objek(ref) {
    const [j, id] = ref.split('|');
    if (j === 'tokoh') return AD.tokohDari(P, id);
    if (j === 'lokasi') return AD.lokasiDari(P, id);
    const [e, n] = id.split('-').map(Number);
    return P.cerita.episode.find((x) => x.no === e).klip.find((k) => k.no === n);
  }
  function bidang(o, jalur, klip) {
    return Object.entries(o).map(([k, v]) => {
      const pj = jalur ? jalur + '.' + k : k;
      if (['id', 'no', 'selesai'].includes(k)) return '';
      if (klip && k === 'lokasi') return `<label>Lokasi<select data-p="lokasi">${pilihan(P.cerita.lokasi.map((l) => [l.id, l.nama]), v)}</select></label>`;
      if (Array.isArray(v)) return v.map((x, i) => `<fieldset><legend>${k === 'aksi' ? 'Gerakan ' + (i + 1) : (k === 'dialog' ? 'Dialog: ' : 'Tokoh: ') + esc(x.id ? AD.tokohDari(P, x.id).nama : 'Narator')}</legend>${bidang(x, pj + '.' + i)}</fieldset>`).join('');
      if (v && typeof v === 'object') return `<fieldset><legend>Kamera</legend>${bidang(v, pj)}</fieldset>`;
      return `<label>${LABEL[k] || k}${typeof v === 'number' ? `<input type="number" step="0.5" min="0" data-p="${pj}" value="${v}">` : `<textarea rows="${v.length > 90 ? 4 : 2}" data-p="${pj}">${esc(v)}</textarea>`}</label>`;
    }).join('');
  }
  function ubah(ref) {
    const o = objek(ref), d = $('#dlg');
    d.innerHTML = `<form method="dialog"><h2>Ubah</h2>${bidang(o, '', ref.startsWith('klip'))}<div class="aksi bawah"><button class="btn utama" value="ok">Simpan</button><button class="btn" value="" formnovalidate>Batal</button></div></form>`;
    d.returnValue = '';
    d.onclose = () => {
      if (d.returnValue !== 'ok') return;
      $$('[data-p]', d).forEach((el) => { const s = el.dataset.p.split('.'), z = s.pop(), t = s.reduce((x, k) => x[k], o); t[z] = typeof t[z] === 'number' ? +el.value || 0 : el.value.trim(); });
      simpanNanti(); gambarUlang(); pesan('Tersimpan. Semua prompt ikut diperbarui.');
    };
    d.showModal();
  }
  function teksDari(ref) {
    const [j, id] = ref.split('|');
    if (j === 'langkah') return langkah().teks;
    if (j === 'tokoh') return AD.promptTokoh(P, objek(ref));
    if (j === 'lokasi') return AD.promptLokasi(P, objek(ref));
    const k = objek('klip|' + id), ep = P.cerita.episode.find((x) => x.no === +id.split('-')[0]);
    return j === 'gabung' ? AD.promptGabung(P, ep, k, adaAcuan(ep, k)) : ringkas ? AD.promptVidsRingkas(P, ep, k) : AD.promptVids(P, ep, k);
  }

  /* ---------- aksi ---------- */
  const sibukNulis = () => { if (jalan) pesan('Tekan Berhenti di tab Cerita dulu.'); return !!jalan; };
  async function tambah(p) { semua.push(p); await simpan(p); await pakai(p); }
  // Cadangan dibangun ulang lewat pembaca yang sama supaya isinya selalu rapi dan aman.
  function dariCadangan(j) {
    const src = j.amajingDrama && j.proyek, p = AD.proyekBaru();
    Object.keys(p.brief).forEach((k) => { if (typeof src.brief[k] === typeof p.brief[k]) p.brief[k] = src.brief[k]; });
    if (src.cerita) {
      AD.masukkan(p, src.cerita);
      src.cerita.episode.forEach((ep) => {
        if (!ep.klip || !ep.klip.length) return;
        AD.masukkan(p, { episode_no: ep.no, klip: ep.klip });
        p.cerita.episode[ep.no - 1].klip.forEach((q) => { const k = ep.klip.find((x) => x.no === q.no); q.selesai.video = !!(k.selesai && k.selesai.video); });
      });
    }
    return p;
  }
  const A = {
    tab: (d) => pindah(d.t),
    salin: (d) => salin(teksDari(d.ref)),
    ubah: (d) => ubah(d.ref),
    auto: (d) => otomatis(d.mode),
    berhenti: () => jalan && jalan.ac.abort(),
    sg: (d) => salinGambar(gambar(...d.k.split('|'))),
    ug: (d) => { const g = gambar(...d.k.split('|')); unduh(g.blob, namaFile(d.k) + '.' + g.blob.type.split('/')[1].replace('jpeg', 'jpg')); },
    cetak: () => print(),
    txt: () => unduh(new Blob([AD.semuaTeks(P)], { type: 'text/plain' }), namaFile(P.cerita.judul) + '-prompt.txt'),
    json: () => unduh(new Blob([JSON.stringify({ amajingDrama: 1, proyek: P })], { type: 'application/json' }), 'amajing-drama-' + namaFile(P.cerita ? P.cerita.judul : 'proyek') + '.json'),
    proses: () => {
      if (sibukNulis()) return;
      try {
        const h = AD.baca($('#jawaban').value);
        if (h.putus && !P.cerita) throw new Error('Jawaban Gemini terpotong. Minta Gemini mengulang, lalu tempel lagi.');
        const m = AD.masukkan(P, h.data);
        $('#jawaban').value = ''; simpan(P); gambarUlang();
        pesan(m + (h.putus ? ' Jawabannya terpotong, sisanya diminta di prompt berikutnya.' : ''));
      } catch (e) { pesan(e.message); }
    },
    contoh: async () => {
      if (sibukNulis()) return;
      const ada = semua.find((p) => p.contoh);
      if (ada) await pakai(ada); else await tambah(Object.assign(AD.contoh(), { contoh: true }));
      pindah('storyboard');
    },
    tutupContoh: async () => {
      if (sibukNulis()) return;
      if (P.draf && P.draf.ide.trim()) return pindah('ide'); // ide yang sudah diketik jangan hilang
      const p = [...semua].reverse().find((x) => !x.cerita);
      if (p) await pakai(p); else await tambah(AD.proyekBaru());
      pindah('ide');
    },
    dariIde: async () => {
      if (sibukNulis()) return;
      if (!isian().ide.trim()) return pesan('Isi ide cerita dulu.');
      const p = AD.proyekBaru(); p.brief = { ...isian() }; delete P.draf;
      await tambah(p); pindah('cerita');
    },
    baru: async () => { if (sibukNulis()) return; await tambah(AD.proyekBaru()); pindah('ide'); },
    hapusEp: async () => {
      if (sibukNulis()) return;
      const ep = epKini();
      if (!confirm(`Hapus semua klip dan gambar gabungan episode ${ep.no}, lalu tulis ulang?`)) return;
      for (const k of ep.klip) { const q = kunci('klip', ep.no + '-' + k.no); await tx('gambar', 'readwrite', (s) => s.delete(q)); img.delete(q); }
      ep.klip = []; await simpan(P); pindah('cerita');
    },
    hapus: async () => {
      if (sibukNulis() || !confirm('Hapus proyek ini beserta gambarnya? Tidak bisa dikembalikan.')) return;
      clearTimeout(tunda);
      const id = P.id; semua = semua.filter((p) => p.id !== id);
      await tx('proyek', 'readwrite', (s) => s.delete(id)); await tx('gambar', 'readwrite', (s) => s.delete(rentang(id)));
      if (!semua.some((p) => !p.contoh)) semua.push(AD.proyekBaru());
      await pakai(semua.find((p) => !p.contoh)); pindah('ide');
    },
  };
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b) A[b.dataset.a](b.dataset); });
  document.addEventListener('toggle', (e) => { if (e.target.matches('details.klip')) isiDetail(e.target); }, true);
  document.addEventListener('input', (e) => {
    const k = e.target.dataset.b; if (!k) return;
    const b = isian(), n = { episode: [1, 100], klip: [1, 40], detik: [4, 10] }[k];
    b[k] = n ? Math.min(n[1], Math.max(n[0], Math.round(+e.target.value) || n[0])) : k === 'gaya' ? +e.target.value : e.target.value;
    if (n) $('#hitung').textContent = teksHitung(b);
    simpanNanti();
  });
  document.addEventListener('change', async (e) => {
    const t = e.target;
    if (t.id === 'proyek') { await pakai(semua.find((p) => p.id === t.value)); pindah(P.cerita ? 'storyboard' : 'ide'); }
    else if (t.id === 'pilihEp') { epNo = +t.value; gambarUlang(); }
    else if (t.dataset.b && t.type === 'number') t.value = isian()[t.dataset.b];
    else if ('up' in t.dataset) { const s = t.closest('.slot'); if (t.files[0]) isiGambar(s.dataset.jenis, s.dataset.id, t.files[0]); }
    else if (t.dataset.cek === 'ringkas') { ringkas = t.checked; gambarUlang(); }
    else if (t.dataset.cek === 'video') { objek('klip|' + t.dataset.id).selesai.video = t.checked; simpanNanti(); gambarUlang(); }
    else if (t.id === 'buka' && t.files[0]) {
      if (sibukNulis()) return;
      let p;
      try { p = dariCadangan(JSON.parse(await t.files[0].text())); } catch (err) { return pesan('File ini bukan cadangan Amajing Drama yang utuh.'); }
      await tambah(p); pindah('cerita'); pesan('Cadangan dibuka.');
    }
  });
  const diSlot = (e) => e.target.closest && e.target.closest('.slot');
  document.addEventListener('dragover', (e) => { if (diSlot(e)) e.preventDefault(); });
  document.addEventListener('drop', (e) => { const s = diSlot(e); if (s) { e.preventDefault(); isiGambar(s.dataset.jenis, s.dataset.id, e.dataTransfer.files[0]); } });
  document.addEventListener('paste', (e) => { const s = diSlot(e), f = e.clipboardData.files[0]; if (s && f) { e.preventDefault(); isiGambar(s.dataset.jenis, s.dataset.id, f); } });
  addEventListener('pagehide', () => { if (P && semua.includes(P)) simpan(P); });

  (async () => {
    try { db = await bukaDb(); } catch (e) { $('#isi').innerHTML = '<div class="kartu">Browser ini menolak penyimpanan. Matikan mode penyamaran lalu buka lagi.</div>'; return; }
    semua = (await tx('proyek', 'readonly', (s) => s.getAll())).sort((a, b) => a.dibuat - b.dibuat);
    // Versi pertama menyimpan contoh sebagai proyek biasa: tandai, dan selamatkan ide yang diketik di dalamnya.
    const asli = AD.contoh();
    for (const p of semua) {
      if (p.contoh || !p.cerita || p.cerita.judul !== asli.cerita.judul || p.cerita.tokoh[0].nama !== 'Raka') continue;
      p.contoh = true;
      if (p.brief.ide.trim() !== asli.brief.ide) p.draf = { ...AD.briefBaru(), ide: p.brief.ide, genre: p.brief.genre, gaya: p.brief.gaya, rasio: p.brief.rasio, bahasa: p.brief.bahasa, catatan: p.brief.catatan };
      p.brief = asli.brief;
      await simpan(p);
    }
    if (!semua.some((p) => !p.contoh)) semua.push(AD.proyekBaru());
    const selamat = semua.find((p) => p.id === localStorage.getItem('ad_kini') && p.contoh && p.draf && p.draf.ide.trim());
    const kini = semua.find((p) => p.id === localStorage.getItem('ad_kini') && !p.contoh);
    await pakai(selamat || kini || semua.find((p) => !p.contoh));
    pindah(P.cerita && !P.contoh ? 'storyboard' : 'ide');
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
    if ('serviceWorker' in navigator && location.hostname !== 'localhost') navigator.serviceWorker.register('sw.js');
  })();
})();
