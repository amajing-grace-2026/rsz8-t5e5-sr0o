/* Amajing Drama: data, prompt, dan pembaca jawaban AI. Tanpa akses ke tampilan. */
'use strict';
(function () {
  const AD = (window.AD = {});

  AD.GENRE = ['Drama keluarga', 'Romantis', 'Balas dendam', 'CEO & pewaris rahasia', 'Pernikahan kontrak', 'Misteri / thriller', 'Horor', 'Komedi', 'Aksi', 'Religi / inspiratif', 'Fantasi / kerajaan'];
  AD.GAYA = [
    ['Film realistis', 'photorealistic live-action cinematic film still, natural skin texture, shallow depth of field, subtle film grain'],
    ['Sinetron Indonesia', 'photorealistic Indonesian television drama, bright clean key lighting, glossy saturated colors, expressive acting'],
    ['Drama Korea', 'photorealistic Korean drama, soft diffused light, pastel color grade, creamy bokeh, elegant framing'],
    ['Gelap dan tegang', 'photorealistic dark thriller, low-key lighting, deep shadows, teal and amber color contrast'],
    ['Animasi 3D', 'high-end 3D animated feature film, stylized proportions, soft global illumination, detailed materials'],
    ['Anime', 'modern Japanese anime film, clean line art, painterly detailed backgrounds, dramatic light'],
  ];
  AD.RASIO = [['9:16', 'vertical 9:16 portrait'], ['16:9', 'horizontal 16:9 landscape']];
  AD.BAHASA = [['Indonesia', 'Indonesian (Bahasa Indonesia)'], ['Jawa', 'Javanese'], ['Inggris', 'English']];
  const KATA_PER_DETIK = 2.2;

  AD.briefBaru = () => ({ ide: '', genre: AD.GENRE[0], gaya: 0, rasio: '9:16', bahasa: 'Indonesia', episode: 10, klip: 15, detik: 8, catatan: '' });
  AD.gayaEn = (b) => (AD.GAYA[b.gaya] || AD.GAYA[0])[1];
  AD.rasioEn = (b) => (AD.RASIO.find((r) => r[0] === b.rasio) || AD.RASIO[0])[1];
  AD.bahasaEn = (b) => (AD.BAHASA.find((r) => r[0] === b.bahasa) || AD.BAHASA[0])[1];
  AD.proyekBaru = () => ({ id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), dibuat: Date.now(), brief: AD.briefBaru(), cerita: null });

  /* ---------- Prompt penulis cerita ---------- */

  const aturanBahasa = (b) => `LANGUAGE
- Fields marked EN: English, concrete and visual (colors, materials, positions, body parts). Never vague words such as "beautiful" or "dramatic" alone.
- Fields marked ID: Indonesian.
- Spoken dialogue: ${AD.bahasaEn(b)}, natural everyday speech.`;

  AD.promptCerita = (p) => {
    const b = p.brief;
    return `You are a showrunner, character designer and production designer for a vertical short-drama series.

BRIEF
- Author's idea: ${b.ide || '(invent an original, gripping idea)'}
- Genre: ${b.genre}
- Visual style: ${AD.gayaEn(b)}
- Frame: ${AD.rasioEn(b)}
- Episodes: exactly ${b.episode}, each ${b.klip} clips of ${b.detik} seconds
- Dialogue language: ${AD.bahasaEn(b)}${b.catatan ? '\n- Author notes: ' + b.catatan : ''}

TASK
Write the story bible: title, characters, locations and the outline of all ${b.episode} episodes. No clip details yet.

RULES
- The author's idea above is the law. Keep every name, power, rule, world and ending it states; the named hero is the main character. Add details, never replace or ignore any part of it.
- Invent names only for people the author did not name.
- Strong hook in episode 1. Every episode ends on a cliffhanger that the next episode answers.
- Keep a small cast (2-6 characters) and few reusable locations (3-8). All characters shown on screen are adults unless the author says otherwise.
- Characters must be easy to tell apart by silhouette, hair and main outfit color.
- "kunci" is a 50-80 word description reused word for word in every image prompt: age, gender, ethnicity, skin tone, face shape, eyes, brows, hair, build, height, full outfit with colors and materials, shoes, accessories, one unique mark. No emotion, no action.
- "sebutan" is how a viewer would point at the character without knowing the name, e.g. "the tall man in the navy suit".
${aturanBahasa(b)}

OUTPUT
Only one valid JSON code block, no other text:
{
  "judul": "ID",
  "logline": "ID, 1 sentence",
  "sinopsis": "ID, 1 paragraph for the whole series including the ending",
  "palet": ["#hex", "#hex", "#hex", "#hex", "#hex"],
  "grading": "EN, color grade and lighting approach for the whole series",
  "tokoh": [{ "id": "C1", "nama": "string", "peran": "ID", "sifat": "ID", "sebutan": "EN", "kunci": "EN", "suara": "EN, voice age, pitch, pace, accent, texture" }],
  "lokasi": [{ "id": "L1", "nama": "ID", "deskripsi": "EN, 50-80 words: architecture, layout left/center/right, foreground and background, materials, colors, props", "cahaya": "EN, time of day, light source and direction", "ambience": "EN, background sounds" }],
  "episode": [{ "no": 1, "judul": "ID", "ringkasan": "ID, 2-3 sentences", "akhir": "ID, the cliffhanger" }]
}`;
  };

  AD.klipKosong = (p, no) => {
    const ep = p.cerita.episode.find((e) => e.no === no);
    const ada = new Set(ep.klip.map((k) => k.no));
    const out = [];
    for (let i = 1; i <= p.brief.klip; i++) if (!ada.has(i)) out.push(i);
    return out;
  };

  AD.promptEpisode = (p, no, ukuran) => {
    const b = p.brief, c = p.cerita;
    const ep = c.episode.find((e) => e.no === no);
    const kosong = AD.klipKosong(p, no);
    const dari = kosong[0];
    let sampai = dari;
    while (kosong.includes(sampai + 1) && sampai - dari + 1 < ukuran) sampai++;
    const dekat = c.episode.filter((e) => Math.abs(e.no - no) <= 2);
    const bible = JSON.stringify({
      judul: c.judul, sinopsis: c.sinopsis,
      tokoh: c.tokoh.map(({ id, nama, peran, sifat, sebutan, kunci, suara }) => ({ id, nama, peran, sifat, sebutan, kunci, suara })),
      lokasi: c.lokasi.map(({ id, nama, deskripsi, cahaya }) => ({ id, nama, deskripsi, cahaya })),
      episode: dekat.map((e) => ({ no: e.no, judul: e.judul, ringkasan: e.ringkasan, akhir: e.akhir })),
    });
    const lalu = ep.klip.filter((k) => k.no < dari).map((k) => `- Clip ${k.no} [${k.lokasi}; ${k.pemain.map((x) => x.id).join(', ')}]: ${k.ringkasan}${k.dialog.length ? ' Dialogue: ' + k.dialog.map((d) => d.id + ': "' + d.teks + '"').join(' ') : ''} Ends: ${k.akhir}`).join('\n');
    const kata = Math.floor(b.detik * KATA_PER_DETIK);
    return `You are the director and storyboard artist of this short-drama series. Author's original idea (stay faithful to it): ${b.ide}

Approved story bible:
${bible}

TASK
Write the storyboard of EPISODE ${no} "${ep.judul}", CLIPS ${dari} to ${sampai} (the episode has ${b.klip} clips in total). Return exactly clips ${dari} to ${sampai}.
Episode: ${ep.ringkasan}
Last clip of the episode (clip ${b.klip}) must deliver: ${ep.akhir}
${lalu ? '\nCLIPS ALREADY WRITTEN (continue from them, do not repeat)\n' + lalu + '\n' : ''}
HOW EACH CLIP IS PRODUCED
1. The reference images of the characters and the location are merged into ONE still image, the first frame.
2. Google Vids animates that still for ${b.detik} seconds.
So describe the first frame precisely, then movement that starts from it.

RULES
- Use only ids from the bible. 0 to 3 characters per clip; list every visible person in "pemain".
- One simple physical action per character. No fights with many moves, no crowds, no readable text.
- Dialogue: at most ${kata} words per clip in total, at most 2 speakers, never overlapping, all inside 0-${b.detik} seconds.
- Vary shot sizes; keep the 180-degree line and screen sides consistent between clips in the same location.
- "awal" of each character is the frozen first frame. "aksi" is the movement, with second ranges covering 0-${b.detik}.
- Clip 1 hooks the viewer within 2 seconds.
${aturanBahasa(b)}

OUTPUT
Only one valid JSON code block, no other text:
{
  "episode_no": ${no},
  "klip": [{
    "no": ${dari}, "judul": "ID, 2-5 words", "ringkasan": "ID, 1-2 sentences", "lokasi": "L1",
    "kamera": { "shot": "EN, shot size", "sudut": "EN, height and angle", "lensa": "EN, focal length and depth of field", "komposisi": "EN, who is left/center/right, foreground/background, headroom", "gerak": "EN, movement with speed and second range", "fokus": "EN, focus subject and any focus pull" },
    "pemain": [{ "id": "C1", "posisi": "EN, place in frame and distance to camera", "hadap": "EN, body direction and eyeline", "awal": "EN, pose, hands and props in first frame", "ekspresi": "EN, brows, eyes, mouth", "pakaian": "EN, only if different from kunci, otherwise empty", "aksi": [{ "dari": 0, "sampai": 3, "gerak": "EN" }], "perubahan": "EN, how the emotion changes" }],
    "interaksi": "EN, first frame only, no timing: distance, height difference, touch and eye contact between characters, empty if alone",
    "cahaya": "EN, key light direction, color, shadows in this clip",
    "latar": "EN, what is visible in the background and what moves in it",
    "dialog": [{ "id": "C1", "dari": 1, "sampai": 4, "teks": "spoken line", "cara": "EN, emotion and delivery" }],
    "sfx": "EN", "musik": "EN", "akhir": "EN, exact last frame"
  }]
}`;
  };

  /* ---------- Membaca jawaban ---------- */

  const str = (x) => (x == null ? '' : Array.isArray(x) ? x.map(str).filter(Boolean).join(', ') : typeof x === 'object' ? Object.values(x).map(str).filter(Boolean).join(', ') : String(x)).trim();
  const arr = (x) => (Array.isArray(x) ? x : x == null || x === '' ? [] : [x]).filter((y) => y && typeof y === 'object');
  const num = (x, d) => { const n = parseFloat(x); return Number.isFinite(n) ? n : d; };

  // Potong di objek lengkap terakhir lalu tutup kurungnya, untuk jawaban yang terputus.
  function tutup(t) {
    const st = []; let inS = false, esc = false, pos = -1, snap = null;
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (inS) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inS = false; continue; }
      if (ch === '"') inS = true;
      else if (ch === '{') st.push('}');
      else if (ch === '[') st.push(']');
      // Hanya item di daftar tingkat atas (klip, tokoh, episode) yang dianggap lengkap.
      else if (ch === '}' || ch === ']') { st.pop(); if (ch === '}' && st.length === 2) { pos = i + 1; snap = st.slice(); } }
    }
    return pos < 0 ? null : t.slice(0, pos) + snap.reverse().join('');
  }
  AD.baca = (raw) => {
    let t = String(raw || '').replace(/```(?:json)?/gi, '').replace(/ /g, ' ');
    const a = t.indexOf('{');
    if (a < 0) throw new Error('Jawaban belum berisi data. Salin seluruh jawaban Gemini, dari tanda { sampai }.');
    t = t.slice(a);
    const z = t.lastIndexOf('}');
    const rapi = (s) => s.replace(/,\s*([}\]])/g, '$1');
    const utuh = z >= 0 ? t.slice(0, z + 1) : t;
    for (const s of [utuh, rapi(utuh), rapi(utuh.replace(/[“”]/g, '"'))]) { try { return { data: JSON.parse(s), putus: false }; } catch (e) { /* coba berikutnya */ } }
    const s = tutup(t);
    if (s) { try { return { data: JSON.parse(rapi(s)), putus: true }; } catch (e) { /* gagal */ } }
    throw new Error('Jawaban tidak terbaca atau terpotong. Minta Gemini mengulang jawabannya, lalu tempel lagi.');
  };

  function cari(list, x) {
    const s = str(x).toLowerCase();
    if (!s) return null;
    return list.find((i) => i.id.toLowerCase() === s) || list.find((i) => i.nama.toLowerCase() === s) || null;
  }
  function normKlip(p, k, no) {
    const c = p.cerita, km = k.kamera && typeof k.kamera === 'object' ? k.kamera : { shot: k.kamera };
    const kamera = {};
    ['shot', 'sudut', 'lensa', 'komposisi', 'gerak', 'fokus'].forEach((f) => (kamera[f] = str(km[f])));
    const lok = cari(c.lokasi, k.lokasi || k.lokasi_id);
    const pemain = [];
    arr(k.pemain).forEach((x) => {
      const t = cari(c.tokoh, x.id || x.nama);
      if (!t || pemain.some((q) => q.id === t.id)) return;
      const o = { id: t.id };
      ['posisi', 'hadap', 'awal', 'ekspresi', 'pakaian', 'perubahan'].forEach((f) => (o[f] = str(x[f])));
      o.aksi = typeof x.aksi === 'string' ? [{ dari: 0, sampai: p.brief.detik, gerak: x.aksi }] : arr(x.aksi).map((a) => ({ dari: num(a.dari, 0), sampai: num(a.sampai, p.brief.detik), gerak: str(a.gerak) }));
      pemain.push(o);
    });
    const o = { no, judul: str(k.judul), ringkasan: str(k.ringkasan), lokasi: lok ? lok.id : c.lokasi[0] ? c.lokasi[0].id : '', kamera, pemain };
    ['interaksi', 'cahaya', 'latar', 'sfx', 'musik', 'akhir'].forEach((f) => (o[f] = str(k[f])));
    o.dialog = arr(k.dialog).map((d) => { const t = cari(c.tokoh, d.id || d.nama); return { id: t ? t.id : '', dari: num(d.dari, 0), sampai: num(d.sampai, p.brief.detik), teks: str(d.teks), cara: str(d.cara) }; }).filter((d) => d.teks);
    o.selesai = { gambar: false, video: false };
    return o;
  }

  AD.masukkan = (p, obj) => {
    if (Array.isArray(obj.klip)) {
      if (!p.cerita) throw new Error('Buat cerita dulu sebelum storyboard.');
      const no = num(obj.episode_no, 0);
      const ep = p.cerita.episode.find((e) => e.no === no);
      if (!ep) throw new Error('Nomor episode di jawaban tidak cocok dengan cerita ini.');
      let n = 0;
      const kosong = new Set(AD.klipKosong(p, no));
      arr(obj.klip).forEach((k) => {
        const kn = num(k.no, 0);
        if (!kosong.has(kn)) return; // klip yang sudah ada tidak ditimpa
        kosong.delete(kn); ep.klip.push(normKlip(p, k, kn)); n++;
      });
      if (!n) throw new Error('Klip di jawaban ini sudah ada atau nomornya tidak cocok. Salin prompt terbaru lalu coba lagi.');
      ep.klip.sort((x, y) => x.no - y.no);
      return `Episode ${no}: ${n} klip ditambahkan.`;
    }
    if (arr(obj.tokoh).length && arr(obj.episode).length) {
      if (p.cerita) throw new Error('Proyek ini sudah punya cerita. Buat proyek baru untuk cerita lain.');
      const c = { judul: str(obj.judul) || 'Tanpa judul', logline: str(obj.logline), sinopsis: str(obj.sinopsis), grading: str(obj.grading) };
      c.palet = (Array.isArray(obj.palet) ? obj.palet : []).map(String).filter((x) => /^#[0-9a-f]{6}$/i.test(x)).slice(0, 5);
      c.tokoh = arr(obj.tokoh).map((t, i) => ({ id: 'C' + (i + 1), nama: str(t.nama) || 'Tokoh ' + (i + 1), peran: str(t.peran), sifat: str(t.sifat), sebutan: str(t.sebutan), kunci: str(t.kunci), suara: str(t.suara) }));
      c.lokasi = arr(obj.lokasi).map((l, i) => ({ id: 'L' + (i + 1), nama: str(l.nama) || 'Lokasi ' + (i + 1), deskripsi: str(l.deskripsi), cahaya: str(l.cahaya), ambience: str(l.ambience) }));
      c.episode = arr(obj.episode).slice(0, p.brief.episode).map((e, i) => ({ no: i + 1, judul: str(e.judul) || 'Episode ' + (i + 1), ringkasan: str(e.ringkasan), akhir: str(e.akhir), klip: [] }));
      if (!c.lokasi.length) throw new Error('Jawaban belum berisi lokasi. Minta Gemini mengulang jawabannya.');
      p.cerita = c;
      const kurang = p.brief.episode - c.episode.length;
      return `Cerita "${c.judul}" masuk: ${c.tokoh.length} tokoh, ${c.lokasi.length} lokasi, ${c.episode.length} episode.` + (kurang > 0 ? ` Catatan: Gemini menulis ${kurang} episode lebih sedikit dari permintaan.` : '');
    }
    throw new Error('Format jawaban tidak dikenali. Pakai prompt dari aplikasi ini.');
  };

  /* ---------- Prompt gambar & video ---------- */

  const titik = (s) => { s = (s || '').trim(); return s && !/[.!?]$/.test(s) ? s + '.' : s; };
  // Baris "label: isi" yang dilewati bila kosong.
  const baris = (pairs) => pairs.filter((x) => x[1]).map((x) => `- ${x[0]}: ${titik(x[1])}`).join('\n');
  const blok = (judul, isi) => (isi ? `${judul}\n${isi}` : '');
  const gabung = (...x) => x.filter(Boolean).join('\n\n');

  AD.promptTokoh = (p, t) => gabung(
    `Create a CHARACTER REFERENCE SHEET of one person for a film production.`,
    blok('CHARACTER: ' + t.nama, t.kunci),
    blok('LAYOUT', `- One wide 16:9 image on a plain light-gray studio background.
- Left half: full body from head to shoes, standing straight, facing the camera, arms relaxed at the sides.
- Right half: the same person, close-up of face and shoulders, facing the camera.
- Neutral expression, mouth closed, eyes open and looking at the camera.`),
    blok('LIGHT AND STYLE', `- Soft even studio light, accurate skin tone and fabric colors, sharp focus on the whole person.\n- Style: ${AD.gayaEn(p.brief)}.`),
    blok('RULES', `- Exactly the same face, hair and outfit in both views.\n- Both hands visible with five fingers each.\n- No other people, props, text, labels, logo or watermark.`));

  AD.promptLokasi = (p, l) => gabung(
    `Create an EMPTY LOCATION PLATE for a film production. There are no people in it.`,
    blok('LOCATION: ' + l.nama, l.deskripsi),
    blok('LIGHT', baris([['Light', l.cahaya], ['Color grade', p.cerita.grading]])),
    blok('CAMERA', `- Format: ${AD.rasioEn(p.brief)}.\n- Wide shot at eye level, 28mm lens, everything in focus.\n- Keep open floor space in the foreground and middle where actors can stand later.`),
    blok('STYLE', `- ${AD.gayaEn(p.brief)}.`),
    blok('RULES', `- No people, animals, reflections of people, text, readable signs, logo or watermark.\n- Straight verticals and believable scale of doors and furniture.`));

  const tokohDari = (p, id) => p.cerita.tokoh.find((t) => t.id === id) || { id, nama: id, sebutan: '', kunci: '', suara: '' };
  AD.tokohDari = tokohDari;
  AD.lokasiDari = (p, id) => p.cerita.lokasi.find((l) => l.id === id) || { id, nama: id, deskripsi: '', cahaya: '', ambience: '' };

  // Klip tepat sebelumnya di lokasi sama dengan tokoh yang sama: dipakai sebagai acuan kesinambungan.
  AD.klipAcuan = (ep, k) => {
    const q = ep.klip.find((x) => x.no === k.no - 1);
    return q && q.lokasi === k.lokasi && q.pemain.some((x) => k.pemain.some((y) => y.id === x.id)) ? q : null;
  };
  // Daftar gambar yang dilampirkan ke Gemini, berurutan. pakaiAcuan = gambar klip sebelumnya sudah ada.
  AD.lampiran = (p, ep, k, pakaiAcuan) => {
    const out = k.pemain.map((x, i) => ({ jenis: 'tokoh', id: x.id, nama: tokohDari(p, x.id).nama, label: `Tokoh ${i + 1}` }));
    out.push({ jenis: 'lokasi', id: k.lokasi, nama: AD.lokasiDari(p, k.lokasi).nama, label: 'Lokasi' });
    const a = pakaiAcuan && AD.klipAcuan(ep, k);
    if (a) out.push({ jenis: 'klip', id: ep.no + '-' + a.no, nama: 'Hasil gabungan klip ' + a.no, label: 'Acuan' });
    return out;
  };

  AD.promptGabung = (p, ep, k, pakaiAcuan) => {
    const b = p.brief, n = k.pemain.length, l = AD.lokasiDari(p, k.lokasi), lamp = AD.lampiran(p, ep, k, pakaiAcuan);
    const daftar = lamp.map((x, i) => {
      if (x.jenis === 'tokoh') return `- Image ${i + 1} = CHARACTER ${i + 1} (${x.nama}). Use this face, hair, body and outfit.`;
      if (x.jenis === 'lokasi') return `- Image ${i + 1} = LOCATION (${x.nama}). Use this place as the background.`;
      return `- Image ${i + 1} = PREVIOUS SHOT. Use only to match lighting, colors and outfit details. Do not copy its framing or poses.`;
    }).join('\n');
    const orang = k.pemain.map((x, i) => {
      const t = tokohDari(p, x.id);
      return blok(`CHARACTER ${i + 1}: ${t.nama} (from Image ${i + 1})`, baris([
        ['Identity, must match the image', t.kunci], ['Outfit change for this shot', x.pakaian], ['Position in frame', x.posisi],
        ['Body direction and eyeline', x.hadap], ['Pose, hands and props', x.awal], ['Facial expression', x.ekspresi],
      ]));
    });
    const ruang = `Image ${n + 1}`;
    return gabung(
      n ? `Combine the ${lamp.length} attached images into ONE single, seamless film frame. ${n === 1 ? 'The character is' : `${n === 2 ? 'Both' : 'All ' + n} characters are`} physically present in the location, as if photographed there by one camera at one moment.`
        : `Turn the attached location image${lamp.length > 1 ? 's' : ''} into ONE film frame with the new camera framing below. There are no people in it.`,
      blok('ATTACHED IMAGES', daftar),
      blok('CAMERA AND COMPOSITION', baris([['Format', AD.rasioEn(b)], ['Shot size', k.kamera.shot], ['Angle', k.kamera.sudut], ['Lens', k.kamera.lensa], ['Composition', k.kamera.komposisi]])),
      ...orang,
      blok('RELATION BETWEEN CHARACTERS', n > 1 ? baris([['Staging', k.interaksi || 'natural conversation distance, believable height difference']]) : ''),
      blok(`LOCATION: ${l.nama} (from ${ruang})`, baris([['Place', l.deskripsi], ['Visible in this shot', k.latar]])),
      blok('LIGHT AND COLOR', baris([['Light', k.cahaya || l.cahaya], ['Color grade', p.cerita.grading], ['Style', AD.gayaEn(b)]])),
      n ? blok('BLENDING', `- Relight every character with the light of the location: same direction, color and softness.
- Correct scale and perspective, feet on the same ground plane, natural contact shadows on floor and furniture.
- Same sharpness, grain and color on people and background. No cut-out edges or halos.`) : '',
      blok('RULES', `- ${n ? `Exactly ${n} ${n === 1 ? 'person' : 'people'} in the frame. Never duplicate, swap or mix faces or outfits.` : 'No people in the frame.'}
${n ? '- Remove the gray studio background and the two-view layout of the reference sheets. Show each character only once.\n- Frozen moment just before the action starts, mouths closed. Five fingers on each hand.\n' : ''}- One full-frame picture. No collage, split screen, border, text, subtitle, logo or watermark.`));
  };

  // Penunjuk tokoh yang dipahami AI video (tidak mengenal nama).
  const sebut = (p, id) => tokohDari(p, id).sebutan || tokohDari(p, id).nama;

  AD.promptVids = (p, ep, k) => {
    const b = p.brief, l = AD.lokasiDari(p, k.lokasi), n = k.pemain.length;
    const orang = k.pemain.map((x, i) => {
      const t = tokohDari(p, x.id);
      const aksi = x.aksi.filter((a) => a.gerak).map((a) => `- ${a.dari}s to ${a.sampai}s: ${titik(a.gerak)}`).join('\n');
      const bicara = k.dialog.some((d) => d.id === x.id);
      return blok(`CHARACTER ${i + 1}: ${t.nama}, ${sebut(p, x.id)}`, [
        baris([['Position', x.posisi], ['Starts', x.awal], ['Looks toward', x.hadap], ['Starting expression', x.ekspresi]]), aksi,
        baris([['Emotion change', x.perubahan], ['Voice', bicara ? t.suara : ''], ['Mouth', bicara ? '' : 'stays closed for the whole clip, only listens and reacts']]),
      ].filter(Boolean).join('\n'));
    });
    const dlg = k.dialog.map((d) => d.id && k.pemain.some((x) => x.id === d.id)
      ? `- ${d.dari}s to ${d.sampai}s, ${tokohDari(p, d.id).nama} (${sebut(p, d.id)}) says in ${AD.bahasaEn(b)}${d.cara ? ', ' + d.cara.replace(/[.]$/, '') : ''}: "${d.teks}"`
      : `- ${d.dari}s to ${d.sampai}s, ${d.id ? 'off-screen voice of ' + tokohDari(p, d.id).nama + ' (' + tokohDari(p, d.id).suara + ')' : 'narrator'} says in ${AD.bahasaEn(b)}${d.cara ? ', ' + d.cara.replace(/[.]$/, '') : ''}: "${d.teks}"`).join('\n');
    return gabung(
      `Animate the uploaded image into one continuous ${b.detik}-second shot, ${AD.rasioEn(b)}. The image is the exact first frame. Keep every face, outfit, and the location unchanged.`,
      blok('CAMERA', baris([['Shot', k.kamera.shot], ['Angle', k.kamera.sudut], ['Lens', k.kamera.lensa], ['Movement', k.kamera.gerak || 'locked-off static camera'], ['Focus', k.kamera.fokus]])),
      ...orang,
      blok('INTERACTION', n > 1 && k.interaksi ? baris([['Between characters', k.interaksi]]) : ''),
      blok('DIALOGUE', dlg ? dlg + '\n- Accurate lip sync. Only the named speaker moves the lips. Nothing else is spoken.' : '- No one speaks in this clip.'),
      blok('LOCATION AND LIGHT', baris([['Place', l.nama], ['Background', k.latar], ['Light', k.cahaya || l.cahaya], ['Style', AD.gayaEn(b)]])),
      blok('SOUND', baris([['Ambience', l.ambience], ['Effects', k.sfx], ['Music', k.musik]])),
      blok('LAST FRAME', titik(k.akhir)),
      blok('RULES', `- One continuous take, no cuts. Natural, realistic speed and body weight.
- ${n ? `Only ${n} ${n === 1 ? 'person' : 'people'} in the shot, nobody enters or leaves unless stated above. ` : 'No people appear. '}No morphing or extra fingers.
- No subtitles, captions, on-screen text, logo or watermark.`));
  };

  AD.promptVidsRingkas = (p, ep, k) => {
    const b = p.brief;
    const orang = k.pemain.map((x) => `${sebut(p, x.id)}: ${x.aksi.map((a) => a.gerak.replace(/[.]$/, '')).filter(Boolean).join(', then ') || x.ekspresi}`).join('. ');
    const dlg = k.dialog.map((d) => `${d.id ? sebut(p, d.id) : 'Narrator'} says in ${AD.bahasaEn(b)}: "${d.teks}"`).join(' ');
    return [`Animate this image, one ${b.detik}-second take, same faces and outfits.`, titik('Camera: ' + [k.kamera.shot, k.kamera.gerak].filter(Boolean).join(', ')), titik(orang), dlg || 'No one speaks.', k.sfx ? titik('Sound: ' + k.sfx) : '', 'No subtitles, no text.'].filter(Boolean).join(' ');
  };

  AD.dialogPanjang = (p, k) => k.dialog.reduce((s, d) => s + d.teks.split(/\s+/).length, 0) > Math.floor(p.brief.detik * KATA_PER_DETIK) + 2;

  AD.semuaTeks = (p) => {
    const c = p.cerita, g = '\n\n' + '='.repeat(60) + '\n';
    let s = `AMAJING DRAMA: ${c.judul}\n${c.logline}\n\n${c.sinopsis}`;
    c.tokoh.forEach((t) => (s += `${g}TOKOH ${t.id}: ${t.nama} (Gemini)\n\n${AD.promptTokoh(p, t)}`));
    c.lokasi.forEach((l) => (s += `${g}LOKASI ${l.id}: ${l.nama} (Gemini)\n\n${AD.promptLokasi(p, l)}`));
    c.episode.forEach((ep) => ep.klip.forEach((k) => {
      s += `${g}EPISODE ${ep.no}, KLIP ${k.no}: ${k.judul}\n${k.ringkasan}\n\nLAMPIRKAN KE GEMINI:\n${AD.lampiran(p, ep, k, false).map((x, i) => `${i + 1}. ${x.label}: ${x.nama}`).join('\n')}\n\n[A] GABUNG GAMBAR DI GEMINI\n\n${AD.promptGabung(p, ep, k, false)}\n\n[B] GOOGLE VIDS\n\n${AD.promptVids(p, ep, k)}`;
    }));
    return s;
  };
})();
