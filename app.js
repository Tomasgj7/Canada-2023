{
// ---------------------------------------------------------------
// Magatzem de fotos. PROTOTIP: les fotos es guarden al navegador
// (IndexedDB), només en aquest dispositiu. Per a la versió final
// es canviarà aquest bloc per un servei al núvol, sense tocar la resta.
// ---------------------------------------------------------------
const DB = (() => {
  let dbp;
  const open = () => dbp ??= new Promise((ok, ko) => {
    const r = indexedDB.open('canada2023', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('fotos', { keyPath: 'id' }); r.result.createObjectStore('punts', { keyPath: 'id' }); };
    r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
  });
  const tx = async (st, mode, fn) => { const db = await open(); return new Promise((ok, ko) => { const t = db.transaction(st, mode); const r = fn(t.objectStore(st)); t.oncomplete = () => ok(r?.result); t.onerror = () => ko(t.error); }); };
  return {
    totes: st => tx(st, 'readonly', s => s.getAll()),
    posa: (st, v) => tx(st, 'readwrite', s => s.put(v)),
    treu: (st, id) => tx(st, 'readwrite', s => s.delete(id)),
  };
})();

const V = window.VIATGE, P = V.parades, R = window.RUTA;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const km = (a, b) => { const r = Math.PI / 180, x = (b[1] - a[1]) * r * Math.cos((a[0] + b[0]) * r / 2), y = (b[0] - a[0]) * r; return Math.hypot(x, y) * 6371; };
let fotos = [], punts = [], urls = new Map(), actiu = null, modePunt = false, desti = null;

$('titol').textContent = V.titol;
$('subtitol').textContent = V.subtitol + ' · ruta en autocaravana';
$('sP').textContent = P.length;
$('sK').textContent = Math.round(R.filter(f => !f.ferri).reduce((s, f) => s + f.c.slice(1).reduce((t, p, i) => t + km(f.c[i], p), 0), 0)).toLocaleString('ca');

// ---------------- mapa ----------------
const esri = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
const satel = L.tileLayer(esri + 'World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Imatges © Esri, Maxar, Earthstar Geographics' });
const etiq = L.layerGroup([
  L.tileLayer(esri + 'Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, opacity: .7 }),
  L.tileLayer(esri + 'Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19 })]);
const s2 = L.tileLayer('https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/{z}/{y}/{x}.jpg', { maxNativeZoom: 15, maxZoom: 19, attribution: 'Sentinel-2 cloudless 2020 by EOX (CC BY-NC-SA 4.0)' });
const topo = L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', { maxZoom: 17, attribution: '© OpenStreetMap, SRTM · OpenTopoMap (CC-BY-SA)' });
const map = L.map('mapa', { layers: [satel, etiq], zoomControl: false, worldCopyJump: false });
L.control.zoom({ position: 'bottomright' }).addTo(map);
L.control.layers({ 'Satèl·lit': satel, 'Satèl·lit sense núvols': s2, 'Mapa topogràfic': topo }, { 'Noms i carreteres': etiq }, { position: 'bottomright' }).addTo(map);
L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(map);

for (const f of R) L.polyline(f.c, { color: '#fff', weight: f.ferri ? 6 : 8, opacity: .9 }).addTo(map);
for (const f of R) L.polyline(f.c, { color: '#d52b1e', weight: 4.5, dashArray: f.ferri ? '8 8' : null }).addTo(map);
const bounds = L.latLngBounds(P.map(p => [p.lat, p.lon]));
map.fitBounds(bounds, { padding: [30, 30] });
requestAnimationFrame(() => { map.invalidateSize(); map.fitBounds(bounds, { padding: [30, 30] }); });
addEventListener('resize', () => map.invalidateSize());

const marc = {};
for (const p of P) {
  marc[p.n] = L.marker([p.lat, p.lon], { icon: L.divIcon({ className: '', html: `<div class="mk" data-n="${p.n}">${p.n}</div>`, iconSize: [32, 32], iconAnchor: [16, 16] }), zIndexOffset: 1000, title: p.nom, keyboard: true })
    .bindTooltip(esc(p.nom), { className: 'lbl', direction: 'top', offset: [0, -16] })
    .on('click', () => obre(p.n)).addTo(map);
}
for (const p of P) for (const l of p.llocs) {
  if (l.barca) L.polyline([[p.llocs.find(x => x.nom === 'Maligne Lake')?.lat ?? p.lat, p.llocs.find(x => x.nom === 'Maligne Lake')?.lon ?? p.lon], [l.lat, l.lon]], { color: '#fff', weight: 3, dashArray: '6 6' }).addTo(map);
  if (l.amaga) continue;
  L.marker([l.lat, l.lon], { icon: L.divIcon({ className: '', html: '<div class="sub"></div>', iconSize: [20, 20], iconAnchor: [10, 10] }), zIndexOffset: 500, title: l.nom })
    .bindTooltip(esc(l.nom), { className: 'lbl', direction: 'top', offset: [0, -8] }).on('click', () => obreLloc(p.n, l.nom)).addTo(map);
}
const capaFotos = L.layerGroup().addTo(map);

// ---------------- llistat ----------------
const url = f => { if (!urls.has(f.id + 't')) urls.set(f.id + 't', URL.createObjectURL(f.thumb)); return urls.get(f.id + 't'); };
const urlGran = f => { if (!urls.has(f.id)) urls.set(f.id, URL.createObjectURL(f.blob)); return urls.get(f.id); };
const deParada = n => fotos.filter(f => f.parada === n).sort((a, b) => (a.data || '').localeCompare(b.data || ''));
const dePunt = id => fotos.filter(f => f.punt === id);
const deLloc = (n, nom) => fotos.filter(f => f.parada === n && f.lloc === nom).sort((a, b) => (a.data || '').localeCompare(b.data || ''));
const icCam = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 8a2 2 0 0 1 2-2h2l2-2h6l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="4"/></svg>';

function llista() {
  let h = '', reg = '';
  for (const p of P) {
    if (p.regio !== reg) { reg = p.regio; h += `<div class="regio">${esc(reg)}</div>`; }
    const fs = deParada(p.n);
    h += `<button class="par" data-n="${p.n}"><span class="num">${p.n}</span><span><span class="nom">${esc(p.nom)}</span>${p.dies ? `<small>${esc(p.dies)} · ${esc(p.durada)}</small>` : ''}</span>
      ${fs.length ? `<span class="thumbs">${fs.slice(0, 2).map(f => `<img src="${url(f)}" alt="">`).join('')}</span>` : ''}</button>`;
  }
  if (punts.length) {
    h += `<div class="regio">Punts al camí</div>`;
    for (const q of punts) h += `<button class="par" data-q="${esc(q.id)}"><span class="num" style="background:#f6b73c">•</span><span class="nom">${esc(q.nom)}</span><span class="cnt">${icCam}${dePunt(q.id).length}</span></button>`;
  }
  $('cos').innerHTML = h;
  $('sF').textContent = fotos.length;
  // fotos amb ubicació pròpia (fora d'una parada): miniatures al mapa
  capaFotos.clearLayers();
  for (const q of punts) {
    const fs = dePunt(q.id);
    const html = fs.length ? `<div class="ph" style="background-image:url(${url(fs[0])})"></div>` : '<div class="pin"></div>';
    L.marker([q.lat, q.lon], { icon: L.divIcon({ className: '', html, iconSize: [38, 38], iconAnchor: [19, 19] }) })
      .bindTooltip(esc(q.nom), { className: 'lbl', direction: 'top', offset: [0, -18] }).on('click', () => obrePunt(q.id)).addTo(capaFotos);
  }
}
$('cos').addEventListener('click', e => { const b = e.target.closest('.par'); if (!b) return; b.dataset.n ? obre(+b.dataset.n) : obrePunt(b.dataset.q); });

// ---------------- detall d'una parada ----------------
function marca(n) { document.querySelectorAll('.mk').forEach(m => m.classList.toggle('act', +m.dataset.n === n)); }
function obre(n, vola = true) {
  const p = P.find(x => x.n === n); actiu = { tipus: 'parada', n };
  const fs = deParada(n), i = P.indexOf(p);
  $('detall').innerHTML = `
    <div class="top"><button class="btn" id="dTorna"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M15 5l-7 7 7 7"/></svg>Tota la ruta</button><span class="meta">${esc(p.regio)}</span></div>
    <h2><span class="num">${p.n}</span>${esc(p.nom)}</h2>
    <p class="meta"><b>${esc(p.dies)}</b> · ${esc(p.durada)}</p>
    <p class="desc">${esc(p.descripcio)}</p>
    ${p.llocs.length ? `<ul class="acts">${p.llocs.map(l => `<li><button class="chip" data-l="${esc(l.nom)}">${esc(l.nom)} <span>${deLloc(p.n, l.nom).length || ''}</span></button></li>`).join('')}</ul>` : ''}
    ${galeria(fs)}
    <div class="drop" id="drop">${fs.length ? '' : '<div>Encara no hi ha fotos d\'aquesta parada.</div>'}Arrossega-les aquí o<br><button class="btn pri" id="dAfegeix">${icCam}Afegeix fotos a ${esc(p.nom)}</button></div>
    <div class="nav">${i > 0 ? `<button class="btn" data-ves="${P[i - 1].n}">← ${P[i - 1].n}. ${esc(P[i - 1].nom)}</button>` : '<span></span>'}${i < P.length - 1 ? `<button class="btn" data-ves="${P[i + 1].n}">${P[i + 1].n}. ${esc(P[i + 1].nom)} →</button>` : ''}</div>
    <p class="ajuda">Consell: si les fotos tenen ubicació GPS, fes servir «Afegeix fotos» a dalt del mapa i es col·locaran soles al seu lloc.</p><div style="height:24px"></div>`;
  mostraDetall(fs);
  $('dAfegeix').onclick = () => tria({ parada: n });
  zonaDrop({ parada: n });
  marca(n);
  if (vola) map.flyTo([p.lat, p.lon], Math.max(map.getZoom(), 11), { duration: 1.2 });
}
function obreLloc(n, nom) {
  const p = P.find(x => x.n === n), l = p.llocs.find(x => x.nom === nom); if (!l) return;
  actiu = { tipus: 'lloc', n, nom };
  const fs = deLloc(n, nom);
  $('detall').innerHTML = `
    <div class="top"><button class="btn" id="dTorna"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M15 5l-7 7 7 7"/></svg>${p.n}. ${esc(p.nom)}</button><span class="meta">${esc(p.regio)}</span></div>
    <h2><span class="subgran"></span>${esc(l.nom)}</h2>
    <p class="meta">Dins de la parada ${p.n} · ${esc(p.nom)} · <b>${esc(p.dies)}</b></p>
    ${galeria(fs)}
    <div class="drop" id="drop">${fs.length ? '' : '<div>Encara no hi ha fotos d\'aquest lloc.</div>'}Arrossega-les aquí o<br><button class="btn pri" id="dAfegeix">${icCam}Afegeix fotos a ${esc(l.nom)}</button></div>
    <div class="nav"><button class="btn" id="dTorna3">← Tornar a ${esc(p.nom)}</button></div><div style="height:24px"></div>`;
  mostraDetall(fs);
  $('dTorna').onclick = $('dTorna3').onclick = () => obre(n);
  $('dAfegeix').onclick = () => tria({ parada: n, lloc: nom });
  zonaDrop({ parada: n, lloc: nom });
  marca(null);
  map.flyTo([l.lat, l.lon], Math.max(map.getZoom(), 14), { duration: 1.2 });
}
function obrePunt(id) {
  const q = punts.find(x => x.id === id); if (!q) return; actiu = { tipus: 'punt', id };
  const fs = dePunt(id);
  $('detall').innerHTML = `
    <div class="top"><button class="btn" id="dTorna"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M15 5l-7 7 7 7"/></svg>Tota la ruta</button><span class="meta">Punt al camí</span></div>
    <h2><span class="num" style="background:#f6b73c">•</span>${esc(q.nom)}</h2>
    <p class="meta">${esc(q.entre || '')}</p>
    ${galeria(fs)}
    <div class="drop" id="drop">Arrossega fotos aquí o<br><button class="btn pri" id="dAfegeix">${icCam}Afegeix fotos</button></div>
    <div class="nav"><button class="btn" id="dEsbPunt">Esborra aquest punt</button></div><div style="height:24px"></div>`;
  mostraDetall(fs);
  $('dAfegeix').onclick = () => tria({ punt: id });
  $('dEsbPunt').onclick = async () => { for (const f of fs) await DB.treu('fotos', f.id); await DB.treu('punts', id); await carrega(); torna(); };
  zonaDrop({ punt: id });
  marca(null);
  map.flyTo([q.lat, q.lon], Math.max(map.getZoom(), 12), { duration: 1.2 });
}
const galeria = fs => fs.length ? `<div class="galeria">${fs.map((f, i) => `<button data-i="${i}" aria-label="Obre la foto ${i + 1}"><img src="${url(f)}" alt="" loading="lazy"></button>`).join('')}</div>` : '';
function mostraDetall(fs) {
  $('cos').style.display = 'none'; $('detall').classList.add('on'); $('detall').scrollTop = 0; $('panel').classList.add('gran');
  $('dTorna').onclick = torna;
  $('detall').querySelectorAll('[data-ves]').forEach(b => b.onclick = () => obre(+b.dataset.ves));
  $('detall').querySelectorAll('[data-l]').forEach(b => b.onclick = () => obreLloc(actiu.n, b.dataset.l));
  $('detall').querySelectorAll('.galeria button').forEach(b => b.onclick = () => visor(fs, +b.dataset.i));
}
function torna() { actiu = null; $('detall').classList.remove('on'); $('cos').style.display = ''; $('panel').classList.remove('gran'); marca(null); map.flyToBounds(bounds, { padding: [30, 30], duration: 1 }); }
function refresca() { llista(); if (actiu?.tipus === 'parada') obre(actiu.n, false); else if (actiu?.tipus === 'lloc') obreLloc(actiu.n, actiu.nom); else if (actiu?.tipus === 'punt') obrePunt(actiu.id); }

function zonaDrop(d) {
  const z = $('drop');
  z.ondragover = e => { e.preventDefault(); z.classList.add('over'); };
  z.ondragleave = () => z.classList.remove('over');
  z.ondrop = e => { e.preventDefault(); z.classList.remove('over'); afegeix([...e.dataTransfer.files], d); };
}

// ---------------- afegir fotos ----------------
function tria(d) { desti = d; $('fitxers').value = ''; $('fitxers').click(); }
$('fitxers').onchange = e => afegeix([...e.target.files], desti);
$('bGps').onclick = () => tria(null);

function avis(t, ms = 3500) { const a = $('avis'); a.textContent = t; a.classList.add('on'); clearTimeout(avis.t); if (ms) avis.t = setTimeout(() => a.classList.remove('on'), ms); }

async function redueix(file, max) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise(ok => c.toBlob(ok, 'image/jpeg', max > 500 ? .86 : .8));
}
function mesProper(lat, lon) {
  let best = null;
  for (const p of P) for (const q of [p, ...p.llocs]) { const d = km([lat, lon], [q.lat, q.lon]); if (!best || d < best.d) best = { p, d, lloc: q === p ? null : q.nom }; }
  return best;
}
function trams(lat, lon) { // entre quines parades queda un punt
  let best = null;
  for (const f of R) for (const c of f.c) { const d = km([lat, lon], c); if (!best || d < best.d) best = { f, d }; }
  const a = P.find(p => p.n === best.f.de), b = P.find(p => p.n === best.f.a);
  return a.n === b.n ? `A la zona de ${a.n}. ${a.nom}` : `Entre ${a.n}. ${a.nom} i ${b.n}. ${b.nom}`;
}

async function afegeix(files, d) {
  files = files.filter(f => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name));
  if (!files.length) return;
  let fet = 0, sensePos = 0, errors = 0;
  for (const file of files) {
    avis(`Afegint fotos… ${fet + 1} de ${files.length}`, 0);
    try {
      let gps = null, data = '';
      try { gps = await exifr.gps(file); } catch (_) { }
      try { const ex = await exifr.parse(file, ['DateTimeOriginal']); if (ex?.DateTimeOriginal) data = new Date(ex.DateTimeOriginal).toISOString(); } catch (_) { }
      const f = { id: crypto.randomUUID(), nom: file.name, data, lat: gps?.latitude ?? null, lon: gps?.longitude ?? null, parada: null, punt: null, afegida: Date.now() };
      if (d?.parada) { f.parada = d.parada; if (d.lloc) f.lloc = d.lloc; }
      else if (d?.punt) f.punt = d.punt;
      else if (f.lat != null) {
        const m = mesProper(f.lat, f.lon);
        if (m.d < 12) { f.parada = m.p.n; if (m.lloc && m.d < 3) f.lloc = m.lloc; }
        else { // foto feta pel camí: crea (o reaprofita) un punt a prop
          let q = punts.find(q => km([q.lat, q.lon], [f.lat, f.lon]) < 3);
          if (!q) { q = { id: crypto.randomUUID(), nom: 'Pel camí', lat: f.lat, lon: f.lon, entre: trams(f.lat, f.lon) }; punts.push(q); await DB.posa('punts', q); }
          f.punt = q.id;
        }
      } else { sensePos++; continue; }
      f.blob = await redueix(file, 2000);
      f.thumb = await redueix(file, 420);
      await DB.posa('fotos', f); fotos.push(f); fet++;
    } catch (e) { console.error(e); errors++; }
  }
  refresca();
  let t = fet === 1 ? '1 foto afegida.' : `${fet} fotos afegides.`;
  if (sensePos) t += sensePos === 1 ? ' 1 foto no tenia ubicació: obre la parada i afegeix-la des d\'allà.' : ` ${sensePos} fotos no tenien ubicació: obre la parada i afegeix-les des d'allà.`;
  if (errors) t += ` ${errors} no s'han pogut llegir (si són HEIC de l'iPhone, prova-ho amb Safari o exporta-les com a JPG).`;
  avis(t, 7000);
}

// punt manual al camí
$('bPunt').onclick = () => { modePunt = !modePunt; $('bPunt').classList.toggle('pri', modePunt); map.getContainer().style.cursor = modePunt ? 'crosshair' : ''; avis(modePunt ? 'Clica al mapa on vau fer la parada.' : 'Cancel·lat.', modePunt ? 0 : 1500); };
let nouLL = null;
map.on('click', e => { if (!modePunt) return; modePunt = false; $('bPunt').classList.remove('pri'); map.getContainer().style.cursor = ''; $('avis').classList.remove('on'); nouLL = e.latlng; $('iPunt').value = ''; $('dPunt').showModal(); });
$('pCancel').onclick = () => $('dPunt').close();
$('fPunt').onsubmit = async () => {
  const q = { id: crypto.randomUUID(), nom: $('iPunt').value.trim() || 'Pel camí', lat: nouLL.lat, lon: nouLL.lng, entre: trams(nouLL.lat, nouLL.lng) };
  punts.push(q); await DB.posa('punts', q); llista(); obrePunt(q.id); tria({ punt: q.id });
};

// ---------------- visor ----------------
let vl = [], vi = 0;
function visor(l, i) { vl = [...l]; vi = i; $('visor').classList.add('on'); pinta(); $('vTanca').focus(); }
function pinta() {
  const f = vl[vi]; $('vImg').src = urlGran(f); posaZoom(1, 0, 0);
  const nomP = P.find(p => p.n === f.parada)?.nom;
  const lloc = f.parada ? (f.lloc && f.lloc !== nomP ? f.lloc + ' · ' : '') + nomP : punts.find(q => q.id === f.punt)?.nom;
  $('vTxt').textContent = `${vi + 1} / ${vl.length} · ${lloc || ''}${f.data ? ' · ' + new Date(f.data).toLocaleDateString('ca', { day: 'numeric', month: 'long', year: 'numeric' }) : ''}`;
}
const mou = k => { vi = (vi + k + vl.length) % vl.length; pinta(); };
$('vAnt').onclick = () => mou(-1); $('vSeg').onclick = () => mou(1);
$('vTanca').onclick = () => $('visor').classList.remove('on');
$('vEsb').onclick = async () => {
  if (!confirm('Vols esborrar aquesta foto?')) return;
  const f = vl[vi]; await DB.treu('fotos', f.id); fotos = fotos.filter(x => x.id !== f.id); vl.splice(vi, 1);
  if (!vl.length) $('visor').classList.remove('on'); else { vi = Math.min(vi, vl.length - 1); pinta(); }
  refresca();
};
// zoom: pinça amb dos dits, doble toc, roda del ratolí o botons + i −; amb un dit s'arrossega o es passa de foto
const fig = document.querySelector('#visor .fig'), dits = new Map();
let zk = 1, zx = 0, zy = 0, gest = null, tocAnt = null;
function posaZoom(k, x, y) {
  zk = Math.min(6, Math.max(1, k));
  const im = $('vImg'), w = fig.clientWidth || 1, h = fig.clientHeight || 1, r = Math.min(w / (im.naturalWidth || w), h / (im.naturalHeight || h));
  const mx = Math.max(0, (im.naturalWidth * r * zk - w) / 2), my = Math.max(0, (im.naturalHeight * r * zk - h) / 2);
  zx = Math.min(mx, Math.max(-mx, x)); zy = Math.min(my, Math.max(-my, y));
  im.style.transform = `translate(${zx}px,${zy}px) scale(${zk})`;
  fig.classList.toggle('zoom', zk > 1);
}
function zoomA(k, cx, cy) { // manté fix el punt de la foto que hi ha sota (cx, cy)
  const b = fig.getBoundingClientRect(), px = cx - b.left - b.width / 2, py = cy - b.top - b.height / 2;
  k = Math.min(6, Math.max(1, k)); posaZoom(k, px - (px - zx) * k / zk, py - (py - zy) * k / zk);
}
const alCentre = m => { const b = fig.getBoundingClientRect(); zoomA(zk * m, b.left + b.width / 2, b.top + b.height / 2); };
$('vMes').onclick = () => alCentre(1.6); $('vMenys').onclick = () => alCentre(1 / 1.6);
fig.addEventListener('wheel', e => { e.preventDefault(); zoomA(zk * Math.exp(-e.deltaY / 300), e.clientX, e.clientY); }, { passive: false });
const mesura = () => { const [a, b] = [...dits.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
fig.addEventListener('pointerdown', e => {
  try { fig.setPointerCapture(e.pointerId); } catch (_) { }
  dits.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (dits.size === 1) gest = { x: e.clientX, y: e.clientY, pinca: false };
  else if (dits.size === 2) gest = { ...mesura(), pinca: true };
});
fig.addEventListener('pointermove', e => {
  const a = dits.get(e.pointerId); if (!a) return;
  const dx = e.clientX - a.x, dy = e.clientY - a.y; a.x = e.clientX; a.y = e.clientY;
  if (dits.size === 2) { const m = mesura(); posaZoom(zk, zx + m.x - gest.x, zy + m.y - gest.y); zoomA(zk * m.d / gest.d, m.x, m.y); gest = { ...m, pinca: true }; }
  else if (zk > 1) posaZoom(zk, zx + dx, zy + dy);
});
const deixa = e => {
  if (!dits.delete(e.pointerId) || dits.size || !gest || gest.pinca || e.type === 'pointercancel') return;
  const dx = e.clientX - gest.x, dy = e.clientY - gest.y, ara = Date.now();
  if (Math.hypot(dx, dy) < 10) {
    if (tocAnt && ara - tocAnt.t < 320 && Math.hypot(e.clientX - tocAnt.x, e.clientY - tocAnt.y) < 40) { zoomA(zk > 1 ? 1 : 2.5, e.clientX, e.clientY); tocAnt = null; }
    else tocAnt = { t: ara, x: e.clientX, y: e.clientY };
  } else if (zk === 1 && vl.length > 1 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) mou(dx < 0 ? 1 : -1);
};
fig.addEventListener('pointerup', deixa); fig.addEventListener('pointercancel', deixa);
addEventListener('resize', () => posaZoom(zk, zx, zy));

// descàrrega: a l'iPhone obre el menú de compartir («Desa la imatge»); a la resta, baixa el fitxer
$('vBaixa').onclick = async () => {
  const f = vl[vi], nom = (f.nom || 'foto').replace(/\.[^.]+$/, '') + '.jpg';
  const iOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  if (iOS) {
    const file = new File([f.blob], nom, { type: 'image/jpeg' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
  }
  const a = document.createElement('a'); a.href = urlGran(f); a.download = nom; document.body.append(a); a.click(); a.remove();
};
addEventListener('keydown', e => {
  if (!$('visor').classList.contains('on')) return;
  if (e.key === 'ArrowLeft') mou(-1); else if (e.key === 'ArrowRight') mou(1); else if (e.key === 'Escape') $('visor').classList.remove('on');
});

// ---------------- inici ----------------
async function carrega() {
  try { [fotos, punts] = await Promise.all([DB.totes('fotos'), DB.totes('punts')]); }
  catch (e) { fotos = []; punts = []; avis('Aquest navegador no deixa guardar fotos (mode privat?).', 6000); }
  llista();
}
carrega();
}
