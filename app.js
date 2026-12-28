{
// ---------------------------------------------------------------
// Fotos guardades al navegador (IndexedDB). Només s'hi guarden fotos si
// no hi ha cap núvol configurat a viatge.js; si n'hi ha, van a Cloudinary.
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

// ---------------------------------------------------------------
// Núvol (Cloudinary). Cada foto porta una etiqueta per parada i les seves
// dades (lloc, data, posició) al "context". El codi per afegir fotos és el nom
// de l'upload preset: NO s'escriu aquí, perquè aquest fitxer és públic.
// ---------------------------------------------------------------
const NV = (V.nuvol || '').trim(), TAG = 'canada2023';
const Nuvol = {
  tag: f => `${TAG}-${f.parada ? 'p' + f.parada : 'cami'}`,
  url: (f, t) => `https://res.cloudinary.com/${NV}/image/upload/${t}/v${f.v}/${f.id}`,
  foto(r) { // converteix un recurs de Cloudinary en una foto de la web
    const c = r.context?.custom || {}, n = x => x != null && x !== '' && isFinite(x) ? +x : null;
    if (!/^[\w\-/.]+$/.test(r.public_id) || !/^\w+$/.test(r.format || '')) return null;
    const f = { id: r.public_id, v: +r.version, format: r.format, nuvol: true, nom: c.nom || 'foto', data: c.data || '', lat: n(c.lat), lon: n(c.lon), parada: n(c.parada), lloc: c.lloc || null, punt: c.punt || null };
    if (f.parada && !P.some(p => p.n === f.parada)) return null;
    if (f.punt) { f.q = { id: f.punt, nom: c.pnom || 'Pel camí', lat: n(c.plat), lon: n(c.plon), entre: c.pentre || '' }; if (f.q.lat == null || f.q.lon == null) return null; }
    return f.parada || f.punt ? f : null;
  },
  async llista() {
    const tags = [...P.map(p => 'p' + p.n), 'cami', 'tret'];
    const tot = await Promise.all(tags.map(async t => {
      const r = await fetch(`https://res.cloudinary.com/${NV}/image/list/${TAG}-${t}.json`, { cache: 'no-cache' });
      if (r.status === 404) return []; // encara no hi ha cap foto en aquesta parada
      if (!r.ok) throw new Error('llista ' + r.status);
      return (await r.json()).resources || [];
    }));
    trets = new Set(tot.pop().map(r => r.context?.custom?.punt).filter(Boolean)); nuvolLlegit = true;
    const l = new Map(tot.flat().map(this.foto).filter(Boolean).map(f => [f.id, f]));
    for (const f of this.recents()) {
      if (l.has(f.id)) Object.assign(l.get(f.id), { token: f.token, pujada: f.pujada }); // encara es pot esborrar
      else if (Date.now() - f.pujada < 3 * 60e3) l.set(f.id, f); // la llista triga fins a 60 s a refrescar-se
    }
    return [...l.values()];
  },
  recents(nova, treu) {
    let l = []; try { l = JSON.parse(localStorage.getItem('fotos-recents') || '[]'); } catch (_) { }
    l = l.filter(f => Date.now() - f.pujada < 10 * 60e3 && f.id !== treu); if (nova) l.push(nova);
    try { localStorage.setItem('fotos-recents', JSON.stringify(l)); } catch (_) { }
    return l;
  },
  async puja(f, fitxer) {
    const q = f.punt && punts.find(x => x.id === f.punt);
    const c = { nom: f.nom, data: f.data, lat: f.lat, lon: f.lon, parada: f.parada, lloc: f.lloc, punt: f.punt, pnom: q?.nom, plat: q?.lat, plon: q?.lon, pentre: q?.entre };
    const d = new FormData();
    d.append('file', fitxer, f.nom); d.append('upload_preset', codi); d.append('tags', this.tag(f));
    d.append('context', Object.entries(c).filter(([, v]) => v != null && v !== '').map(([k, v]) => k + '=' + String(v).replace(/[|=\\]/g, '\\$&')).join('|'));
    const r = await fetch(`https://api.cloudinary.com/v1_1/${NV}/image/upload`, { method: 'POST', body: d });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error?.message || 'error ' + r.status); e.codi = /preset/i.test(e.message); throw e; }
    const nova = { ...f, id: j.public_id, v: j.version, format: j.format, nuvol: true, token: j.delete_token, pujada: Date.now(), q: q ? { ...q } : undefined };
    delete nova.blob; delete nova.thumb; this.recents(nova); return nova;
  },
  // Des de la web Cloudinary no deixa esborrar fotos antigues. Per treure un punt per a tothom s'hi puja una
  // marca (imatge d'un píxel) que diu quin punt s'amaga. Per recuperar-lo: esborra la marca a la Media Library.
  async treuPunt(q) {
    const c = document.createElement('canvas'); c.width = c.height = 1;
    const d = new FormData();
    d.append('file', await new Promise(ok => c.toBlob(ok, 'image/png')), 'punt-esborrat.png'); d.append('upload_preset', codi); d.append('tags', TAG + '-tret');
    d.append('context', `punt=${q.id}|nom=${('Punt esborrat: ' + q.nom).replace(/[|=\\]/g, '\\$&')}`);
    const r = await fetch(`https://api.cloudinary.com/v1_1/${NV}/image/upload`, { method: 'POST', body: d });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error?.message || 'error ' + r.status); e.codi = /preset/i.test(e.message); throw e; }
    this.trets(q.id);
  },
  trets(nou) { // esborrats fa poc en aquest dispositiu (la llista del núvol triga fins a 60 s)
    let l = []; try { l = JSON.parse(localStorage.getItem('punts-trets') || '[]'); } catch (_) { }
    l = l.filter(x => Date.now() - x.t < 10 * 60e3); if (nou) l.push({ id: nou, t: Date.now() });
    try { localStorage.setItem('punts-trets', JSON.stringify(l)); } catch (_) { }
    return l.map(x => x.id);
  },
  potEsborrar: f => f.token && Date.now() - f.pujada < 9.5 * 60e3, // Cloudinary només ho permet 10 minuts
  async esborra(f) {
    const r = await fetch(`https://api.cloudinary.com/v1_1/${NV}/delete_by_token`, { method: 'POST', body: new URLSearchParams({ token: f.token }) });
    if (!r.ok) throw new Error('esborra ' + r.status); this.recents(null, f.id);
  },
};
let trets = new Set(), nuvolLlegit = false; // punts esborrats per a tothom
let codi = ''; try { codi = localStorage.getItem('codi-fotos') || ''; } catch (_) { }
function desaCodi(c) { codi = c; try { c ? localStorage.setItem('codi-fotos', c) : localStorage.removeItem('codi-fotos'); } catch (_) { } }
{ // el QR de l'àlbum pot portar el codi: .../Canada-2023/#codi-xxxx
  const m = location.hash.match(/^#codi-([\w-]+)$/);
  if (m) { desaCodi(m[1]); history.replaceState(null, '', location.pathname + location.search); }
}
function demanaCodi(text) {
  $('tCodi').textContent = text || 'Només cal posar-lo un cop en aquest dispositiu.'; $('iCodi').value = ''; $('dCodi').returnValue = ''; $('dCodi').showModal();
  return new Promise(ok => $('dCodi').addEventListener('close', () => { const c = $('dCodi').returnValue === 'ok' && $('iCodi').value.trim(); if (c) desaCodi(c); ok(!!c); }, { once: true }));
}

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
const url = f => { if (f.nuvol) return Nuvol.url(f, 'c_fill,g_auto,w_420,h_420,q_auto,f_auto'); if (!urls.has(f.id + 't')) urls.set(f.id + 't', URL.createObjectURL(f.thumb)); return urls.get(f.id + 't'); };
const urlGran = f => { if (f.nuvol) return Nuvol.url(f, 'c_limit,w_2400,h_2400,q_auto:good,f_auto'); if (!urls.has(f.id)) urls.set(f.id, URL.createObjectURL(f.blob)); return urls.get(f.id); };
const deParada = n => fotos.filter(f => f.parada === n).sort((a, b) => (a.data || '').localeCompare(b.data || ''));
const dePunt = id => fotos.filter(f => f.punt === id);
const deLloc = (n, nom) => fotos.filter(f => f.parada === n && f.lloc === nom).sort((a, b) => (a.data || '').localeCompare(b.data || ''));
const icCam = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 8a2 2 0 0 1 2-2h2l2-2h6l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="4"/></svg>';

function llista() {
  let h = '', reg = '';
  const locals = NV ? fotos.filter(f => !f.nuvol).length : 0;
  if (locals) h += `<div class="local">${locals === 1 ? 'Hi ha <b>1 foto</b> guardada' : `Hi ha <b>${locals} fotos</b> guardades`} només en aquest navegador. Els altres no ${locals === 1 ? 'la' : 'les'} veuen.<br><button class="btn pri" id="bPujaLocals">Puja-${locals === 1 ? 'la' : 'les'} al núvol</button></div>`;
  const enRuta = punts.map(q => ({ q, r: aRuta(q.lat, q.lon) })).sort((a, b) => a.r.t - b.r.t || a.r.i - b.r.i);
  for (const p of P) {
    if (p.regio !== reg) { reg = p.regio; h += `<div class="regio">${esc(reg)}</div>`; }
    const fs = deParada(p.n);
    h += `<button class="par" data-n="${p.n}"><span class="num">${p.n}</span><span><span class="nom">${esc(p.nom)}</span>${p.dies ? `<small>${esc(p.dies)} · ${esc(p.durada)}</small>` : ''}</span>
      ${fs.length ? `<span class="thumbs">${fs.slice(0, 2).map(f => `<img src="${url(f)}" alt="">`).join('')}</span>` : ''}</button>`;
    for (const { q, r } of enRuta) if (r.de === p.n) h += `<button class="par petit" data-q="${esc(q.id)}"><span class="punt"></span><span class="nom">${esc(q.nom)}</span><span class="cnt">${icCam}${dePunt(q.id).length}</span></button>`;
  }
  $('cos').innerHTML = h;
  if (locals) $('bPujaLocals').onclick = pujaLocals;
  $('sF').textContent = fotos.length;
  // punts al camí: rodones vermelles petites sobre la ruta
  capaFotos.clearLayers();
  for (const q of punts) {
    L.marker(posPunt(q), { icon: L.divIcon({ className: '', html: '<div class="tocpunt"><span class="punt"></span></div>', iconSize: [28, 28], iconAnchor: [14, 14] }), zIndexOffset: 400, title: q.nom })
      .bindTooltip(esc(q.nom), { className: 'lbl petit', direction: 'top', offset: [0, -7] }).on('click', () => obrePunt(q.id)).addTo(capaFotos);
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
    <h2 class="petit"><span class="punt"></span>${esc(q.nom)}</h2>
    <p class="meta">${esc(q.entre || '')}</p>
    ${galeria(fs)}
    <div class="drop" id="drop">Arrossega fotos aquí o<br><button class="btn pri" id="dAfegeix">${icCam}Afegeix fotos</button></div>
    <div class="nav"><button class="btn" id="dEsbPunt">Esborra aquest punt</button></div><div style="height:24px"></div>`;
  mostraDetall(fs);
  $('dAfegeix').onclick = () => tria({ punt: id });
  $('dEsbPunt').onclick = () => esborraPunt(q, fs);
  zonaDrop({ punt: id });
  marca(null);
  map.flyTo(posPunt(q), Math.max(map.getZoom(), 12), { duration: 1.2 });
}
async function esborraPunt(q, fs) {
  const n = fs.length;
  if (!confirm(`Vols esborrar el punt «${q.nom}»?` + (n ? ` ${n === 1 ? 'La foto que hi ha també desapareixerà' : `Les ${n} fotos que hi ha també desapareixeran`} de la web.` : ''))) return;
  $('dEsbPunt').disabled = true;
  try {
    if (NV && (!nuvolLlegit || fs.some(f => f.nuvol))) {
      if (!codi && !await demanaCodi()) return;
      for (;;) {
        try { await Nuvol.treuPunt(q); break; }
        catch (e) { if (!e.codi) throw e; desaCodi(''); if (!await demanaCodi('Aquest codi no és correcte. Torna-ho a provar.')) return; }
      }
    }
    try { for (const f of fs) if (!f.nuvol) await DB.treu('fotos', f.id); await DB.treu('punts', q.id); } catch (e) { if (!NV) throw e; }
    punts = punts.filter(x => x.id !== q.id); fotos = fotos.filter(f => f.punt !== q.id);
    torna(); llista(); avis('Punt esborrat.');
  } catch (e) { console.error(e); avis('No s\'ha pogut esborrar el punt. Comprova la connexió i torna-ho a provar.', 8000); }
  finally { if ($('dEsbPunt')) $('dEsbPunt').disabled = false; }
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
// punt de la ruta més proper: tram (t), posició dins el tram (i) i coordenades sobre la línia vermella (c)
function aRuta(lat, lon) {
  let best = null; const kx = Math.cos(lat * Math.PI / 180);
  R.forEach((f, t) => {
    for (let j = 1; j < f.c.length; j++) {
      const [a, b] = [f.c[j - 1], f.c[j]], ux = (b[1] - a[1]) * kx, uy = b[0] - a[0], vx = (lon - a[1]) * kx, vy = lat - a[0];
      const k = Math.min(1, Math.max(0, (ux * vx + uy * vy) / (ux * ux + uy * uy || 1))), d = Math.hypot(vx - k * ux, vy - k * uy) * 111.2;
      if (!best || d < best.d) best = { d, t, i: j - 1 + k, de: f.de, c: [a[0] + k * uy, a[1] + k * (b[1] - a[1])] };
    }
  });
  return best;
}
// si és a menys de 5 km de la ruta es dibuixa a sobre de la línia; si és més lluny, al seu lloc real
const posPunt = q => { const r = aRuta(q.lat, q.lon); return r.d < 5 ? r.c : [q.lat, q.lon]; };
function trams(lat, lon) { // entre quines parades queda un punt
  let best = null;
  for (const f of R) for (const c of f.c) { const d = km([lat, lon], c); if (!best || d < best.d) best = { f, d }; }
  const a = P.find(p => p.n === best.f.de), b = P.find(p => p.n === best.f.a);
  return a.n === b.n ? `A la zona de ${a.n}. ${a.nom}` : `Entre ${a.n}. ${a.nom} i ${b.n}. ${b.nom}`;
}

const plural = (n, u, m) => n === 1 ? '1 ' + u : n + ' ' + m;
async function afegeix(files, d) {
  files = files.filter(f => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name));
  if (!files.length) return;
  if (NV && !codi && !await demanaCodi()) return;
  let sensePos = 0; const feina = [];
  avis('Preparant les fotos…', 0);
  for (const file of files) {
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
        if (!q) { q = { id: crypto.randomUUID(), nom: 'Pel camí', lat: f.lat, lon: f.lon, entre: trams(f.lat, f.lon) }; punts.push(q); if (!NV) await DB.posa('punts', q); }
        f.punt = q.id;
      }
    } else { sensePos++; continue; }
    feina.push({ f, file });
  }
  const r = await processa(feina, NV ? async ({ f, file }) => {
    // es puja l'original; només es redueix si passa del màxim del pla gratuït (10 MB)
    const x = file.size > 9.5e6 ? await redueix(file, 4500) : file;
    fotos.push(await Nuvol.puja(f, x));
  } : async ({ f, file }) => {
    f.blob = await redueix(file, 2000); f.thumb = await redueix(file, 420);
    await DB.posa('fotos', f); fotos.push(f);
  });
  punts = punts.filter(q => q.nom !== 'Pel camí' || dePunt(q.id).length); // si no s'ha pujat cap foto, no deixis el punt buit
  refresca();
  let t = r.fet ? plural(r.fet, 'foto afegida', 'fotos afegides') + '.' : '';
  if (sensePos) t += sensePos === 1 ? ' 1 foto no tenia ubicació: obre la parada i afegeix-la des d\'allà.' : ` ${sensePos} fotos no tenien ubicació: obre la parada i afegeix-les des d'allà.`;
  avis(t + r.error, r.error ? 12000 : 7000);
}

// fa la feina de 3 en 3; si el codi no és bo, el torna a demanar
async function processa(feina, fn) {
  let fet = 0, atura = false, causa = ''; const falla = []; let cua = [...feina];
  const treballa = async () => {
    while (cua.length && !atura) {
      const x = cua.shift(); avis(`Afegint fotos… ${fet + 1} de ${feina.length}`, 0);
      try { await fn(x); fet++; }
      catch (e) { console.error(e); if (e.codi) { atura = true; cua.unshift(x); } else { falla.push(x); causa = e.message; } }
    }
  };
  for (;;) {
    await Promise.all([1, 2, 3].map(treballa));
    if (!atura) break;
    desaCodi(''); $('avis').classList.remove('on');
    if (!await demanaCodi('Aquest codi no és correcte. Torna-ho a provar.')) { falla.push(...cua); causa = 'falta el codi'; break; }
    atura = false;
  }
  const error = falla.length ? ` ${falla.length === 1 ? '1 foto no s\'ha pogut afegir' : falla.length + ' fotos no s\'han pogut afegir'}: ${falla.slice(0, 3).map(x => x.f.nom).join(', ')}${falla.length > 3 ? '…' : ''} (${causa}). Torna-ho a provar.` : '';
  return { fet, error };
}

// passa al núvol les fotos que només eren en aquest navegador; cada còpia local s'esborra quan la seva ja és a dalt
async function pujaLocals() {
  if (!codi && !await demanaCodi()) return;
  $('bPujaLocals').disabled = true;
  const r = await processa(fotos.filter(f => !f.nuvol).map(f => ({ f })), async ({ f }) => {
    const nova = await Nuvol.puja(f, f.blob);
    fotos[fotos.indexOf(f)] = nova; await DB.treu('fotos', f.id);
  });
  refresca(); avis((r.fet ? plural(r.fet, 'foto pujada', 'fotos pujades') + ' al núvol.' : '') + r.error, r.error ? 12000 : 7000);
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
  const f = vl[vi]; fig.classList.add('carrega'); $('vImg').src = urlGran(f); posaZoom(1, 0, 0);
  $('vEsb').style.display = f.nuvol && !Nuvol.potEsborrar(f) ? 'none' : '';
  const nomP = P.find(p => p.n === f.parada)?.nom;
  const lloc = f.parada ? (f.lloc && f.lloc !== nomP ? f.lloc + ' · ' : '') + nomP : punts.find(q => q.id === f.punt)?.nom;
  $('vTxt').textContent = `${vi + 1} / ${vl.length} · ${lloc || ''}${f.data ? ' · ' + new Date(f.data).toLocaleDateString('ca', { day: 'numeric', month: 'long', year: 'numeric' }) : ''}`;
}
const mou = k => { vi = (vi + k + vl.length) % vl.length; pinta(); };
$('vAnt').onclick = () => mou(-1); $('vSeg').onclick = () => mou(1);
$('vTanca').onclick = () => $('visor').classList.remove('on');
$('vEsb').onclick = async () => {
  if (!confirm('Vols esborrar aquesta foto?')) return;
  const f = vl[vi];
  try { f.nuvol ? await Nuvol.esborra(f) : await DB.treu('fotos', f.id); } catch (e) { console.error(e); alert('No s\'ha pogut esborrar la foto.'); return; } fotos = fotos.filter(x => x.id !== f.id); vl.splice(vi, 1);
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
$('vImg').onload = () => { fig.classList.remove('carrega'); posaZoom(zk, zx, zy); };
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
let preparada = null; // foto del núvol ja descarregada, a punt per compartir
$('vBaixa').onclick = async () => {
  const f = vl[vi], base = (f.nom || 'foto').replace(/\.[^.]+$/, ''), jpg = !f.nuvol || !/^(jpg|jpeg|png|webp)$/.test(f.format), nom = base + '.' + (jpg ? 'jpg' : f.format);
  // al núvol hi ha l'original; els HEIC es baixen com a JPG perquè s'obrin a tot arreu
  const orig = f.nuvol && Nuvol.url(f, (jpg ? 'f_jpg,q_95/' : '') + 'fl_attachment:' + (base.normalize('NFD').replace(/[^\w-]+/g, '_') || 'foto')) + '.' + (jpg ? 'jpg' : f.format);
  const iOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  if (iOS && navigator.canShare) {
    try {
      let blob = f.blob;
      if (f.nuvol) { if (preparada?.id !== f.id) { const r = await fetch(orig); if (!r.ok) throw new Error(r.status); preparada = { id: f.id, blob: await r.blob() }; } blob = preparada.blob; }
      const file = new File([blob], nom, { type: blob.type || 'image/jpeg' });
      if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return; }
    } catch (e) {
      if (e.name === 'AbortError') return;
      if (e.name === 'NotAllowedError' && preparada?.id === f.id) { $('vTxt').textContent = 'Foto a punt: torna a tocar «Descarrega».'; return; }
    }
  }
  const a = document.createElement('a'); a.href = orig || urlGran(f); a.download = nom; document.body.append(a); a.click(); a.remove();
};
addEventListener('keydown', e => {
  if (!$('visor').classList.contains('on')) return;
  if (e.key === 'ArrowLeft') mou(-1); else if (e.key === 'ArrowRight') mou(1); else if (e.key === 'Escape') $('visor').classList.remove('on');
});

// ---------------- inici ----------------
async function carrega() {
  let loc = [], pl = [], nuv = fotos.filter(f => f.nuvol);
  try { [loc, pl] = await Promise.all([DB.totes('fotos'), DB.totes('punts')]); }
  catch (e) { if (!NV) avis('Aquest navegador no deixa guardar fotos (mode privat?).', 6000); }
  const munta = () => { fotos = [...nuv, ...loc]; const m = new Map(pl.map(q => [q.id, q])); for (const f of nuv) if (f.q && !m.has(f.q.id)) m.set(f.q.id, f.q); punts = [...m.values()];
    const fora = new Set([...trets, ...Nuvol.trets()]); punts = punts.filter(q => !fora.has(q.id)); fotos = fotos.filter(f => !fora.has(f.punt)); };
  munta(); llista();
  if (!NV) return;
  try { nuv = await Nuvol.llista(); munta(); refresca(); }
  catch (e) { console.error(e); avis(/llista 40[13]/.test(e.message) ? 'El núvol no deixa llegir la llista de fotos: cal desmarcar «Resource list» a Cloudinary.' : 'No s\'han pogut carregar les fotos del núvol. Comprova la connexió i recarrega la pàgina.', 12000); }
}
$('cCancel').onclick = () => $('dCodi').close('');
carrega();
}
