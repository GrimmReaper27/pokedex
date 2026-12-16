/* Mega Dex - single-page app (plain JS, no libraries). Data: window.DEX from data/dex-data.js (made by generate.py). */
(function () {
'use strict';
const D = window.DEX;
if (!D) { document.getElementById('app').innerHTML = '<div class="empty">data/dex-data.js is missing. Run generate.py.</div>'; return; }

const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’'`]/g, '').replace(/♀/g, ' f ').replace(/♂/g, ' m ').replace(/[^a-z0-9]+/g, ' ').trim();
const app = $('#app');
const COLS = 40, ICOLS = 32;
const STAT = ['HP', 'Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed'];
const STATSHORT = ['HP', 'Atk', 'Def', 'SpA', 'SpD', 'Spe'];
const KIND_ORDER = { base: 0, import: 0, form: 1, importform: 2, custommega: 3 };

/* ---------------------------------------------------------------- data prep */
const MONS = D.mons, byId = Object.create(null);
const ABS = D.abilities, abById = Object.create(null);
const ITEMS = D.items, itemById = Object.create(null);
MONS.forEach((m, i) => { byId[m.id] = m; m._i = i; });
ABS.forEach(a => { abById[a.id] = a; a._n = norm(a.name); a._d = norm(a.desc + ' ' + (a.maker || '')); });
ITEMS.forEach(it => { itemById[it.id] = it; it._n = norm(it.name); it._d = norm(it.desc + ' ' + (it.move || '')); });
const typeNames = D.types;
const MOVES = (D.moves || []).map(r => ({ id: r[0], name: r[1], type: r[2], cat: r[3], pow: r[4], acc: r[5], pp: r[6], desc: r[7], _n: norm(r[1]), _d: norm(r[7]) }));
const moveById = Object.create(null); MOVES.forEach(x => { moveById[x.id] = x; });
const moveByName = Object.create(null); MOVES.forEach(x => { moveByName[x.name] = x; });
const itemByName = Object.create(null); ITEMS.forEach(it => { itemByName[it.name] = it; });
MONS.forEach(m => {
  m._n = norm(m.name);
  m._t = m.types.map(t => norm(typeNames[t]));
  m._abAll = [...(m.abN || []), m.abH, ...(m.abON || []), m.abOH].filter(Boolean);
  m._base = m.of ? byId[m.of] : m;
});
const parents = Object.create(null);   // evolution: id -> [parent ids]
MONS.forEach(m => (m.evo || []).forEach(([k]) => { (parents[k] = parents[k] || []).push(m.id); }));
const formsOf = Object.create(null);   // base id -> [form mons]
MONS.forEach(m => { if (m.of) (formsOf[m.of] = formsOf[m.of] || []).push(m); });

const store = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } } };
const sstore = { get: k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) { } } };
// the original (normal) abilities are the default; the file's randomised ones are the other choice
let mode = D.hasOrigAbilities && store.get('dex.mode2') !== 'game' ? 'orig' : 'game';
const abil = m => (mode === 'orig' && m.abON) ? { n: m.abON, h: m.abOH || 0 } : { n: m.abN || [], h: m.abH || 0 };
let ownersCache = {};
function owners() {
  if (ownersCache[mode]) return ownersCache[mode];
  const o = Object.create(null);
  MONS.forEach(m => { const a = abil(m); a.n.forEach(id => (o[id] = o[id] || []).push([m, 0])); if (a.h) (o[a.h] = o[a.h] || []).push([m, 1]); });
  return (ownersCache[mode] = o);
}

/* ---------------------------------------------------------------- small helpers */
const band = v => v < 30 ? 0 : v < 60 ? 1 : v < 90 ? 2 : v < 120 ? 3 : v < 150 ? 4 : 5;
const typeB = t => `<span class="type t${t}">${esc(typeNames[t])}</span>`;
const typesB = m => `<span class="types">${m.types.map(typeB).join('')}</span>`;
function spr(m, s) {
  s = s || 1;
  if (m.sp == null) return `<span class="spr none" style="--s:${s}">?</span>`;
  return `<span class="spr" style="--s:${s};--x:${m.sp % COLS};--y:${Math.floor(m.sp / COLS)}"></span>`;
}
function ico(it) {
  if (it.ic != null) return `<span class="ico" style="--x:${it.ic % ICOLS};--y:${Math.floor(it.ic / ICOLS)}"></span>`;
  if (it.cat === 'Mega Stone') return '<span class="ico ph stone"></span>';
  if (it.cat === 'TM / HM') return '<span class="ico ph tm">TM</span>';
  return `<span class="ico ph">${esc(it.name.slice(0, 2))}</span>`;
}
const pad = n => String(n).padStart(4, '0');
const dexNo = m => '#' + String(m.n).padStart(m.n > 999 ? 4 : 3, '0');
const SRC_LABEL = { oras: 'Original', port: 'Gen 7–9', custom: 'Custom' };
function abBadge(a) {
  if (a.src === 'custom') return '<span class="badge custom">custom</span>';
  if (a.src === 'port') return `<span class="badge port">gen ${a.gen || '7–9'}</span>`;
  return '';
}
function abLink(id, extra) {
  const a = abById[id]; if (!a) return `<span class="muted">ability ${id}</span>`;
  return `<a href="#a-${id}">${esc(a.name)}</a>${extra || ''}`;
}
function monLink(m, cls) { return `<a href="#p-${m.id}"${cls ? ` class="${cls}"` : ''}>${esc(m.name)}</a>`; }
function title(t) { document.title = t ? t + ' · Mega Dex' : 'Mega Dex'; }
function kindTag(m) {
  if (m.kind === 'custommega') return '<span class="badge custom">custom mega</span>';
  return '';
}
function genderText(g) {
  if (g === 255) return 'Genderless';
  if (g === 0) return '100% male';
  if (g === 254) return '100% female';
  const f = g / 254 * 100; return `${(100 - f).toFixed(1).replace('.0', '')}% male, ${f.toFixed(1).replace('.0', '')}% female`;
}
function minMax(i, b) {
  if (i === 0) return b === 1 ? [1, 1] : [2 * b + 110, 2 * b + 204];
  return [Math.floor((2 * b + 5) * 0.9), Math.floor((2 * b + 31 + 63 + 5) * 1.1)];
}
function inchesText(m) { const inch = Math.round(m * 39.3701); return `${Math.floor(inch / 12)}′${String(inch % 12).padStart(2, '0')}″`; }
function lbsText(kg) { return (kg * 2.20462).toFixed(1) + ' lbs'; }
const fmt = n => n.toLocaleString('en-US');

/* ---------------------------------------------------------------- type chart (attacker -> defender) */
const CH = {
  Normal: { n: ['Rock', 'Steel'], i: ['Ghost'] },
  Fighting: { s: ['Normal', 'Rock', 'Steel', 'Ice', 'Dark'], n: ['Flying', 'Poison', 'Bug', 'Psychic', 'Fairy'], i: ['Ghost'] },
  Flying: { s: ['Fighting', 'Bug', 'Grass'], n: ['Rock', 'Steel', 'Electric'] },
  Poison: { s: ['Grass', 'Fairy'], n: ['Poison', 'Ground', 'Rock', 'Ghost'], i: ['Steel'] },
  Ground: { s: ['Poison', 'Rock', 'Steel', 'Fire', 'Electric'], n: ['Bug', 'Grass'], i: ['Flying'] },
  Rock: { s: ['Flying', 'Bug', 'Fire', 'Ice'], n: ['Fighting', 'Ground', 'Steel'] },
  Bug: { s: ['Grass', 'Psychic', 'Dark'], n: ['Fighting', 'Flying', 'Poison', 'Ghost', 'Steel', 'Fire', 'Fairy'] },
  Ghost: { s: ['Ghost', 'Psychic'], n: ['Dark'], i: ['Normal'] },
  Steel: { s: ['Rock', 'Ice', 'Fairy'], n: ['Steel', 'Fire', 'Water', 'Electric'] },
  Fire: { s: ['Bug', 'Steel', 'Grass', 'Ice'], n: ['Rock', 'Fire', 'Water', 'Dragon'] },
  Water: { s: ['Ground', 'Rock', 'Fire'], n: ['Water', 'Grass', 'Dragon'] },
  Grass: { s: ['Ground', 'Rock', 'Water'], n: ['Flying', 'Poison', 'Bug', 'Steel', 'Fire', 'Grass', 'Dragon'] },
  Electric: { s: ['Flying', 'Water'], n: ['Grass', 'Electric', 'Dragon'], i: ['Ground'] },
  Psychic: { s: ['Fighting', 'Poison'], n: ['Steel', 'Psychic'], i: ['Dark'] },
  Ice: { s: ['Flying', 'Ground', 'Grass', 'Dragon'], n: ['Steel', 'Fire', 'Water', 'Ice'] },
  Dragon: { s: ['Dragon'], n: ['Steel'], i: ['Fairy'] },
  Dark: { s: ['Ghost', 'Psychic'], n: ['Fighting', 'Dark', 'Fairy'] },
  Fairy: { s: ['Fighting', 'Dragon', 'Dark'], n: ['Poison', 'Steel', 'Fire'] },
};
function mult(att, def) { const c = CH[att] || {}; return (c.s || []).includes(def) ? 2 : (c.n || []).includes(def) ? 0.5 : (c.i || []).includes(def) ? 0 : 1; }
function defenses(m) {
  const out = [];
  typeNames.forEach((att, ti) => {
    let x = 1; m.types.forEach(t => { x *= mult(att, typeNames[t]); });
    out.push([ti, x]);
  });
  return out;
}

/* ---------------------------------------------------------------- state of the lists */
const isMobile = () => window.matchMedia('(max-width: 760px)').matches;
const PS = (() => { try { return JSON.parse(sstore.get('dex.ps') || 'null'); } catch (e) { return null; } })() || { types: [], gens: [], src: 'all', forms: true, sort: 'n', dir: 1, view: isMobile() ? 'grid' : 'table', text: '', ab: '' };
if (!PS.rng) PS.rng = {}; if (PS.egg == null) PS.egg = '';
const RNG_KEYS = [['hp', 'HP', 0], ['atk', 'Atk', 1], ['def', 'Def', 2], ['spa', 'SpA', 3], ['spd', 'SpD', 4], ['spe', 'Spe', 5], ['total', 'Total', -1]];
const AS = { src: 'all', sort: 'id', dir: 1, text: '' };
const IS = { cat: 'all', sort: 'id', dir: 1, text: '', added: false };
const savePS = () => sstore.set('dex.ps', JSON.stringify(PS));
let observer = null;
function stopObserver() { if (observer) { observer.disconnect(); observer = null; } }

/* ---------------------------------------------------------------- router */
const TABS = { pokemon: 'Pokémon', abilities: 'Abilities', items: 'Items' };
let lastKey = '';
const qHash = q => norm(q).replace(/ /g, '-');
function route() {
  stopObserver();
  locHook = null;
  const h = location.hash.replace(/^#/, '');
  let a = h, arg = '';
  const m = /^([paismxlw])-(.+)$/.exec(h);
  if (m) { a = { p: 'pokemon', a: 'ability', i: 'item', s: 'search', m: 'move', l: 'location', w: 'shop' }[m[1]]; arg = m[2]; }
  const tab = a === 'shop' || a === 'shops' ? 'shops' : a === 'calc' ? 'calc' : a === 'caught' ? 'caught' : a === 'location' || a === 'locations' ? 'locations' : a === 'ability' || a === 'abilities' ? 'abilities' : a === 'item' || a === 'items' ? 'items' : a === 'move' || a === 'moves' ? 'moves' : a === 'qol' ? 'qol' : a === 'bosses' ? 'bosses' : a === 'rules' ? 'rules' : a === 'shops' ? 'items' : a === 'search' ? '' : 'pokemon';
  $$('nav.tabs a').forEach(x => x.classList.toggle('on', x.dataset.tab === tab));
  $('#modeWrap').style.display = D.hasOrigAbilities ? '' : 'none';
  const key = a + '/' + arg;
  if (a === 'pokemon' && arg) pagePokemon(arg);
  else if (a === 'ability' && arg) pageAbility(+arg);
  else if (a === 'item' && arg) pageItem(+arg);
  else if (a === 'move' && arg) pageMove(+arg);
  else if (a === 'moves') pageMoves();
  else if (a === 'calc') pageCalc();
  else if (a === 'caught') pageCaught();
  else if (a === 'qol') pageQol();
  else if (a === 'location' || a === 'locations') pageLocations(arg);
  else if (a === 'bosses') pageBosses();
  else if (a === 'rules') pageRules();
  else if (a === 'shops') pageShops();
  else if (a === 'shop' && arg) pageShops(+arg);
  else if (a === 'abilities') pageAbilities();
  else if (a === 'items') pageItems();
  else if (a === 'search') pageSearch(arg.replace(/-/g, ' '));
  else pageList();
  if (key !== lastKey) window.scrollTo(0, 0);
  lastKey = key;
}
window.addEventListener('hashchange', route);

/* ---------------------------------------------------------------- Pokemon list */
function monRow(m) {
  const a = abil(m);
  const abHTML = a.n.map(id => abLink(id)).join(', ') + (a.h ? `<br><span class="h">${abLink(a.h)}</span>` : '');
  return `<tr data-id="${esc(m.id)}"><td class="num">${dexNo(m)}</td>
    <td class="who"><div class="who-in">${spr(m, .85)}<div><a class="nm" href="#p-${m.id}">${esc(m.name)}</a>${isCaught(m.id) ? ' <span class="gotmark" title="Caught">✓</span>' : ''}${kindTag(m) ? ' ' + kindTag(m) : ''}</div></div></td>
    <td>${typesB(m)}</td><td class="ab hide-m">${abHTML}</td>
    <td class="tot c${band(m.total / 6)}">${m.total}</td>
    ${m.stats.map(v => `<td class="st hide-m"><b class="c${band(v)}">${v}</b><i class="b${band(v)}" style="width:${Math.min(100, v / 255 * 100).toFixed(0)}%"></i></td>`).join('')}</tr>`;
}
function monTile(m) {
  return `<a class="tile" href="#p-${m.id}">${spr(m, 1.15)}<div class="num">${dexNo(m)}</div><div class="nm">${esc(m.name)}${isCaught(m.id) ? ' <span class="gotmark">✓</span>' : ''}</div>${typesB(m)}<div class="tt">Total ${m.total}</div></a>`;
}
function filterMons() {
  const tx = norm(PS.text), abx = norm(PS.ab);
  const types = PS.types, gens = PS.gens;
  return MONS.filter(m => {
    if (!PS.forms && m.of && m.kind !== 'custommega') return false;
    if (PS.src === 'oras' && !(m.kind === 'base' || m.kind === 'form')) return false;
    if (PS.src === 'import' && !(m.kind === 'import' || m.kind === 'importform')) return false;
    if (PS.src === 'custom' && m.kind !== 'custommega') return false;
    if (PS.src === 'mega' && !m.mega) return false;
    if (gens.length && !gens.includes(m.gen)) return false;
    if (PS.caught === 'yes' && !isCaught(m.id)) return false;
    if (PS.caught === 'no' && isCaught(m.id)) return false;
    if (PS.egg !== '' && !(m.egg || []).includes(+PS.egg)) return false;
    for (const [k, , si] of RNG_KEYS) { const r = PS.rng[k]; if (!r) continue; const v = si < 0 ? m.total : m.stats[si]; if (r[0] !== '' && r[0] != null && v < +r[0]) return false; if (r[1] !== '' && r[1] != null && v > +r[1]) return false; }
    for (const t of types) if (!m.types.includes(t)) return false;
    if (tx) { if (!(m._n.includes(tx) || String(m.n) === tx || ('#' + m.n) === tx)) return false; }
    if (abx) { const a = abil(m); const ids = [...a.n, a.h].filter(Boolean); if (!ids.some(id => abById[id] && abById[id]._n.includes(abx))) return false; }
    return true;
  });
}
const SORTS = {
  n: m => m.n * 10 + (KIND_ORDER[m.kind] || 0), name: m => m._n, total: m => m.total,
  hp: m => m.stats[0], atk: m => m.stats[1], def: m => m.stats[2], spa: m => m.stats[3], spd: m => m.stats[4], spe: m => m.stats[5],
};
function sortMons(arr) {
  const f = SORTS[PS.sort] || SORTS.n, d = PS.dir;
  return arr.map((m, i) => [m, i]).sort((x, y) => { const a = f(x[0]), b = f(y[0]); return (a < b ? -1 : a > b ? 1 : x[1] - y[1]) * d; }).map(x => x[0]);
}
function pageList() {
  title('Pokémon');
  const gens = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  app.innerHTML = `
  <div class="page-head"><h1>Pokédex</h1><span class="count" id="count"></span></div>
  <div class="hero-intro">Every Pokémon in the game: ${fmt(MONS.filter(m => m.kind === 'base').length)} original species, ${fmt(MONS.filter(m => m.kind === 'import').length)} Gen 7–9 species added by the mod, their forms, and ${fmt(MONS.filter(m => m.kind === 'custommega').length)} custom Megas. Click a Pokémon for its page.</div>
  ${ckPanel()}
  <details id="fBox"><summary>Filters</summary>
  <div class="filters"><span class="label">Types</span><div class="chips" id="fTypes">${typeNames.map((t, i) => `<span class="chip type t${i}" data-t="${i}">${esc(t)}</span>`).join('')}</div></div>
  <div class="filters"><span class="label">Generation</span><div class="chips" id="fGens">${gens.map(g => `<span class="chip" data-g="${g}">${g}</span>`).join('')}</div>
    <span class="label" style="margin-left:10px">Show</span><div class="seg" id="fSrc">
      <button data-s="all">All</button><button data-s="oras">Original</button><button data-s="import">Gen 7–9 added</button><button data-s="mega">All Megas</button><button data-s="custom">Custom Megas</button></div>
    <label class="muted nowrap"><input type="checkbox" id="fForms"> alternate forms</label></div>
  <div class="filters"><span class="label">Base stats</span><div class="rng" id="fRng">${RNG_KEYS.map(([k, l]) => `<label>${l}<input class="field" type="number" min="0" max="999" inputmode="numeric" data-k="${k}" data-i="0" placeholder="min"><input class="field" type="number" min="0" max="999" inputmode="numeric" data-k="${k}" data-i="1" placeholder="max"></label>`).join('')}</div></div>
  <div class="filters"><span class="label">Egg group</span><select class="field" id="fEgg"><option value="">- Any -</option>${D.eggGroups.map((g, i) => g ? `<option value="${i}">${esc(g)}</option>` : '').join('')}</select>
    <span class="label" style="margin-left:10px">Caught</span><select class="field" id="fCaught"><option value="">- Any -</option><option value="no">Not caught yet</option><option value="yes">Caught</option></select>
    <span class="label" style="margin-left:10px">Sort by</span><select class="field" id="fSort">${[['n', 'Pokédex number'], ['name', 'Name'], ['total', 'Total'], ['hp', 'HP'], ['atk', 'Attack'], ['def', 'Defense'], ['spa', 'Sp. Atk'], ['spd', 'Sp. Def'], ['spe', 'Speed']].map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>
    <button class="chip" id="fDir"></button></div>
  <div class="filters"><input class="field" id="fText" placeholder="Filter by name or number" size="22"><input class="field" id="fAb" placeholder="Filter by ability" size="20">
    <div class="seg" id="fView" style="margin-left:auto"><button data-v="table">Table</button><button data-v="grid">Cards</button></div><button class="chip" id="fReset">Reset</button></div></details>
  <div id="listBox"></div>`;
  if (!isMobile()) $('#fBox').open = true;
  const sync = () => {
    $$('#fTypes .chip').forEach(c => c.classList.toggle('on', PS.types.includes(+c.dataset.t)));
    $$('#fGens .chip').forEach(c => c.classList.toggle('on', PS.gens.includes(+c.dataset.g)));
    $$('#fSrc button').forEach(b => b.classList.toggle('on', b.dataset.s === PS.src));
    $$('#fView button').forEach(b => b.classList.toggle('on', b.dataset.v === PS.view));
    $('#fForms').checked = PS.forms; $('#fText').value = PS.text; $('#fAb').value = PS.ab;
    $('#fEgg').value = PS.egg; $('#fCaught').value = PS.caught || ''; $('#fSort').value = PS.sort; $('#fDir').textContent = PS.dir > 0 ? 'Ascending ▴' : 'Descending ▾';
    $$('#fRng input').forEach(el => { const r = PS.rng[el.dataset.k]; el.value = r && r[+el.dataset.i] != null ? r[+el.dataset.i] : ''; });
  };
  $('#fTypes').onclick = e => { const c = e.target.closest('.chip'); if (!c) return; const t = +c.dataset.t; const i = PS.types.indexOf(t); if (i >= 0) PS.types.splice(i, 1); else { if (PS.types.length >= 2) PS.types.shift(); PS.types.push(t); } update(); };
  $('#fGens').onclick = e => { const c = e.target.closest('.chip'); if (!c) return; const g = +c.dataset.g; const i = PS.gens.indexOf(g); if (i >= 0) PS.gens.splice(i, 1); else PS.gens.push(g); update(); };
  $('#fSrc').onclick = e => { const b = e.target.closest('button'); if (!b) return; PS.src = b.dataset.s; update(); };
  $('#fView').onclick = e => { const b = e.target.closest('button'); if (!b) return; PS.view = b.dataset.v; update(); };
  $('#fForms').onchange = e => { PS.forms = e.target.checked; update(); };
  $('#fText').oninput = e => { PS.text = e.target.value; update(true); };
  $('#fAb').oninput = e => { PS.ab = e.target.value; update(true); };
  $('#fEgg').onchange = e => { PS.egg = e.target.value; update(); };
  $('#fCaught').onchange = e => { PS.caught = e.target.value; update(); };
  $('#fSort').onchange = e => { PS.sort = e.target.value; PS.dir = (e.target.value === 'n' || e.target.value === 'name') ? 1 : -1; update(); };
  $('#fDir').onclick = () => { PS.dir = -PS.dir; update(); };
  $('#fRng').oninput = e => { const el = e.target; if (!el.dataset.k) return; const r = PS.rng[el.dataset.k] || (PS.rng[el.dataset.k] = ['', '']); r[+el.dataset.i] = el.value; update(true); };
  $('#fReset').onclick = () => { Object.assign(PS, { types: [], gens: [], src: 'all', forms: true, text: '', ab: '', sort: 'n', dir: 1, rng: {}, egg: '', caught: '' }); update(); };
  let shown = [], upto = 0;
  const CHUNK = 120;
  function draw() {
    stopObserver();
    const box = $('#listBox');
    if (!shown.length) { box.innerHTML = '<div class="empty">No Pokémon match these filters.</div>'; return; }
    if (PS.view === 'grid') {
      box.innerHTML = '<div class="grid" id="rows"></div><div class="sentinel" id="sent"></div>';
    } else {
      const th = (k, label, cls) => `<th data-k="${k}" class="${cls || ''}${PS.sort === k ? ' sorted' + (PS.dir > 0 ? ' asc' : '') : ''}">${label}</th>`;
      box.innerHTML = `<table class="dex-table"><thead><tr>${th('n', '#', 'l')}${th('name', 'Pokémon', 'l')}<th class="l">Type</th><th class="l hide-m">Abilities</th>${th('total', 'Total')}
        ${th('hp', 'HP', 'hide-m')}${th('atk', 'Atk', 'hide-m')}${th('def', 'Def', 'hide-m')}${th('spa', 'SpA', 'hide-m')}${th('spd', 'SpD', 'hide-m')}${th('spe', 'Spe', 'hide-m')}</tr></thead><tbody id="rows"></tbody></table><div class="sentinel" id="sent"></div>`;
      $('thead', box).onclick = e => { const t = e.target.closest('th'); if (!t || !t.dataset.k) return; if (PS.sort === t.dataset.k) PS.dir = -PS.dir; else { PS.sort = t.dataset.k; PS.dir = (t.dataset.k === 'name' || t.dataset.k === 'n') ? 1 : -1; } update(); };
      $('#rows').onclick = e => { if (e.target.closest('a')) return; const tr = e.target.closest('tr'); if (tr) location.hash = '#p-' + tr.dataset.id; };
    }
    upto = 0; more();
    observer = new IntersectionObserver(es => { if (es[0].isIntersecting && upto < shown.length) more(); }, { rootMargin: '900px' });
    observer.observe($('#sent'));
  }
  function more() {
    const rows = $('#rows'); if (!rows) return;
    const part = shown.slice(upto, upto + CHUNK); upto += part.length;
    rows.insertAdjacentHTML('beforeend', part.map(PS.view === 'grid' ? monTile : monRow).join(''));
  }
  function update(keepFocus) {
    savePS(); sync();
    shown = sortMons(filterMons());
    $('#count').textContent = `${fmt(shown.length)} of ${fmt(MONS.length)}`;
    if (PS.view === 'grid' && PS.sort !== 'n') PS.sort = PS.sort;   // sorting from the table header carries over to the cards
    draw();
  }
  bindCk();
  update();
}

/* ---------------------------------------------------------------- Pokemon page */
function statsHTML(m) {
  const rows = m.stats.map((v, i) => {
    const [lo, hi] = minMax(i, v);
    return `<tr><th>${STAT[i]}</th><td class="v">${v}</td><td class="bar"><div class="bar-track"><span class="bar-fill b${band(v)}" style="width:${Math.min(100, v / 255 * 100).toFixed(2)}%"></span></div></td><td class="mm">${lo}</td><td class="mm">${hi}</td></tr>`;
  }).join('');
  return `<table class="stats"><tr class="head"><th></th><td></td><td></td><td class="mm">Min</td><td class="mm">Max</td></tr>${rows}
    <tr class="total"><th>Total</th><td class="v">${m.total}</td><td class="bar"><span class="muted" style="font-size:12px">average ${(m.total / 6).toFixed(0)}</span></td><td class="mm"></td><td class="mm"></td></tr></table>
    <div class="stat-note">Min / Max are the stat at level 100: Min = 0 EVs, 0 IVs, hindering nature; Max = 252 EVs, 31 IVs, beneficial nature.</div>
    <div class="legend"><span><i class="b0"></i>&lt;30</span><span><i class="b1"></i>30–59</span><span><i class="b2"></i>60–89</span><span><i class="b3"></i>90–119</span><span><i class="b4"></i>120–149</span><span><i class="b5"></i>150+</span></div>`;
}
function evoTree(m) {
  let root = m, guard = 0; const seen = new Set([m.id]);
  while (guard++ < 10) { const ps = (parents[root.id] || []).map(i => byId[i]).filter(p => p && !seen.has(p.id)); if (!ps.length) break; root = ps[0]; seen.add(root.id); }
  const used = new Set();
  const build = (x, text) => { used.add(x.id); return { m: x, text, kids: (x.evo || []).filter(([k]) => byId[k] && !used.has(k)).map(([k, t]) => build(byId[k], t)) }; };
  return build(root, '');
}
function evoNodeHTML(x, me) { return `<a class="evo-node${x.id === me ? ' me' : ''}" href="#p-${x.id}">${spr(x, 1)}<span class="nm">${esc(x.name)}</span><span class="n2">${dexNo(x)}</span>${typesB(x)}</a>`; }
function evoHTML(node, me) {
  const kids = node.kids.map(k => `<div class="evo-line"><div class="evo-arrow"><b>→</b>${esc(k.text)}</div>${evoHTML(k, me)}</div>`).join('');
  return `<div class="evo-line">${evoNodeHTML(node.m, me)}${node.kids.length ? `<div class="evo-branch">${kids}</div>` : ''}</div>`;
}
function abilitiesCell(m) {
  const a = abil(m);
  const row = (id, label, cls) => { const x = abById[id]; return `<div class="row ${cls || ''}"><small>${label}</small> ${abLink(id, x ? ' ' + abBadge(x) : '')}</div>`; };
  let html = a.n.map((id, i) => row(id, a.n.length > 1 ? `${i + 1}.` : '', '')).join('');
  if (a.h) html += row(a.h, 'Hidden:', 'hid');
  if (!a.n.length && !a.h) html = '<span class="muted">none</span>';
  // the other source, when it differs
  if (D.hasOrigAbilities && m.abON) {
    const g = { n: m.abN || [], h: m.abH || 0 }, o = { n: m.abON || [], h: m.abOH || 0 };
    if (JSON.stringify(g) !== JSON.stringify(o)) {
      const other = mode === 'orig' ? g : o;
      const txt = [...other.n.map(i => abById[i] && abById[i].name), other.h ? (abById[other.h] ? abById[other.h].name + ' (hidden)' : '') : ''].filter(Boolean).join(' / ');
      html += `<div class="ability-hl">${mode === 'orig' ? 'In your game file' : 'In the original ORAS'}: ${esc(txt)}</div>`;
    }
  }
  return `<div class="ablist">${html}</div>`;
}
function pagePokemon(id) {
  const m = byId[id];
  if (!m) { app.innerHTML = '<div class="empty">Pokémon not found. <a href="#pokemon">Back to the list</a></div>'; return; }
  title(m.name);
  const base = m._base;
  const sibs = [base, ...(formsOf[base.id] || [])].sort((a, b) => (KIND_ORDER[a.kind] - KIND_ORDER[b.kind]) || a._i - b._i);
  const idx = MONS.indexOf(m);
  const prev = MONS[idx - 1], next = MONS[idx + 1];
  const tree = evoTree(m);
  const hasEvo = tree.kids.length > 0;
  const def = defenses(m);
  const eg = (m.egg || []).map(e => D.eggGroups[e]).filter(Boolean).join(', ') || '–';
  const evTxt = m.ev.map((v, i) => v ? `${v} ${STAT[i]}` : '').filter(Boolean).join(', ') || '–';
  const stone = m.kind === 'custommega' ? itemById[m.stoneItem] : null;
  const official = m.kind === 'form' && m.mega ? ITEMS.find(i => i.mega === m.id) : null;
  const art = (shiny) => {
    const p = shiny ? m.picShiny : m.pic;
    if (p != null) { const A = D.megaAtlas; return `<div class="mpic" role="img" aria-label="${esc(m.name)}" style="--x:${p % A.cols};--y:${Math.floor(p / A.cols)};--cols:${A.cols};--rows:${A.rows}"></div>`; }
    return `<div style="--s:3">${spr(m, 3)}</div>`;
  };
  const dexTexts = m.dexOR === m.dexAS ? `<div class="dexentry"><b>Omega Ruby / Alpha Sapphire</b><span>${esc(m.dexOR)}</span></div>` : `<div class="dexentry"><b>Omega Ruby</b><span>${esc(m.dexOR)}</span><b>Alpha Sapphire</b><span>${esc(m.dexAS)}</span></div>`;
  app.innerHTML = `
  <div class="mon-head"><h1>${esc(m.name)}<span class="num">${dexNo(m)}</span> ${kindTag(m)}</h1>
    <div class="pn">${m.mega || m.kind === 'custommega' ? '' : `<button class="chip ckbtn" data-caught="${m.id}"></button>`}${prev ? `<a href="#p-${prev.id}">← ${esc(prev.name)}</a>` : ''}<a href="#pokemon">All Pokémon</a>${next ? `<a href="#p-${next.id}">${esc(next.name)} →</a>` : ''}</div></div>
  ${sibs.length > 1 ? `<div class="formtabs">${sibs.map(s => `<a href="#p-${s.id}" class="${s.id === m.id ? 'on' : ''}">${esc(s.name)}</a>`).join('')}</div>` : ''}
  <div class="mon-grid">
    <div class="col">
      <div class="card hero"><div class="art" id="art">${art(false)}</div>${typesB(m)}<div class="cat">${esc(m.cat || '')}</div>
        ${m.picShiny ? '<div class="seg tog" id="shinyTog"><button class="on" data-s="0">Normal</button><button data-s="1">Shiny</button></div>' : ''}</div>
      ${m.kind === 'custommega' ? `<div class="card"><h3>Mega Stone</h3><div class="stonebox">${stone ? ico(stone) : ''}<div><a href="#i-${m.stoneItem}"><b>${esc(m.stone)}</b></a>
        <div class="muted" style="margin-top:4px">${esc(m.stoneDesc)}</div>${(m.where || []).length ? `<div class="muted" style="margin-top:8px"><b>Where to get it</b><br>${m.where.map(esc).join('<br>')}</div>` : ''}</div></div></div>` : ''}
      ${official ? `<div class="card"><h3>Mega Stone</h3><div class="stonebox">${ico(official)}<div><a href="#i-${official.id}"><b>${esc(official.name)}</b></a></div></div></div>` : ''}
    </div>
    <div class="col">
      <div class="card"><h2>Pokédex data</h2><table class="kv">
        <tr><th>National №</th><td><b>${m.n}</b></td></tr>
        <tr><th>Type</th><td>${typesB(m)}</td></tr>
        <tr><th>Species</th><td>${esc(m.cat || '–')}</td></tr>
        <tr><th>Height</th><td>${m.ht} m (${inchesText(m.ht)})</td></tr>
        <tr><th>Weight</th><td>${m.wt} kg (${lbsText(m.wt)})</td></tr>
        <tr><th>Abilities</th><td>${abilitiesCell(m)}</td></tr>
      </table></div>
      <div class="card"><h2>Training &amp; breeding</h2><table class="kv">
        <tr><th>EV yield</th><td>${esc(evTxt)}</td></tr>
        <tr><th>Catch rate</th><td>${m.catch}</td></tr>
        <tr><th>Base friendship</th><td>${m.friend}</td></tr>
        <tr><th>Base Exp.</th><td>${m.exp}</td></tr>
        <tr><th>Growth rate</th><td>${esc(D.growth[m.growth] || '–')}</td></tr>
        <tr><th>Egg groups</th><td>${esc(eg)}</td></tr>
        <tr><th>Gender</th><td>${genderText(m.gender)}</td></tr>
        <tr><th>Egg cycles</th><td>${m.hatch} (${fmt(m.hatch * 257)} steps)</td></tr>
      </table></div>
    </div>
    <div class="col c3">
      <div class="card"><h2>Base stats</h2>${statsHTML(m)}</div>
      <div class="card"><h2>Type defenses</h2><div class="defense">${def.map(([ti, x]) => `<div class="d"><span class="type t${ti}">${esc(typeNames[ti].slice(0, 3))}</span><span class="x ${x === 4 ? 'm4' : x === 2 ? 'm2' : x === 0 ? 'm0' : x === .5 ? 'h' : x === .25 ? 'q' : ''}">${x === 1 ? '' : x === 0 ? '0' : x === .5 ? '½' : x === .25 ? '¼' : x}</span></div>`).join('')}</div>
        <div class="stat-note">Damage taken from each attacking type, from the Pokémon's types only (abilities not counted).</div></div>
    </div>
  </div>
  ${hasEvo ? `<div class="card" style="margin-top:16px"><h2>Evolution</h2><div class="evo-tree">${evoHTML(tree, m.id)}</div></div>` : ''}
  ${wildHTML(m)}
  ${heldCard(m)}
  ${(m.cosmetic || []).length ? `<div class="card" style="margin-top:16px"><h2>Cosmetic forms</h2><div class="muted">Same stats and abilities, only the look differs: ${m.cosmetic.map(esc).join(', ')}.</div></div>` : ''}
  ${learnCardHTML(m)}
  <div class="card" style="margin-top:16px"><h2>Pokédex entries</h2>${dexTexts}</div>`;
  initLearn(m); refreshCaught();
  const tog = $('#shinyTog');
  if (tog) tog.onclick = e => { const b = e.target.closest('button'); if (!b) return; $$('button', tog).forEach(x => x.classList.toggle('on', x === b)); $('#art').innerHTML = art(b.dataset.s === '1'); };
}

/* ---------------------------------------------------------------- Abilities */
function pageAbilities() {
  title('Abilities');
  const own = owners();
  app.innerHTML = `
  <div class="page-head"><h1>Abilities</h1><span class="count" id="count"></span></div>
  <div class="hero-intro">All ${ABS.length} abilities in the game: the ${ABS.filter(a => a.src === 'oras').length} originals, ${ABS.filter(a => a.src === 'port').length} Gen 7–9 abilities ported into the game, and ${ABS.filter(a => a.src === 'custom').length} custom abilities made for this mod. Click one to see its description and every Pokémon that has it.</div>
  <div class="filters"><div class="seg" id="aSrc"><button data-s="all">All</button><button data-s="oras">Original</button><button data-s="port">Gen 7–9</button><button data-s="custom">Custom</button></div>
    <input class="field" id="aText" placeholder="Search name or description" size="30"><label class="muted nowrap"><input type="checkbox" id="aUsed"> only abilities some Pokémon have</label></div>
  <table class="list"><thead><tr><th data-k="name">Ability</th><th data-k="src" class="hide-m">Source</th><th data-k="desc">Description</th><th data-k="count" style="text-align:right">Pokémon</th></tr></thead><tbody id="abRows"></tbody></table>`;
  const used = { v: false };
  const draw = () => {
    const tx = norm(AS.text);
    let arr = ABS.filter(a => (AS.src === 'all' || a.src === AS.src) && (!tx || a._n.includes(tx) || a._d.includes(tx)) && (!used.v || (own[a.id] || []).length));
    const key = { name: a => a._n, src: a => a.src, desc: a => a._d, count: a => (own[a.id] || []).length, id: a => a.id }[AS.sort] || (a => a.id);
    arr = arr.map((a, i) => [a, i]).sort((x, y) => { const p = key(x[0]), q = key(y[0]); return (p < q ? -1 : p > q ? 1 : x[1] - y[1]) * AS.dir; }).map(x => x[0]);
    $('#count').textContent = `${arr.length} of ${ABS.length}`;
    $('#abRows').innerHTML = arr.map(a => `<tr data-id="${a.id}"><td class="n"><a href="#a-${a.id}">${esc(a.name)}</a></td><td class="hide-m">${abBadge(a) || '<span class="badge oras">original</span>'}</td><td class="d">${esc(a.desc)}</td><td class="r">${(own[a.id] || []).length}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">No abilities match.</td></tr>';
    $$('#aSrc button').forEach(b => b.classList.toggle('on', b.dataset.s === AS.src));
    $$('thead th', app).forEach(t => { t.classList.toggle('sorted', t.dataset.k === AS.sort); t.classList.toggle('asc', AS.dir > 0); });
  };
  $('#aSrc').onclick = e => { const b = e.target.closest('button'); if (!b) return; AS.src = b.dataset.s; draw(); };
  $('#aText').value = AS.text; $('#aText').oninput = e => { AS.text = e.target.value; draw(); };
  $('#aUsed').onchange = e => { used.v = e.target.checked; draw(); };
  $('thead', app).onclick = e => { const t = e.target.closest('th'); if (!t) return; if (AS.sort === t.dataset.k) AS.dir = -AS.dir; else { AS.sort = t.dataset.k; AS.dir = t.dataset.k === 'count' ? -1 : 1; } draw(); };
  $('#abRows').onclick = e => { if (e.target.closest('a')) return; const tr = e.target.closest('tr'); if (tr && tr.dataset.id) location.hash = '#a-' + tr.dataset.id; };
  draw();
}
function pageAbility(id) {
  const a = abById[id];
  if (!a) { app.innerHTML = '<div class="empty">Ability not found. <a href="#abilities">All abilities</a></div>'; return; }
  title(a.name);
  const list = (owners()[id] || []).slice().sort((x, y) => (x[1] - y[1]) || (x[0].n - y[0].n) || (x[0]._i - y[0]._i));
  const normalN = list.filter(x => x[1] === 0).length;
  const orig = D.hasOrigAbilities ? ` <span class="muted" style="font-size:13px">(showing abilities ${mode === 'orig' ? 'of the original ORAS' : 'as in your game file'})</span>` : '';
  app.innerHTML = `
  <div class="mon-head"><h1>${esc(a.name)} ${abBadge(a) || '<span class="badge oras">original</span>'}</h1><div class="pn"><a href="#abilities">All abilities</a></div></div>
  <div class="card"><div class="big-desc">${esc(a.desc)}</div>
    ${a.maker ? `<div class="muted"><b>Maker text:</b> ${esc(a.maker)}</div>` : ''}
    ${a.note ? `<div class="note"><b>Differs from the real games:</b> ${esc(a.note)}</div>` : ''}
    <div class="muted" style="margin-top:10px">Ability number ${a.id}${a.src === 'port' ? ` · from Generation ${a.gen}` : ''}${a.src === 'custom' ? ' · made for this mod' : ''}</div></div>
  <div class="card" style="margin-top:16px"><h2>Pokémon with this ability <span class="muted" style="font-weight:400">(${list.length}${normalN !== list.length ? `: ${normalN} normal, ${list.length - normalN} hidden` : ''})</span>${orig}</h2>
    ${list.length ? `<div class="ab-owners">${list.map(([m, h]) => `<a class="owner" href="#p-${m.id}">${spr(m, .8)}<span><span class="nm">${esc(m.name)}</span><small>${h ? 'Hidden ability' : 'Ability'} · ${dexNo(m)}</small></span></a>`).join('')}</div>` : '<div class="muted">No Pokémon has this ability yet.</div>'}</div>`;
}

/* ---------------------------------------------------------------- Items */
function tmMoveHTML(it) { const x = moveByName[it.move]; return x ? `<a href="#m-${x.id}"><b>${esc(x.name)}</b></a>` : `<b>${esc(it.move)}</b>`; }
function tmStats(it) { const x = moveByName[it.move]; return x ? ` <span class="tmstats">${typeSm(x.type)} ${catIcon(x.cat)} <span class="muted">Power ${powTxt(x)} · Acc ${accTxt(x)}</span></span>` : ''; }
function pageItems() {
  title('Items');
  const cats = ['all', ...Array.from(new Set(ITEMS.map(i => i.cat))).sort()];
  app.innerHTML = `
  <div class="page-head"><h1>Items</h1><span class="count" id="count"></span><a href="#shops" style="margin-left:auto">Where to buy things: Shops →</a></div>
  <div class="hero-intro">Every named item in the game: ${fmt(ITEMS.length)} in total, ${fmt(ITEMS.filter(i => i.added).length)} of them added by the mod (Mega Stones, TM101–TM270, Gen 7/8/9 items).</div>
  <div class="filters"><div class="chips" id="iCat">${cats.map(c => `<span class="chip" data-c="${esc(c)}">${c === 'all' ? 'All' : esc(c)}</span>`).join('')}</div></div>
  <div class="filters"><input class="field" id="iText" placeholder="Search name or description" size="30"><label class="muted nowrap"><input type="checkbox" id="iAdded"> only items added by the mod</label></div>
  <table class="list"><thead><tr><th data-k="name">Item</th><th data-k="cat" class="hide-m">Category</th><th data-k="desc">Description</th><th data-k="price" style="text-align:right">Price</th></tr></thead><tbody id="itRows"></tbody></table><div class="sentinel" id="sent"></div>`;
  let shown = [], upto = 0;
  const more = () => { const part = shown.slice(upto, upto + 150); upto += part.length; $('#itRows').insertAdjacentHTML('beforeend', part.map(it => `<tr data-id="${it.id}"><td class="n"><div class="item-name">${ico(it)}<a href="#i-${it.id}">${esc(it.name)}</a>${it.move ? ` <span class="tmmove">${tmMoveHTML(it)}</span>` : ''}</div></td><td class="hide-m"><span class="badge ${it.custom ? 'custom' : 'oras'}">${esc(it.cat)}</span></td><td class="d">${esc(it.desc)}${it.move ? tmStats(it) : ''}</td><td class="r">${it.price ? '₽' + fmt(it.price) : '–'}</td></tr>`).join('')); };
  const draw = () => {
    stopObserver();
    const tx = norm(IS.text);
    let arr = ITEMS.filter(i => (IS.cat === 'all' || i.cat === IS.cat) && (!IS.added || i.added) && (!tx || i._n.includes(tx) || i._d.includes(tx)));
    const key = { name: i => i._n, cat: i => i.cat, desc: i => i._d, price: i => i.price, id: i => i.id }[IS.sort] || (i => i.id);
    arr = arr.map((a, i) => [a, i]).sort((x, y) => { const p = key(x[0]), q = key(y[0]); return (p < q ? -1 : p > q ? 1 : x[1] - y[1]) * IS.dir; }).map(x => x[0]);
    shown = arr; upto = 0;
    $('#count').textContent = `${fmt(arr.length)} of ${fmt(ITEMS.length)}`;
    $('#itRows').innerHTML = ''; if (!arr.length) $('#itRows').innerHTML = '<tr><td colspan="4" class="empty">No items match.</td></tr>'; else more();
    $$('#iCat .chip').forEach(c => c.classList.toggle('on', c.dataset.c === IS.cat));
    $$('thead th', app).forEach(t => { t.classList.toggle('sorted', t.dataset.k === IS.sort); t.classList.toggle('asc', IS.dir > 0); });
    observer = new IntersectionObserver(es => { if (es[0].isIntersecting && upto < shown.length) more(); }, { rootMargin: '900px' }); observer.observe($('#sent'));
  };
  $('#iCat').onclick = e => { const c = e.target.closest('.chip'); if (!c) return; IS.cat = c.dataset.c; draw(); };
  $('#iText').value = IS.text; $('#iText').oninput = e => { IS.text = e.target.value; draw(); };
  $('#iAdded').checked = IS.added; $('#iAdded').onchange = e => { IS.added = e.target.checked; draw(); };
  $('thead', app).onclick = e => { const t = e.target.closest('th'); if (!t) return; if (IS.sort === t.dataset.k) IS.dir = -IS.dir; else { IS.sort = t.dataset.k; IS.dir = t.dataset.k === 'price' ? -1 : 1; } draw(); };
  $('#itRows').onclick = e => { if (e.target.closest('a')) return; const tr = e.target.closest('tr'); if (tr && tr.dataset.id) location.hash = '#i-' + tr.dataset.id; };
  draw();
}
function pageItem(id) {
  const it = itemById[id];
  if (!it) { app.innerHTML = '<div class="empty">Item not found. <a href="#items">All items</a></div>'; return; }
  title(it.name);
  const m = it.mega ? byId[it.mega] : null;
  app.innerHTML = `
  <div class="mon-head"><h1><span class="item-name">${ico(it)} ${esc(it.name)}</span></h1><div class="pn"><a href="#shops">Shops</a><a href="#items">All items</a></div></div>
  <div class="card"><div class="big-desc">${esc(it.desc)}</div>
    <table class="kv" style="max-width:520px"><tr><th>Category</th><td>${esc(it.cat)}</td></tr><tr><th>Price</th><td>${it.price ? '₽' + fmt(it.price) : 'not sold'}</td></tr>
    <tr><th>Item number</th><td>${it.id}${it.added ? ' <span class="badge new">added by the mod</span>' : ''}</td></tr>
    ${it.move ? `<tr><th>Teaches</th><td>${tmMoveHTML(it)}${tmStats(it)}</td></tr>` : ''}</table>
    ${it.note ? `<div class="note"><b>Differs from the real games:</b> ${esc(it.note)}</div>` : ''}</div>
  ${soldHTML(it)}
  ${m ? `<div class="card" style="margin-top:16px"><h2>Mega Evolution</h2><a class="owner" style="display:inline-flex" href="#p-${m.id}">${spr(m, 1)}<span><span class="nm">${esc(m.name)}</span><small>${m.types.map(t => typeNames[t]).join(' / ')} · Total ${m.total}</small></span></a>
    ${(m.where || []).length ? `<div class="muted" style="margin-top:10px"><b>Where to get it</b><br>${m.where.map(esc).join('<br>')}</div>` : ''}</div>` : ''}`;
}


/* ---------------------------------------------------------------- moves (list, page) and learnsets (Pokemon Database layout) */
const CATSVG = [
  '<svg viewBox="0 0 28 18"><rect width="28" height="18" rx="4" fill="#6b7280"/><ellipse cx="14" cy="9" rx="7" ry="3.6" fill="none" stroke="#e5e7eb" stroke-width="1.7"/></svg>',
  '<svg viewBox="0 0 28 18"><rect width="28" height="18" rx="4" fill="#b8622c"/><polygon points="14,2 16.6,6.6 22,5.6 19.4,10 23.4,13.6 17.8,13.2 14,17 10.2,13.2 4.6,13.6 8.6,10 6,5.6 11.4,6.6" fill="#f7e3cc"/></svg>',
  '<svg viewBox="0 0 28 18"><rect width="28" height="18" rx="4" fill="#3b69ad"/><circle cx="14" cy="9" r="6" fill="none" stroke="#dbe7f7" stroke-width="1.7"/><circle cx="14" cy="9" r="2.3" fill="#dbe7f7"/></svg>'];
const CATNAME = ['Status', 'Physical', 'Special'];
const catIcon = c => `<span class="cat" title="${CATNAME[c]}">${CATSVG[c]}</span>`;
const powTxt = x => x.pow <= 1 ? '—' : x.pow;
const accTxt = x => x.acc >= 101 ? (x.pow > 1 ? '∞' : '—') : x.acc === 0 ? '—' : x.acc;   // never-miss: ∞ for attacks, — for self-target status moves
const typeSm = t => `<span class="type sm t${t}">${esc(typeNames[t])}</span>`;
const mvLink = x => `<a href="#m-${x.id}" title="View details for ${esc(x.name)}">${esc(x.name)}</a>`;
const machNum = i => i < 100 ? i + 1 : i < 107 ? i - 99 : i - 6;
const machLabel = i => i < 100 ? 'TM' + String(i + 1).padStart(2, '0') : i < 107 ? 'HM0' + (i - 99) : 'TM' + (i - 6);
const machLink = i => { const it = itemByName[machLabel(i)]; return it ? `<a href="#i-${it.id}">${machLabel(i)}</a>` : machLabel(i); };
const TYPE_ORDER = ['Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice', 'Fighting', 'Poison', 'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy'];

const MF = { text: '', type: '', cat: '' };   // the filter shared by the Moves tab and every learnset table (Name/Effect, Type, Category)
function mfMatch(x) {
  const t = norm(MF.text);
  return (MF.type === '' || x.type === +MF.type) && (MF.cat === '' || x.cat === +MF.cat) && (!t || x._n.includes(t) || x._d.includes(t));
}
function mfHTML() {
  const opts = TYPE_ORDER.map(n => `<option value="${typeNames.indexOf(n)}">${n}</option>`).join('');
  return `<div class="mf"><label>Name/Effect: <input class="field" data-f="text" size="22" placeholder="e.g. flame, burn, priority"></label>
    <label>Type: <select class="field" data-f="type"><option value="">- All -</option>${opts}</select></label>
    <label>Category: <select class="field" data-f="cat"><option value="">- All -</option><option value="1">Physical</option><option value="2">Special</option><option value="0">Status</option></select></label>
    <button class="chip" data-f="reset">Reset</button></div>`;
}
function bindMF(root, onChange) {
  const sync = () => { $$('[data-f]', root).forEach(el => { if (el.dataset.f !== 'reset') el.value = MF[el.dataset.f]; }); };
  sync();
  root.addEventListener('input', e => { const f = e.target.dataset && e.target.dataset.f; if (!f || f === 'reset') return; MF[f] = e.target.value; onChange(f === 'text'); });
  root.addEventListener('change', e => { const f = e.target.dataset && e.target.dataset.f; if (!f || f === 'reset' || f === 'text') return; MF[f] = e.target.value; onChange(false); });
  root.addEventListener('click', e => { if (e.target.dataset && e.target.dataset.f === 'reset') { MF.text = ''; MF.type = ''; MF.cat = ''; sync(); onChange(false); } });
}

/* ---- learnset tables on a Pokemon page ---- */
const LSORT = {};
function mvCells(x) { return `<td>${typeSm(x.type)}</td><td class="c">${catIcon(x.cat)}</td><td class="r">${powTxt(x)}</td><td class="r">${accTxt(x)}</td>`; }
const MV_COLS = [
  { k: 'name', h: 'Move', val: r => r.mv._n, cell: r => `<td class="mvn">${mvLink(r.mv)}</td>` },
  { k: 'type', h: 'Type', val: r => typeNames[r.mv.type], cell: r => `<td>${typeSm(r.mv.type)}</td>` },
  { k: 'cat', h: 'Cat.', val: r => r.mv.cat, cell: r => `<td class="c">${catIcon(r.mv.cat)}</td>`, cls: 'c' },
  { k: 'pow', h: 'Power', val: r => r.mv.pow <= 1 ? -1 : r.mv.pow, cell: r => `<td class="r">${powTxt(r.mv)}</td>`, cls: 'r' },
  { k: 'acc', h: 'Acc.', val: r => r.mv.acc >= 101 ? 999 : r.mv.acc, cell: r => `<td class="r">${accTxt(r.mv)}</td>`, cls: 'r' },
];
function lsTable(key, title, lead, rows) {
  const cols = lead ? [lead, ...MV_COLS] : MV_COLS;
  const st = LSORT[key] || (LSORT[key] = { k: lead ? lead.k : 'name', d: 1 });
  const shown = rows.filter(r => mfMatch(r.mv));
  const col = cols.find(c => c.k === st.k) || cols[0];
  shown.sort((a, b) => { const x = col.val(a), y = col.val(b); return ((x < y ? -1 : x > y ? 1 : 0) * st.d) || (a.i - b.i); });
  const count = shown.length === rows.length ? '' : ` <span class="muted">(${shown.length} of ${rows.length})</span>`;
  return `<div class="lsbox"><h3>${title}${count}</h3>${shown.length ? `<table class="mtab"><thead><tr>${cols.map(c => `<th data-t="${key}" data-k="${c.k}" class="${c.cls || ''}${st.k === c.k ? ' sorted' + (st.d > 0 ? ' asc' : '') : ''}">${c.h}</th>`).join('')}</tr></thead>
    <tbody>${shown.map(r => `<tr>${cols.map(c => c.cell(r)).join('')}</tr>`).join('')}</tbody></table>` : `<div class="muted" style="padding:6px 2px">${rows.length ? 'No moves match the filter.' : 'None.'}</div>`}</div>`;
}
function learnRows(m) {
  const ls = D.learnsets[m.ls]; if (!ls) return null;
  const level = [], egg = [], tutor = [], hm = [], tm = [];
  for (let i = 0; i < ls.lv.length; i += 2) { const mv = moveById[ls.lv[i + 1]]; if (mv) level.push({ lv: ls.lv[i], mv, i }); }
  ls.eg.forEach((id, i) => { const mv = moveById[id]; if (mv) egg.push({ mv, i }); });
  ls.tu.forEach((id, i) => { const mv = moveById[id]; if (mv) tutor.push({ mv, i }); });
  ls.tm.forEach((idx, i) => { const mv = moveById[D.machines[idx]]; if (mv) (idx >= 100 && idx < 107 ? hm : tm).push({ idx, mv, i: machNum(idx) }); });
  return { level, egg, tutor, hm, tm };
}
const LV_COL = { k: 'lv', h: 'Lv.', val: r => r.lv, cell: r => `<td class="lv">${r.lv}</td>`, cls: 'l' };
const MACH_COL = { k: 'num', h: 'TM', val: r => machNum(r.idx), cell: r => `<td class="lv">${machLink(r.idx)}</td>`, cls: 'l' };
const HM_COL = { k: 'num', h: 'HM', val: r => machNum(r.idx), cell: r => `<td class="lv">${machLink(r.idx)}</td>`, cls: 'l' };
let learnMon = null;
function learnCardHTML(m) {
  if (!D.learnsets || m.ls == null) return '';
  const base = m._base;
  const note = (m.mega || m.kind === 'custommega') && !m.ownMoves ? `Mega Evolutions learn the same moves as ${esc(base.name)}.` : (m.ownMoves ? 'This Mega has a learnset of its own.' : '');
  return `<div class="card" id="learnCard" style="margin-top:16px"><h2>Moves learnt by ${esc(m.name)}</h2>
    <div class="muted" style="margin-bottom:10px">As built into your game (Omega Ruby / Alpha Sapphire with the mod): ${MOVES.length} moves exist, TM1–TM270 included. ${note}</div>
    ${mfHTML()}<div id="lsBody"></div></div>`;
}
function drawLearn() {
  const m = learnMon, body = $('#lsBody'); if (!m || !body) return;
  const r = learnRows(m); if (!r) return;
  body.innerHTML = `<div class="ls-row"><div>${lsTable('lv', 'Moves learnt by level up', LV_COL, r.level)}</div>
      <div>${lsTable('egg', 'Egg moves', null, r.egg)}${lsTable('tu', 'Move Tutor moves', null, r.tutor)}</div></div>
    <div class="ls-row"><div>${lsTable('hm', 'Moves learnt by HM', HM_COL, r.hm)}</div><div>${lsTable('tm', 'Moves learnt by TM', MACH_COL, r.tm)}</div></div>`;
}
function initLearn(m) {
  learnMon = m;
  const card = $('#learnCard'); if (!card) return;
  drawLearn();
  const filter = $('.mf', card);
  bindMF(filter, () => drawLearn());
  card.addEventListener('click', e => {
    const th = e.target.closest('th[data-t]'); if (!th) return;
    const st = LSORT[th.dataset.t]; if (st.k === th.dataset.k) st.d = -st.d; else { st.k = th.dataset.k; st.d = 1; }
    drawLearn();
  });
}

/* ---- the Moves tab and a move's page ---- */
const MS = { sort: 'name', dir: 1 };
function pageMoves() {
  title('Moves');
  app.innerHTML = `<div class="page-head"><h1>Pokémon move list</h1><span class="count" id="count"></span></div>
  <div class="hero-intro">Every move in the game (${MOVES.length}). Click a column heading to sort. You can filter on move name or effect text, type and category.</div>
  <div class="catkey">${[1, 2, 0].map(c => `${catIcon(c)} ${CATNAME[c]}`).join(' &nbsp; ')}</div>
  <div id="mfWrap">${mfHTML()}</div>
  <table class="list mlist"><thead><tr><th data-k="name">Name</th><th data-k="type">Type</th><th data-k="cat" class="c">Cat.</th><th data-k="pow" class="r">Power</th><th data-k="acc" class="r">Acc.</th><th data-k="pp" class="r">PP</th><th data-k="desc" class="hide-m">Effect</th></tr></thead><tbody id="mvRows"></tbody></table><div class="sentinel" id="sent"></div>`;
  let shown = [], upto = 0;
  const more = () => { const part = shown.slice(upto, upto + 200); upto += part.length; $('#mvRows').insertAdjacentHTML('beforeend', part.map(x => `<tr data-id="${x.id}"><td class="n"><a href="#m-${x.id}">${esc(x.name)}</a></td><td>${typeSm(x.type)}</td><td class="c">${catIcon(x.cat)}</td><td class="r">${powTxt(x)}</td><td class="r">${accTxt(x)}</td><td class="r">${x.pp || '—'}</td><td class="d hide-m">${esc(x.desc)}</td></tr>`).join('')); };
  const key = { name: x => x._n, type: x => typeNames[x.type], cat: x => x.cat, pow: x => x.pow <= 1 ? -1 : x.pow, acc: x => x.acc >= 101 ? 999 : x.acc, pp: x => x.pp, desc: x => x._d };
  const draw = () => {
    stopObserver();
    const f = key[MS.sort] || key.name;
    shown = MOVES.filter(mfMatch).map((x, i) => [x, i]).sort((a, b) => { const p = f(a[0]), q = f(b[0]); return ((p < q ? -1 : p > q ? 1 : 0) * MS.dir) || (a[1] - b[1]); }).map(x => x[0]);
    upto = 0; $('#count').textContent = `${fmt(shown.length)} of ${fmt(MOVES.length)}`;
    $('#mvRows').innerHTML = ''; if (!shown.length) $('#mvRows').innerHTML = '<tr><td colspan="7" class="empty">No moves match.</td></tr>'; else more();
    $$('thead th', app).forEach(t => { t.classList.toggle('sorted', t.dataset.k === MS.sort); t.classList.toggle('asc', MS.dir > 0); });
    observer = new IntersectionObserver(es => { if (es[0].isIntersecting && upto < shown.length) more(); }, { rootMargin: '900px' }); observer.observe($('#sent'));
  };
  bindMF($('#mfWrap'), draw);
  $('thead', app).onclick = e => { const t = e.target.closest('th'); if (!t) return; if (MS.sort === t.dataset.k) MS.dir = -MS.dir; else { MS.sort = t.dataset.k; MS.dir = ['pow', 'acc', 'pp'].includes(t.dataset.k) ? -1 : 1; } draw(); };
  $('#mvRows').onclick = e => { if (e.target.closest('a')) return; const tr = e.target.closest('tr'); if (tr && tr.dataset.id) location.hash = '#m-' + tr.dataset.id; };
  draw();
}
function pageMove(id) {
  const x = moveById[id];
  if (!x) { app.innerHTML = '<div class="empty">Move not found. <a href="#moves">All moves</a></div>'; return; }
  title(x.name);
  const learners = [];
  MONS.forEach(m => {
    if (m.mega || m.kind === 'custommega' || m.ls == null) return;
    const ls = D.learnsets[m.ls]; const how = [];
    for (let i = 0; i < ls.lv.length; i += 2) if (ls.lv[i + 1] === id) how.push(['Lv. ' + ls.lv[i], 0, ls.lv[i]]);
    ls.tm.forEach(idx => { if (D.machines[idx] === id) how.push([machLabel(idx), 1, machNum(idx)]); });
    if (ls.eg.includes(id)) how.push(['Egg', 2, 0]);
    if (ls.tu.includes(id)) how.push(['Tutor', 3, 0]);
    if (how.length) learners.push([m, how]);
  });
  const by = [0, 0, 0, 0]; learners.forEach(([, h]) => { new Set(h.map(y => y[1])).forEach(k => by[k]++); });
  app.innerHTML = `
  <div class="mon-head"><h1>${esc(x.name)} ${typeB(x.type)} ${catIcon(x.cat)}</h1><div class="pn"><a href="#moves">All moves</a></div></div>
  <div class="card"><div class="big-desc">${esc(x.desc)}</div>
    <table class="kv" style="max-width:420px"><tr><th>Type</th><td>${typeB(x.type)}</td></tr><tr><th>Category</th><td>${catIcon(x.cat)} ${CATNAME[x.cat]}</td></tr>
    <tr><th>Power</th><td>${powTxt(x)}</td></tr><tr><th>Accuracy</th><td>${accTxt(x)}</td></tr><tr><th>PP</th><td>${x.pp || '—'}</td></tr><tr><th>Move number</th><td>${x.id}</td></tr></table></div>
  <div class="card" style="margin-top:16px"><h2>Pokémon that learn ${esc(x.name)} <span class="muted" style="font-weight:400">(${learners.length}: ${by[0]} by level up, ${by[1]} by TM / HM, ${by[2]} by breeding, ${by[3]} from a tutor)</span></h2>
    ${learners.length ? `<table class="mtab learners"><thead><tr><th class="l">#</th><th class="l">Pokémon</th><th>Type</th><th class="l">How</th></tr></thead><tbody>${learners.map(([m, how]) => `<tr><td class="lv">${dexNo(m)}</td><td class="mvn"><span class="who-in">${spr(m, .6)}<a href="#p-${m.id}">${esc(m.name)}</a></span></td><td>${typesB(m)}</td><td>${how.map(h => esc(h[0])).join(', ')}</td></tr>`).join('')}</tbody></table>` : '<div class="muted">No Pokémon learns this move.</div>'}</div>`;
}

/* ---------------------------------------------------------------- where Pokemon are found in the wild (data: wild.py) */
const WILD = D.wild || null;
const lvTxt = (lo, hi) => lo === hi ? `Lv. ${lo}` : `Lv. ${lo}–${hi}`;
const placeLink = i => `<a href="#l-${i}">${esc(WILD.places[i])}</a>`;
// What a way of finding Pokémon needs, so a place that is open early does not look like every method works there from the start.
// [short tag, longer text]. Rods: the rod must be in your Bag (it works on any shore you can reach), so a route open after gym 1 can be fished once you have the Old Rod.
const METHOD_NEEDS = {
  'Old Rod': ['from gym 1', 'Needs the Old Rod: the fisherman outside Dewford Gym gives it to you (Dewford is reached after gym 1). Works on any shore you can reach.'],
  'Good Rod': ['from gym 5', 'Needs the Good Rod: the fisherman on Route 118 gives it to you (guides say you need Surf to reach him). Works on any shore you can reach.'],
  'Super Rod': ['from gym 6', 'Needs the Super Rod: the fisherman in a house in Mossdeep City gives it to you. Works on any shore you can reach.'],
  'Surfing': ['from gym 5', 'Needs Surf (HM03 + the Balance Badge from Petalburg Gym).'],
};
const needTag = name => { const n = METHOD_NEEDS[name]; return n ? `<small class="mneed" title="${esc(n[1])}">${esc(n[0])}</small>` : ''; };
function wildHTML(m) {
  if (m.mega || m.kind === 'custommega') return '';
  const head = '<h2>Where to find it in the wild</h2>';
  if (!WILD) return `<div class="card" style="margin-top:16px">${head}<div class="muted">The wild locations are only written for a game built on the plain (not randomized) Alpha Sapphire. Rebuild, then run <code>Update Pokedex Website.bat</code>.</div></div>`;
  const rows = WILD.byMon[m.id] || [];
  if (rows.length) {
    const body = rows.map(([pl, me, pc, lo, hi]) => `<tr><td class="l">${placeLink(pl)}</td><td class="l">${esc(WILD.methods[me])} ${needTag(WILD.methods[me])}</td><td>${pc}%</td><td>${lvTxt(lo, hi)}</td></tr>`).join('');
    return `<div class="card" style="margin-top:16px">${head}<div class="muted" style="margin-bottom:8px">Alpha Sapphire, normal game (the in-game randomizer shuffles these). ${rows.length} spot${rows.length === 1 ? '' : 's'}. The chance is the share of that method's encounters.</div>
      <div style="margin:0 0 8px"><a href="#locations" class="chip" data-find="${esc(m.name)}">Show it highlighted on the Locations tab</a></div>
      <table class="mtab wildtab"><thead><tr><th class="l">Location</th><th class="l">How</th><th>Chance</th><th>Level</th></tr></thead><tbody>${body}</tbody></table></div>`;
  }
  const parents = D.mons.filter(p => (p.evo || []).some(e => e[0] === m.id) && p.kind !== 'custommega');
  const line = p => { const n = (WILD.byMon[p.id] || []).length; return `<a href="#p-${p.id}">${esc(p.name)}</a> (${n ? `in the wild at ${new Set(WILD.byMon[p.id].map(r => r[0])).size} places` : 'not in the wild either'})`; };
  return `<div class="card" style="margin-top:16px">${head}<div class="muted">Not in any wild table (Alpha Sapphire, normal game). ${parents.length ? `Evolve it from ${parents.map(line).join(' or ')}.` : 'It is a gift, a static or legendary encounter, a trade, or cannot be obtained in the normal game.'}</div></div>`;
}
let locCache = null, locHook = null, locQuery = '';
function locIndex() {
  if (locCache) return locCache;
  const P = WILD.places.map(() => ({}));       // place -> method -> [[mon id, chance, lo, hi]]
  for (const [mid, rows] of Object.entries(WILD.byMon))
    for (const [pl, me, pc, lo, hi] of rows) ((P[pl][me] = P[pl][me] || []).push([byId[mid] ? mid : +mid, pc, lo, hi]));   // (form ids are words like 570-hisuian-zorua: never turn them into numbers)
  P.forEach(o => Object.values(o).forEach(l => l.sort((a, b) => b[1] - a[1])));
  return locCache = P;
}
// Places in the order a normal playthrough reaches them (ORAS story), grouped by how far into the game you are. A place not listed goes to the end.
const LOC_STAGES = [
  ['At the start (before the first gym)', ['Route 101', 'Route 102', 'Route 103', 'Petalburg City', 'Route 104', 'Petalburg Woods', 'Rusturf Tunnel', 'Route 116']],
  ['After gym 1: Dewford and Route 115', ['Route 105', 'Route 106', 'Dewford Town', 'Granite Cave', 'Route 107', 'Route 115']],
  ['After gym 2: Slateport (beat Brawly, then speak to Steven)', ['Route 108', 'Route 109', 'Slateport City', 'Route 110']],
  ['After gym 3: Mauville, Lavaridge and Mt. Chimney', ['Route 117', 'Route 111', 'Route 112', 'Fiery Path', 'Jagged Pass', 'Route 113', 'Route 114', 'Meteor Falls', 'New Mauville']],
  ['After gym 5: Fortree and Lilycove', ['Route 118', 'Route 119', 'Route 120', 'Route 121', 'Safari Zone', 'Lilycove City', 'Route 122', 'Route 123', 'Mt. Pyre', 'Team Aqua Hideout', 'Team Magma Hideout']],
  ['After gym 6: the sea routes, Mossdeep and Sootopolis', ['Route 124', 'Mossdeep City', 'Route 125', 'Shoal Cave', 'Route 126', 'Sootopolis City', 'Cave of Origin', 'Route 127', 'Route 128', 'Seafloor Cavern', 'Route 129', 'Route 130', 'Route 131', 'Route 132', 'Route 133', 'Route 134', 'Pacifidlog Town', 'Sky Pillar']],
  ['Before the Elite Four', ['Ever Grande City', 'Victory Road, floor 1', 'Victory Road, floor 2', 'Victory Road, floor 3', 'Victory Road, floor 4']],
  ['After the story (post-game)', ['Battle Resort', 'Sea Mauville', 'Sealed Chamber', 'Scorched Slab', 'Mirage Forest', 'Mirage Cave', 'Mirage Island', 'Mirage Mountain']],
];
// The first stage (index in LOC_STAGES) at which each way of finding Pokémon works. Anything not listed (grass, tall grass, Rock Smash, hordes) works as soon as you can walk there.
// (indexes into LOC_STAGES: 0 start, 1 gym 1, 2 gym 2, 3 gym 3, 4 gym 5, 5 gym 6)
const METHOD_STAGE = { 'Old Rod': 1, 'Good Rod': 4, 'Super Rod': 5, 'Surfing': 4 };
// A place is filed under the FIRST stage where you can get an encounter there: the stage you can walk there, or later if every way of finding Pokémon there needs a rod / Surf you do not have yet.
function locGroups(places, P) {
  const reach = new Map();
  LOC_STAGES.forEach(([, names], s) => names.forEach(n => { const i = places.indexOf(n); if (i >= 0) reach.set(i, s); }));
  const buckets = LOC_STAGES.map(() => []), rest = [];
  places.forEach((_, i) => {
    if (!reach.has(i)) { rest.push(i); return; }
    const ms = Object.keys(P[i] || {}).map(me => METHOD_STAGE[WILD.methods[me]] || 0);
    buckets[ms.length ? Math.max(reach.get(i), Math.min(...ms)) : reach.get(i)].push(i);
  });
  const out = [];
  LOC_STAGES.forEach(([label, names], s) => {
    const order = names.map(n => places.indexOf(n));          // keep the walk-through order inside a stage
    const idx = buckets[s].sort((a, b) => (order.indexOf(a) < 0 ? 999 : order.indexOf(a)) - (order.indexOf(b) < 0 ? 999 : order.indexOf(b)));
    if (idx.length) out.push([label, idx]);
  });
  if (rest.length) out.push(['Other places', rest]);
  return out;
}
function pageLocations(arg) {
  title('Locations');
  if (!WILD) { app.innerHTML = '<div class="page-head"><h1>Locations</h1></div><div class="empty">No wild location data yet: build the mod on the plain Alpha Sapphire, then run <code>Update Pokedex Website.bat</code>.</div>'; return; }
  const P = locIndex(), one = arg !== '' && arg != null && !isNaN(+arg) ? +arg : -1;
  const chips = (l) => l.map(([id, pc, lo, hi]) => { const x = byId[id]; return x ? `<a class="wchip${isCaught(id) ? ' got' : ''}" data-id="${id}" data-n="${esc(norm(x.name))}" href="#p-${id}">${spr(x, 1)}<span><b>${esc(x.name)}</b><small>${pc}% · ${lvTxt(lo, hi)}</small></span><i class="ck" data-caught="${id}" title="Mark as caught">${isCaught(id) ? '✓' : '☐'}</i></a>` : ''; }).join('');
  const card = i => {
    const o = P[i]; const total = new Set(Object.values(o).flat().map(r => r[0])).size;
    return `<div class="card wplace" id="w-${i}" data-t="${esc(norm(WILD.places[i] + ' ' + Object.values(o).flat().map(r => (byId[r[0]] || {}).name || '').join(' ')))}"><h3><a href="#l-${i}">${esc(WILD.places[i])}</a> <span class="muted" style="font-weight:400">· ${total} kinds of Pokémon</span></h3>
      ${Object.keys(o).sort((a, b) => a - b).map(me => `<div class="wmethod"><div class="wm">${esc(WILD.methods[me])}${needTag(WILD.methods[me])}</div><div class="wchips">${chips(o[me])}</div></div>`).join('')}</div>`;
  };
  const single = one >= 0 && one < P.length;
  const groups = single ? [['', [one]]] : locGroups(WILD.places, P);
  const listHTML = groups.map(([label, ids], gi) => `<div class="wgroup">${label ? `<h2 class="shopgroup" id="stage-${gi}">${esc(label)} <span class="muted" style="font-weight:400">· ${ids.length} places</span></h2>` : ''}${ids.map(card).join('')}</div>`).join('');
  const jump = single ? '' : `<div class="filters" style="margin-top:0">${groups.map(([label], gi) => `<a class="chip" href="#locations" data-stage="${gi}">${esc(label.replace(/ \(.*/, '').replace(/:.*/, ''))}</a>`).join('')}</div>`;
  app.innerHTML = `<div class="page-head"><h1>${one >= 0 && P[one] ? esc(WILD.places[one]) : 'Wild Pokémon by location'}</h1><span class="count">${one >= 0 ? '' : P.length + ' places'}</span>${one >= 0 ? '<a href="#locations" style="margin-left:auto">← All locations</a>' : ''}</div>
  <div class="hero-intro">Where every Pokémon can be found in the wild in <b>Alpha Sapphire</b>, read from the game’s own wild tables (including the Gen 7–9 Pokémon the mod adds). Use it to plan your team before each gym, the Elite Four and Steven. <b>Places are listed in the order you reach them in a normal playthrough</b>, from Route 101 to the post-game areas; use the buttons below to jump to a part of the game. A place is filed by when you can first walk there; <b>the small blue tag on a way of finding Pokémon (Old Rod, Good Rod, Super Rod, Surfing) says when you can actually do it</b>, so you can fish a route with the Old Rod from gym 1 even where Surfing comes later. The chance is the share of that way of finding Pokémon (grass, surfing, a rod …). Not listed: gifts, trades, legendary and other fixed encounters, and anything the in-game randomizer shuffles. Ultra Beasts and Paradox Pokémon are in the floors of Victory Road, the last cave before the Elite Four. A Pokémon missing from every list evolves from one that is here.</div>
  ${ckPanel()}
  ${one >= 0 ? '' : '<div class="filters"><input class="field" id="wText" placeholder="Find a place or a Pokémon (e.g. Route 104, Ralts)" size="34"> <label class="muted nowrap"><input type="checkbox" id="wHideGot"> hide the ones I have caught</label></div>'}
  ${jump}
  <div id="wList">${listHTML}</div>`;
  $$('[data-stage]').forEach(a => a.onclick = e => { e.preventDefault(); const h = $('#stage-' + a.dataset.stage); if (h) h.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  // filter the places AND highlight the Pokémon searched (from this box or from the search bar at the top), so it can be found at a glance
  const apply = (v, scroll) => {
    const tx = norm(v);
    let first = null;
    $$('#wList .wplace').forEach(c => {
      const show = one >= 0 || !tx || c.dataset.t.includes(tx);
      c.style.display = show ? '' : 'none';
      let any = false;
      $$('.wchip', c).forEach(ch => { const hit = !!tx && ch.dataset.n.includes(tx); ch.classList.toggle('hit', hit); if (hit) { any = true; if (!first && show) first = ch; } });
      c.classList.toggle('hasHit', any);
    });
    $$('#wList .wgroup').forEach(g => { g.style.display = $$('.wplace', g).some(c => c.style.display !== 'none') ? '' : 'none'; });
    if (scroll && first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  locHook = v => { const t = $('#wText'); if (t) t.value = v; apply(v, true); };
  const t = $('#wText');
  if (t) t.oninput = e => apply(e.target.value, false);
  const hg = $('#wHideGot'); if (hg) hg.onchange = () => $('#wList').classList.toggle('hideGot', hg.checked);
  bindCk(); refreshCaught();
  const start = locQuery || qIn.value.trim();
  locQuery = '';
  if (start) { if (t) t.value = start; apply(start, true); }
}

/* ---------------------------------------------------------------- caught checklist (kept in this browser only) */
const CAUGHT = new Set((() => { try { return JSON.parse(store.get('dex.caught') || '[]').map(String); } catch (e) { return []; } })());
const saveCaught = () => store.set('dex.caught', JSON.stringify([...CAUGHT]));
const isCaught = id => CAUGHT.has(String(id));
function catchableIds() { return WILD ? Object.keys(WILD.byMon).filter(id => byId[id] && !byId[id].mega) : []; }
function caughtSummary() { const ids = catchableIds(); return `${ids.filter(isCaught).length} of ${ids.length} catchable Pokémon caught`; }
function refreshCaught() {
  $$('[data-caught]').forEach(b => {
    const on = isCaught(b.dataset.caught);
    b.classList.toggle('on', on);
    b.textContent = b.classList.contains('ckbtn') ? (on ? '✓ Caught' : 'Mark as caught') : (on ? '✓' : '☐');
  });
  $$('.wchip[data-id]').forEach(c => c.classList.toggle('got', isCaught(c.dataset.id)));
  $$('.ckcount').forEach(el => { el.textContent = caughtSummary(); });
}
function toggleCaught(id) { id = String(id); if (CAUGHT.has(id)) CAUGHT.delete(id); else CAUGHT.add(id); saveCaught(); if (/^#caught/.test(location.hash)) pageCaught(); else refreshCaught(); }
function ckPanel() {
  return `<div class="ckpanel"><b>My catch list:</b> <span class="ckcount">${esc(caughtSummary())}</span> · <a href="#caught">See and edit my list</a></div>`;
}
// storage check: some viewers block it, and then the list only lasts until the page is closed
const STORAGE_OK = (() => { try { localStorage.setItem('dex.t', '1'); const ok = localStorage.getItem('dex.t') === '1'; localStorage.removeItem('dex.t'); return ok; } catch (e) { return false; } })();
function pageCaught() {
  title('My catch list');
  const ids = [...CAUGHT].filter(id => byId[id]).sort((x, y) => byId[x].n - byId[y].n || byId[x]._i - byId[y]._i);
  const total = catchableIds().length;
  app.innerHTML = `<div class="page-head"><h1>My catch list</h1><span class="count ckcount">${esc(caughtSummary())}</span></div>
  <div class="hero-intro">Tick Pokémon off on their page or on the Locations tab, and untick them here with the ✕. ${STORAGE_OK ? 'The list is saved in this browser only.' : '<b>This browser blocks saving</b>, so the list is kept only until you close or reload this page: copy the text below to keep it.'} To move the list to another browser, or to compare with a friend, copy the text, then paste it there and press “Load”.</div>
  <div class="card"><div class="filters" style="margin:0 0 8px"><button class="chip" id="ckCopy">Copy my list</button><button class="chip" id="ckLoad">Load the pasted list</button><button class="chip" id="ckClear">Clear my list</button><span class="muted" id="ckMsg"></span></div>
    <textarea id="ckText" class="field" rows="3" style="width:100%" placeholder="Your list as text (paste a friend's list here, then press Load)">${esc(JSON.stringify(ids))}</textarea></div>
  <div class="card" style="margin-top:16px"><h2>Caught (${ids.length})</h2>
    ${ids.length ? `<div class="ckgrid">${ids.map(id => { const m = byId[id]; return `<div class="ckcard"><a href="#p-${m.id}">${spr(m, 1)}<span><b>${esc(m.name)}</b><small>${dexNo(m)}</small></span></a><button class="chip" data-caught="${m.id}" title="Remove from my list">✕</button></div>`; }).join('')}</div>` : '<div class="muted">Nothing ticked yet. Open the <a href="#locations">Locations</a> tab and tick the Pokémon you catch, or use “Mark as caught” on a Pokémon’s page.</div>'}
    ${ids.length ? `<div class="muted" style="margin-top:10px">${total - ids.filter(id => WILD && WILD.byMon[id]).length} catchable Pokémon still to catch. <a href="#pokemon" data-pcaught="no">Show them in the Pokédex</a>.</div>` : ''}</div>`;
  const t = $('#ckText'), msg = x => { $('#ckMsg').textContent = x; };
  $('#ckCopy').onclick = () => { t.focus(); t.select(); let ok = false; try { ok = document.execCommand && document.execCommand('copy'); } catch (e) { } if (!ok) { try { navigator.clipboard.writeText(t.value); ok = true; } catch (e) { } } msg(ok ? 'Copied.' : 'Press Ctrl+C to copy the selected text.'); };
  $('#ckLoad').onclick = () => { try { const arr = JSON.parse(t.value); if (!Array.isArray(arr)) throw 0; let n = 0; arr.forEach(x => { if (byId[String(x)] && !CAUGHT.has(String(x))) { CAUGHT.add(String(x)); n++; } }); saveCaught(); pageCaught(); $('#ckMsg').textContent = `Loaded: ${n} added.`; } catch (e) { msg('That is not a list from this page.'); } };
  let armed = 0;
  $('#ckClear').onclick = () => { if (!CAUGHT.size) { msg('The list is already empty.'); return; } if (!armed) { armed = 1; $('#ckClear').textContent = 'Click again to clear everything'; setTimeout(() => { armed = 0; const b = $('#ckClear'); if (b) b.textContent = 'Clear my list'; }, 4000); return; } CAUGHT.clear(); saveCaught(); pageCaught(); $('#ckMsg').textContent = 'Cleared.'; };
}
function bindCk() { }

/* ---------------------------------------------------------------- items held by wild Pokemon (data: wild.py build_held) */
const HELD = D.held || null;
let heldByCache = null;
function heldBy(itemId) {
  if (!HELD) return [];
  if (!heldByCache) { heldByCache = Object.create(null); for (const [mid, rows] of Object.entries(HELD)) for (const [it, pc] of rows) (heldByCache[it] = heldByCache[it] || []).push([mid, pc]); }
  return (heldByCache[itemId] || []).filter(([mid]) => byId[mid]).sort((a, b) => b[1] - a[1] || (byId[a[0]]._n < byId[b[0]]._n ? -1 : 1));
}
function heldCard(m) {
  if (!HELD || m.mega || m.kind === 'custommega') return '';
  const rows = HELD[m.id] || [];
  if (!rows.length) return '';
  return `<div class="card" style="margin-top:16px"><h2>Held items in the wild</h2><div class="muted" style="margin-bottom:8px">A wild ${esc(m.name)} may be holding one of these (you can also take it with Thief / Covet, or Knock Off).</div>
    <div class="shopitems">${rows.map(([it, pc]) => { const x = itemById[it]; return x ? `<a class="sitem" href="#i-${it}">${ico(x)}<span>${esc(x.name)}</span><small>${pc}%</small></a>` : ''; }).join('')}</div></div>`;
}
function heldByHTML(it) {
  const list = heldBy(it.id);
  if (!list.length) return '';
  const shown = list.slice(0, 48);
  return `<div class="muted" style="margin:8px 0 6px">Held by wild Pokémon:</div><div class="shopitems">${shown.map(([mid, pc]) => { const x = byId[mid]; return `<a class="sitem" href="#p-${x.id}">${spr(x, .7)}<span>${esc(x.name)}</span><small>${pc}%</small></a>`; }).join('')}</div>${list.length > shown.length ? `<div class="muted" style="margin-top:4px">and ${list.length - shown.length} more</div>` : ''}`;
}

/* ---------------------------------------------------------------- damage calculator (Gen 6 formula; the mod's custom abilities are not simulated) */
const CITEMS = [['', 'None'], ['band', 'Choice Band'], ['specs', 'Choice Specs'], ['lo', 'Life Orb'], ['eb', 'Expert Belt'], ['mb', 'Muscle Band'], ['wg', 'Wise Glasses'], ['type', 'Type-boosting item (matching type, ×1.2)'], ['av', 'Assault Vest'], ['evio', 'Eviolite']];
const CITEM_BY_NAME = { 'Choice Band': 'band', 'Choice Specs': 'specs', 'Life Orb': 'lo', 'Expert Belt': 'eb', 'Muscle Band': 'mb', 'Wise Glasses': 'wg', 'Assault Vest': 'av', 'Eviolite': 'evio' };
const CAB_ATT = [['', 'None'], ['huge', 'Huge Power / Pure Power (Atk ×2)'], ['hustle', 'Hustle (Atk ×1.5)'], ['guts', 'Guts (statused: Atk ×1.5)'], ['adapt', 'Adaptability (STAB ×2)'], ['tech', 'Technician (≤60 power ×1.5)'], ['sheer', 'Sheer Force (×1.3)'], ['aeri', 'Aerilate (Normal → Flying, ×1.3)'], ['pixi', 'Pixilate (Normal → Fairy, ×1.3)'], ['refr', 'Refrigerate (Normal → Ice, ×1.3)'], ['tinted', 'Tinted Lens (not very effective ×2)']];
const CAB_DEF = [['', 'None'], ['thick', 'Thick Fat (Fire / Ice ×0.5)'], ['fur', 'Fur Coat (Def ×2)'], ['multi', 'Multiscale (full HP ×0.5)'], ['filter', 'Filter / Solid Rock / Prism Armor (super effective ×0.75)'], ['marvel', 'Marvel Scale (statused: Def ×1.5)'], ['lev', 'Levitate (Ground immune)'], ['ffire', 'Flash Fire (Fire immune)'], ['wabs', 'Water Absorb / Storm Drain / Dry Skin (Water immune)'], ['vabs', 'Volt Absorb / Lightning Rod / Motor Drive (Electric immune)'], ['sap', 'Sap Sipper (Grass immune)']];
const CAB_BY_NAME = { 'Huge Power': 'huge', 'Pure Power': 'huge', 'Hustle': 'hustle', 'Guts': 'guts', 'Adaptability': 'adapt', 'Technician': 'tech', 'Sheer Force': 'sheer', 'Aerilate': 'aeri', 'Pixilate': 'pixi', 'Refrigerate': 'refr', 'Tinted Lens': 'tinted', 'Thick Fat': 'thick', 'Fur Coat': 'fur', 'Multiscale': 'multi', 'Filter': 'filter', 'Solid Rock': 'filter', 'Prism Armor': 'filter', 'Marvel Scale': 'marvel', 'Levitate': 'lev', 'Flash Fire': 'ffire', 'Water Absorb': 'wabs', 'Storm Drain': 'wabs', 'Dry Skin': 'wabs', 'Volt Absorb': 'vabs', 'Lightning Rod': 'vabs', 'Motor Drive': 'vabs', 'Sap Sipper': 'sap' };
const pr = (v, m) => Math.floor(v * m + 0.49999);
const stage = s => s >= 0 ? (2 + s) / 2 : 2 / (2 - s);
const cStat = (b, iv, ev, lv, nat) => Math.floor((Math.floor((2 * b + iv + Math.floor(ev / 4)) * lv / 100) + 5) * nat);
const cHP = (b, iv, ev, lv) => b === 1 ? 1 : Math.floor((2 * b + iv + Math.floor(ev / 4)) * lv / 100) + lv + 10;
const newSide = () => ({ mon: '', lv: 50, iv: 31, hp: 0, atk: 0, def: 0, spa: 0, spd: 0, nat: { atk: 1, def: 1, spa: 1, spd: 1 }, bo: { atk: 0, def: 0, spa: 0, spd: 0 }, item: '', ab: '', status: false, full: true });
let CS = (() => { try { const s = JSON.parse(sstore.get('dex.calc') || 'null'); if (s && s.att && s.def) return s; } catch (e) { } return { att: newSide(), def: newSide(), move: 0, pow: 0, type: -1, cat: 1, crit: false, weather: '', hits: 1, screen: false }; })();
let calcPre = null;
const saveCalc = () => sstore.set('dex.calc', JSON.stringify(CS));
function sideMon(s) { return byId[s.mon] || null; }
function calcOne() {
  const A = sideMon(CS.att), Dm = sideMon(CS.def), mv = moveById[CS.move];
  if (!A || !Dm) return { err: 'Pick an attacker and a defender.' };
  const cat = +CS.cat; if (cat !== 1 && cat !== 2) return { err: 'Pick an attacking move (physical or special).' };
  let pow = +CS.pow; if (!(pow > 1)) return { err: 'This move has no fixed power: type its power in the Power box.' };
  let mtype = +CS.type; if (!(mtype >= 0)) mtype = mv ? mv.type : 0;
  const at = CS.att, df = CS.def;
  const phys = cat === 1;
  // attacker
  const aBase = A.stats[phys ? 1 : 3];
  let a = cStat(aBase, +at.iv, phys ? +at.atk : +at.spa, +at.lv, phys ? at.nat.atk : at.nat.spa);
  a = Math.floor(a * stage(phys ? at.bo.atk : at.bo.spa));
  if (at.ab === 'huge' && phys) a = pr(a, 2);
  if (at.ab === 'hustle' && phys) a = pr(a, 1.5);
  if (at.ab === 'guts' && phys && at.status) a = pr(a, 1.5);
  if ((at.item === 'band' && phys) || (at.item === 'specs' && !phys)) a = pr(a, 1.5);
  // defender
  const dBase = Dm.stats[phys ? 2 : 4];
  let d = cStat(dBase, +df.iv, phys ? +df.def : +df.spd, +df.lv, phys ? df.nat.def : df.nat.spd);
  d = Math.floor(d * stage(phys ? df.bo.def : df.bo.spd));
  if (df.ab === 'fur' && phys) d = pr(d, 2);
  if (df.ab === 'marvel' && phys && df.status) d = pr(d, 1.5);
  if (df.item === 'av' && !phys) d = pr(d, 1.5);
  if (df.item === 'evio') d = pr(d, 1.5);
  const hp = cHP(Dm.stats[0], +df.iv, +df.hp, +df.lv);
  // move
  const notes = [];
  if (['aeri', 'pixi', 'refr'].includes(at.ab) && mtype === 0) { mtype = at.ab === 'aeri' ? 2 : at.ab === 'pixi' ? 17 : 14; pow = pr(pow, 1.3); notes.push('Normal move changed to ' + typeNames[mtype] + ' ×1.3'); }
  if (at.ab === 'tech' && pow <= 60) pow = pr(pow, 1.5);
  if (at.ab === 'sheer') pow = pr(pow, 1.3);
  if ((at.item === 'mb' && phys) || (at.item === 'wg' && !phys)) pow = pr(pow, 1.1);
  if (at.item === 'type') pow = pr(pow, 1.2);
  const mt = typeNames[mtype];
  let eff = 1; Dm.types.forEach(t => { eff *= mult(mt, typeNames[t]); });
  const immune = eff === 0 || (df.ab === 'lev' && mt === 'Ground') || (df.ab === 'ffire' && mt === 'Fire') || (df.ab === 'wabs' && mt === 'Water') || (df.ab === 'vabs' && mt === 'Electric') || (df.ab === 'sap' && mt === 'Grass');
  const stab = A.types.some(t => typeNames[t] === mt);
  let base = Math.floor(Math.floor(Math.floor(2 * +at.lv / 5 + 2) * pow * a / d) / 50) + 2;
  if (CS.weather === 'sun') base = mt === 'Fire' ? pr(base, 1.5) : mt === 'Water' ? pr(base, 0.5) : base;
  if (CS.weather === 'rain') base = mt === 'Water' ? pr(base, 1.5) : mt === 'Fire' ? pr(base, 0.5) : base;
  if (CS.crit) base = pr(base, 1.5);
  const rolls = [];
  for (let r = 85; r <= 100; r++) {
    let x = Math.floor(base * r / 100);
    if (stab) x = pr(x, at.ab === 'adapt' ? 2 : 1.5);
    Dm.types.forEach(t => { x = Math.floor(x * mult(mt, typeNames[t])); });
    if (phys && at.status && at.ab !== 'guts') x = Math.floor(x / 2);   // burn
    if (df.ab === 'thick' && (mt === 'Fire' || mt === 'Ice')) x = pr(x, 0.5);
    if (df.ab === 'multi' && df.full) x = pr(x, 0.5);
    if (df.ab === 'filter' && eff > 1) x = pr(x, 0.75);
    if (at.ab === 'tinted' && eff < 1) x = pr(x, 2);
    if (CS.screen && !CS.crit) x = pr(x, 0.5);
    if (at.item === 'lo') x = pr(x, 1.3);
    if (at.item === 'eb' && eff > 1) x = pr(x, 1.2);
    if (immune) x = 0; else if (x < 1) x = 1;
    rolls.push(x * Math.max(1, +CS.hits || 1));
  }
  return { rolls, hp, a, d, eff, immune, stab, mt, pow, notes, phys, A, Dm };
}
function calcHTML(r) {
  if (r.err) return `<div class="muted">${esc(r.err)}</div>`;
  const lo = r.rolls[0], hi = r.rolls[15];
  const pct = v => (v / r.hp * 100).toFixed(1);
  const effTxt = r.immune ? 'No effect' : r.eff > 1 ? `Super effective (×${r.eff})` : r.eff < 1 ? `Not very effective (×${r.eff})` : 'Neutral';
  let ko = '';
  if (!r.immune) {
    const ohko = r.rolls.filter(x => x >= r.hp).length;
    if (ohko === 16) ko = '<b class="ko">Guaranteed one-hit KO</b>';
    else if (ohko > 0) ko = `<b class="ko">One-hit KO on ${ohko} of 16 damage rolls (${(ohko / 16 * 100).toFixed(1)}%)</b>`;
    else { let n = 2; while (n < 8 && hi * n < r.hp) n++; ko = hi * n >= r.hp ? (lo * n >= r.hp ? `<b>Guaranteed ${n}-hit KO</b>` : `<b>Possible ${n}-hit KO</b> (guaranteed in ${Math.ceil(r.hp / lo)})`) : 'Needs more than 8 hits'; }
  }
  return `<div class="cres"><div class="big">${lo} – ${hi} <span class="muted">damage</span></div><div class="big2">${pct(lo)}% – ${pct(hi)}% of ${r.Dm.name}'s ${r.hp} HP</div>
    <div>${esc(effTxt)}${r.stab ? ' · STAB' : ''}${CS.crit ? ' · critical hit' : ''}</div><div style="margin-top:6px">${ko}</div>
    <div class="muted" style="margin-top:8px;font-size:12.5px">Attack ${r.a} against ${r.phys ? 'Defense' : 'Sp. Def'} ${r.d} · move power ${r.pow} · ${esc(typeNames[CS.type >= 0 ? CS.type : (moveById[CS.move] || { type: 0 }).type])} ${r.phys ? 'physical' : 'special'}${r.notes.length ? ' · ' + esc(r.notes.join(', ')) : ''}</div></div>`;
}
// the calculator's boss list: the 13 leaders / Elite Four / Steven (Normal + Hard teams), then every other trainer (their Hard team only; 16 Dec 2026)
let bossAll = null;
function bossOptions() {
  const B = D.bosses; if (!B) return [];
  if (!bossAll) {
    bossAll = B.trainers.slice(); B.trainers.forEach((t, i) => { t._bi = i; });
    (B.others || []).forEach(t => { t._bi = bossAll.length; t.hardOnly = true; t.label = (t.name ? t.name + ' (' + t.cls + ')' : t.cls) + ' · Lv. ' + topLv(t); bossAll.push(t); });
  }
  return bossAll;
}
function sideHTML(key, title) {
  const s = CS[key], isA = key === 'att';
  const opts = (list, cur) => list.map(([v, l]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${esc(l)}</option>`).join('');
  const nat = (k, label) => `<label>${label} nature <select data-s="${key}" data-f="nat.${k}"><option value="1"${s.nat[k] === 1 ? ' selected' : ''}>neutral</option><option value="1.1"${s.nat[k] === 1.1 ? ' selected' : ''}>+10%</option><option value="0.9"${s.nat[k] === 0.9 ? ' selected' : ''}>−10%</option></select></label>`;
  const bo = (k, label) => `<label>${label} stage <input class="field n" type="number" min="-6" max="6" data-s="${key}" data-f="bo.${k}" value="${s.bo[k]}"></label>`;
  const ev = (k, label) => `<label>${label} EVs <input class="field n" type="number" min="0" max="252" step="4" data-s="${key}" data-f="${k}" value="${s[k]}"></label>`;
  const m = byId[s.mon];
  return `<div class="card calc-side"><h2>${title}</h2>
    <label>Pokémon <input class="field" list="dlMons" data-s="${key}" data-f="mon" data-name="1" value="${esc(m ? m.name : '')}" placeholder="type a name" size="22"></label>
    ${m ? `<div class="calc-who">${spr(m, 1)} ${typesB(m)} <span class="muted">base ${m.stats.join(' / ')}</span></div>` : ''}
    <div class="calc-grid"><label>Level <input class="field n" type="number" min="1" max="100" data-s="${key}" data-f="lv" value="${s.lv}"></label><label>IVs (all) <input class="field n" type="number" min="0" max="31" data-s="${key}" data-f="iv" value="${s.iv}"></label>
      ${ev('hp', 'HP')}${isA ? ev('atk', 'Atk') + ev('spa', 'SpA') : ev('def', 'Def') + ev('spd', 'SpD')}
      ${isA ? nat('atk', 'Atk') + nat('spa', 'SpA') + bo('atk', 'Atk') + bo('spa', 'SpA') : nat('def', 'Def') + nat('spd', 'SpD') + bo('def', 'Def') + bo('spd', 'SpD')}</div>
    <label>Held item <select data-s="${key}" data-f="item">${opts(CITEMS, s.item)}</select></label>
    <label>Ability <select data-s="${key}" data-f="ab">${opts(isA ? CAB_ATT : CAB_DEF, s.ab)}</select></label>
    <label class="chk"><input type="checkbox" data-s="${key}" data-f="status"${s.status ? ' checked' : ''}> ${isA ? 'Burned (or other status, for Guts)' : 'Has a status condition (for Marvel Scale)'}</label>
    ${isA ? '' : `<label class="chk"><input type="checkbox" data-s="${key}" data-f="full"${s.full ? ' checked' : ''}> At full HP (for Multiscale)</label>`}
    <div class="calc-boss"><span class="muted">Load a boss Pokémon:</span> <select class="bsT" data-k="${key}">${bossOptions().map((b, i) => `<option value="${i}">${esc(b.label || b.name)}</option>`).join('')}</select>
      <select class="bsH" data-k="${key}"><option value="0">Normal team</option><option value="1">Hard team</option></select><select class="bsP" data-k="${key}"></select><button class="chip bsGo" data-k="${key}">Load</button></div></div>`;
}
function loadBoss(key, bi, hard, pi) {
  const B = bossOptions()[bi]; if (!B) return;
  const team = hard && B.hard ? B.hard : B.team, x = team[pi]; if (!x) return;
  const s = CS[key]; const m = byId[x.m]; if (!m) return;
  Object.assign(s, newSide(), { mon: x.m, lv: x.lv, iv: 31 });
  const it = x.item ? itemById[x.item] : null; s.item = it ? (CITEM_BY_NAME[it.name] || '') : '';
  if (x.ab) { const a = abil(m); const slot = x.ab >> 4; const id = slot === 3 ? a.h : slot === 2 ? (a.n[1] != null ? a.n[1] : a.n[0]) : a.n[0]; const an = id != null && abById[id] ? abById[id].name : ''; s.ab = CAB_BY_NAME[an] || ''; if (key === 'att' && !(CAB_ATT.some(c => c[0] === s.ab))) s.ab = ''; if (key === 'def' && !(CAB_DEF.some(c => c[0] === s.ab))) s.ab = ''; }
  s.boss = { bi, hard: !!hard, pi };
}
function pageCalc() {
  title('Damage calculator');
  if (calcPre) { loadBoss(calcPre.k, calcPre.bi, calcPre.hard, calcPre.pi); calcPre = null; saveCalc(); }
  const moveOpts = MOVES.filter(x => x.cat !== 0).sort((a, b) => a._n < b._n ? -1 : 1);
  const draw = () => {
    const mv = moveById[CS.move];
    const attMoves = CS.att.boss ? (() => { const B = bossOptions()[CS.att.boss.bi]; const team = CS.att.boss.hard && B.hard ? B.hard : B.team; const x = team[CS.att.boss.pi]; return x ? x.moves.map(id => moveById[id]).filter(Boolean) : []; })() : [];
    app.innerHTML = `<div class="page-head"><h1>Damage calculator</h1><span class="badge qbuilt">Gen 6 formula</span></div>
    <div class="hero-intro">Works out how much damage one move does, for planning against the bosses (use “Load a boss Pokémon” on either side, or the Calc links on the Hard Mode Trainers tab). Trainer Pokémon have no EVs; the 31 IVs are what Harder trainers gives. <b>Not simulated:</b> the mod’s custom abilities, field effects other than weather and a screen, and abilities not in the lists. Check those by hand.</div>
    <datalist id="dlMons">${MONS.map(m => `<option value="${esc(m.name)}">`).join('')}</datalist>
    <datalist id="dlMoves">${moveOpts.map(x => `<option value="${esc(x.name)}">`).join('')}</datalist>
    <div class="calc-wrap">${sideHTML('att', 'Attacker')}${sideHTML('def', 'Defender')}</div>
    <div class="card"><h2>Move</h2>
      <div class="calc-grid"><label>Move <input class="field" list="dlMoves" id="cMove" value="${esc(mv ? mv.name : '')}" placeholder="type a move" size="20"></label>
        <label>Power <input class="field n" type="number" min="0" max="300" id="cPow" value="${CS.pow}"></label>
        <label>Type <select id="cType">${typeNames.map((t, i) => `<option value="${i}"${i === (CS.type >= 0 ? CS.type : (mv ? mv.type : 0)) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
        <label>Kind <select id="cCat"><option value="1"${+CS.cat === 1 ? ' selected' : ''}>Physical</option><option value="2"${+CS.cat === 2 ? ' selected' : ''}>Special</option></select></label>
        <label>Hits <input class="field n" type="number" min="1" max="10" id="cHits" value="${CS.hits}"></label>
        <label>Weather <select id="cWeather"><option value="">None</option><option value="sun"${CS.weather === 'sun' ? ' selected' : ''}>Sun</option><option value="rain"${CS.weather === 'rain' ? ' selected' : ''}>Rain</option></select></label>
        <label class="chk"><input type="checkbox" id="cCrit"${CS.crit ? ' checked' : ''}> Critical hit</label><label class="chk"><input type="checkbox" id="cScreen"${CS.screen ? ' checked' : ''}> Reflect / Light Screen up</label></div>
      ${attMoves.length ? `<div class="calc-boss"><span class="muted">${esc(byId[CS.att.mon].name)}’s moves:</span> ${attMoves.map(x => `<button class="chip bmv t${x.type}" data-mv="${x.id}">${esc(x.name)}</button>`).join(' ')}</div>` : ''}</div>
    <div class="card" id="cOut" style="margin-top:16px"><h2>Result</h2><div id="cRes"></div></div>`;
    // boss pickers
    $$('.bsT').forEach(sel => { const k = sel.dataset.k; const fill = () => { const hs = $(`.bsH[data-k="${k}"]`), B = bossOptions()[+sel.value]; if (B && B.hardOnly) { hs.value = '1'; hs.disabled = true; } else hs.disabled = false; const hard = hs.value === '1'; const team = B ? (hard && B.hard ? B.hard : B.team) : []; $(`.bsP[data-k="${k}"]`).innerHTML = team.map((x, i) => `<option value="${i}">${esc((byId[x.m] || { name: '?' }).name)} L${x.lv}</option>`).join(''); }; sel.onchange = fill; $(`.bsH[data-k="${k}"]`).onchange = fill; const b = CS[k].boss; if (b) { sel.value = b.bi; $(`.bsH[data-k="${k}"]`).value = b.hard ? '1' : '0'; } fill(); if (b) $(`.bsP[data-k="${k}"]`).value = b.pi; });
    $$('.bsGo').forEach(btn => btn.onclick = () => { const k = btn.dataset.k; loadBoss(k, +$(`.bsT[data-k="${k}"]`).value, $(`.bsH[data-k="${k}"]`).value === '1', +$(`.bsP[data-k="${k}"]`).value); saveCalc(); draw(); });
    $$('[data-mv]').forEach(b => b.onclick = () => { setMove(+b.dataset.mv); saveCalc(); draw(); });
    const result = () => { $('#cRes').innerHTML = calcHTML(calcOne()); };
    const setByPath = (obj, path, v) => { const p = path.split('.'); let o = obj; while (p.length > 1) o = o[p.shift()]; o[p[0]] = v; };
    app.oninput = app.onchange = e => {
      const el = e.target;
      if (el.dataset.s) {
        const key = el.dataset.s, f = el.dataset.f;
        if (el.dataset.name) { const q = norm(el.value); const m = MONS.find(x => x._n === q) || null; if (!m) return; CS[key].mon = m.id; delete CS[key].boss; saveCalc(); if (e.type === 'change') draw(); else result(); return; }
        let v = el.type === 'checkbox' ? el.checked : el.tagName === 'SELECT' && /nat\./.test(f) ? +el.value : (el.type === 'number' ? +el.value : el.value);
        setByPath(CS[key], f, v); saveCalc(); result(); return;
      }
      if (el.id === 'cMove') { const q = norm(el.value); const x = MOVES.find(y => y._n === q); if (x && e.type === 'change') { setMove(x.id); saveCalc(); draw(); } return; }
      if (el.id === 'cPow') CS.pow = +el.value; else if (el.id === 'cType') CS.type = +el.value; else if (el.id === 'cCat') CS.cat = +el.value;
      else if (el.id === 'cHits') CS.hits = +el.value; else if (el.id === 'cWeather') CS.weather = el.value;
      else if (el.id === 'cCrit') CS.crit = el.checked; else if (el.id === 'cScreen') CS.screen = el.checked; else return;
      saveCalc(); result();
    };
    result();
  };
  function setMove(id) { const x = moveById[id]; if (!x) return; CS.move = id; CS.pow = x.pow > 1 ? x.pow : 0; CS.type = x.type; CS.cat = x.cat === 0 ? 1 : x.cat; }
  draw();
}

/* ---------------------------------------------------------------- shops, bosses, battle rules */
const SHOPS = D.shops || [];
const shopById = {}; SHOPS.forEach(s => { shopById[s.id] = s; });
/* the ways to get an item (16 Dec 2026: 'make it more obvious where things are'): a counter that asks a menu after Buy (the TM menu, the held items menu)
   is the best place, with the answer to give; the counters that sell the same list directly come after */
function shopWays(id) {
  const ways = [], seen = new Set();
  const marts = SHOPS.filter(s => s.badges != null && s.items.includes(id));
  if (marts.length) { const from = Math.min(...marts.map(s => s.badges)); ways.push({ id: marts[0].id, text: from === 0 ? 'Every Poké Mart' : `Poké Marts, from ${from} badge${from === 1 ? '' : 's'}`, link: '#w-' + marts[0].id }); }
  SHOPS.filter(s => s.badges == null && s.items.includes(id)).forEach(s => {
    const hosts = SHOPS.filter(h => h.menu && h.menu.some(r => r.id === s.id));
    hosts.forEach(h => {
      if (seen.has(h.id + '/' + s.id)) return; seen.add(h.id + '/' + s.id);
      const row = h.menu.find(r => r.id === s.id);
      ways.push({ id: h.id, hub: true, text: `${h.where}: choose Buy, then “${row.label}”`, link: '#w-' + h.id });
    });
    if (!seen.has('d' + s.id) && !(s.menu && hosts.some(h => h.id === s.id))) { seen.add('d' + s.id); ways.push({ id: s.id, text: s.where || s.name, link: '#w-' + s.id, direct: !!hosts.length }); }
  });
  return ways;
}
function soldAt(id) { return shopWays(id); }
function soldHTML(it) {
  const at = shopWays(it.id);
  const m = it.mega ? byId[it.mega] : null;
  const other = m && m.where && m.where.length ? m.where : [];
  const heldHTML = heldByHTML(it);
  if (!at.length && !other.length && heldHTML) return `<div class="card" style="margin-top:16px"><h2>Where to get it</h2><div class="muted">Not sold in any shop.</div>${heldHTML}</div>`;
  if (!at.length && !other.length) return `<div class="card" style="margin-top:16px"><h2>Where to get it</h2><div class="muted">Not sold in any shop.${it.custom ? ' No fixed place is set for this Mega Stone in the project.' : ' It is found, given or held by a Pokémon in the game.'}</div></div>`;
  const price = it.price ? ` for <b>₽${fmt(it.price)}</b>` : '';
  const lines = at.map((w, k) => `<li class="way${k === 0 ? ' best' : ''}"><a href="${w.link}">${esc(w.text)}</a>${w.direct ? ' <span class="muted">(also sold at its own counter)</span>' : ''}</li>`);
  return `<div class="card" style="margin-top:16px"><h2>Where to get it</h2>
    ${at.length ? `<div class="muted" style="margin-bottom:6px">Sold${price} (read from the game's shop lists; click a place to see the whole shop):</div><ul class="plain ways">${lines.join('')}</ul>` : ''}
    ${other.length ? `<div class="muted" style="margin:8px 0 6px">Also:</div><ul class="plain">${other.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}${heldByHTML(it)}</div>`;
}
const SHOP_GROUPS = ['Lilycove City', 'Poké Marts', 'Rustboro City', 'Slateport City', 'Mauville City', 'Verdanturf Town', 'Lavaridge Town', 'Other counters', 'Specialty shop'];
function pageShops(focus) {
  title('Shops');
  let prev = [];
  const card = s => {
    let items = s.items, note = '';
    if (s.badges != null && s.badges > 0) { items = s.items.filter(i => !prev.includes(i)); note = `<span class="muted"> · everything in the list before it, plus:</span>`; }
    if (s.badges != null) prev = s.items;
    const hosts = SHOPS.filter(h => h.menu && h.menu.some(r => r.id === s.id) && h.id !== s.id);
    const menu = s.menu ? `<div class="shopmenu"><b>After you choose Buy, the clerk asks which list:</b><ol>${s.menu.map(r => { const t = shopById[r.id]; return `<li><a href="#w-${r.id}">${esc(r.label)}</a>${t && t.items ? ` <small class="muted">${t.items.length} items</small>` : ''}</li>`; }).join('')}</ol><small class="muted">Pressing B opens this counter's own list.</small></div>` : '';
    const via = hosts.length ? `<div class="shopvia">${hosts.map(h => { const r = h.menu.find(r => r.id === s.id); return `Also on the menu of <a href="#w-${h.id}">${esc(h.where)}</a> (“${esc(r.label)}”).`; }).join(' ')}</div>` : '';
    const where = s.badges == null ? `<div class="shopwhere">📍 ${esc(s.where || s.name)}</div>` : '';
    return `<div class="card shop${focus === s.id ? ' hl' : ''}" id="shop-${s.id}"><h3>${esc(s.name)} <span class="muted" style="font-weight:400">· ${s.items.length} items</span>${note}${s.menu ? ' <span class="badge new">menu</span>' : ''}</h3>
      ${where}${menu}${via}
      ${items.length ? `<div class="shopitems">${items.map(id => { const it = itemById[id]; return it ? `<a class="sitem" href="#i-${id}">${ico(it)}<span>${esc(it.name)}</span><small>${it.price ? '₽' + fmt(it.price) : ''}</small></a>` : ''; }).join('')}</div>` : '<div class="muted">Nothing new.</div>'}</div>`;
  };
  const groups = {};
  SHOPS.forEach(s => { const g = s.group || 'Specialty shop'; (groups[g] = groups[g] || []).push(s); });
  const order = SHOP_GROUPS.filter(g => groups[g]).concat(Object.keys(groups).filter(g => !SHOP_GROUPS.includes(g)));
  const html = order.map(g => `<h2 class="shopgroup" id="grp-${esc(g.replace(/\W+/g, '-'))}">${esc(g)}</h2>${groups[g].map(card).join('')}`).join('');
  // the guide: where to go for what (only what this build has)
  const guide = [];
  const tmHost = SHOPS.find(s => s.menu && s.menu.some(r => (shopById[r.id] || {}).tm));
  if (tmHost) guide.push([`All the TMs (TM1 - TM${Math.max(...SHOPS.filter(s => s.tm).map(s => s.tm[1]))})`, tmHost.id, `${tmHost.where}: Buy, then pick the page`]);
  const heldHost = SHOPS.find(s => s.menu && s.id === 23);
  if (heldHost) guide.push(['Competitive held items (Choice items, Assault Vest, Focus Sash, Memories ...)', 23, `${heldHost.where}: Buy, then “Competitive held items”`]);
  if (shopById[21]) guide.push(['X items, seeds, Booster Energy and other battle items', 21, (shopById[21].where || '') + (heldHost ? ' (or from the menu at the 4F right counter)' : '')]);
  if (shopById[22]) guide.push(['Power items, weather rocks, stat berries', 22, (shopById[22].where || '') + (tmHost ? ': Buy, then “Training items, berries” (or press B)' : '')]);
  if (shopById[20]) guide.push(['Vitamins and evolution items', 20, shopById[20].where || '']);
  if (shopById[0]) guide.push(['Poké Balls, Potions, Repels, Revives', 0, 'any Poké Mart (more as you earn badges)']);
  const guideHTML = guide.length ? `<div class="card shopguide"><h2>Where do I go for ...?</h2><ul class="plain">${guide.map(g => `<li><b>${esc(g[0])}</b><br><a href="#w-${g[1]}">${esc(g[2])}</a></li>`).join('')}</ul></div>` : '';
  app.innerHTML = `<div class="page-head"><h1>Shops</h1><span class="count">${SHOPS.length} shop lists</span><a href="#items" style="margin-left:auto">← All items</a></div>
  <div class="hero-intro">What every shop in the game sells, read from the game’s own shop lists. The Poké Marts change with your badge count. The Lilycove Department Store is the hub for the mod’s items: its 4th floor counters ask a menu after “Buy” (all TMs on six pages, three held-items lists). Click any item to see exactly where to buy it. The in-game randomizer does not change shops.</div>
  ${guideHTML}
  <div class="filters"><input class="field" id="sText" placeholder="Find an item in the shops" size="28"></div><div id="shopList" class="shopgrid">${html}</div>`;
  $('#sText').oninput = e => {
    const tx = norm(e.target.value);
    $$('#shopList .card').forEach(c => { let any = false; $$('.sitem', c).forEach(a => { const ok = !tx || norm(a.textContent).includes(tx); a.style.display = ok ? '' : 'none'; if (ok) any = true; }); c.style.display = any || !tx ? '' : 'none'; });
    $$('#shopList .shopgroup').forEach(h => { let n = h.nextElementSibling, shown = false; while (n && !n.classList.contains('shopgroup')) { if (n.style.display !== 'none') shown = true; n = n.nextElementSibling; } h.style.display = shown || !tx ? '' : 'none'; });
  };
  if (focus != null) { const el = $('#shop-' + focus); if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); }
}
const BS = { hard: true, sec: 'leaders', q: '', cls: '', shown: 60 };
function pageLeaders(host) {
  const B = D.bosses;
  const leader = B.trainers.find(b => b.step === 'Badge ' + B.megaBadge);
  const monCell = (x, bi, pi, hardMode, noCalc) => {
    const m = byId[x.m]; if (!m) return '';
    const it = x.item ? itemById[x.item] : null;
    const mega = x.mega ? byId[x.mega] : (it && it.mega ? byId[it.mega] : null);
    let abTxt = '';
    if (x.ab) { const a = abil(m); const slot = x.ab >> 4; const id = slot === 3 ? a.h : slot === 2 ? (a.n[1] != null ? a.n[1] : a.n[0]) : a.n[0]; if (id != null && abById[id]) abTxt = `<div class="bab">Ability: ${abLink(id, '')}</div>`; }
    return `<div class="bmon${mega ? ' ace' : ''}"><a class="bhead" href="#p-${m.id}">${spr(m, 1)}<span><b>${esc(m.name)}</b><small>Lv. ${x.lv}</small></span></a>
      ${typesB(m)}
      ${abTxt}
      ${it ? `<div class="bitem"><a href="#i-${it.id}">${ico(it)} ${esc(it.name)}</a></div>` : ''}
      ${mega ? `<div class="bmega">Mega Evolves into <a href="#p-${mega.id}">${esc(mega.name)}</a></div>` : ''}
      ${noCalc ? '' : `<div class="bcalc"><a href="#calc" data-calc="def|${bi}|${hardMode ? 1 : 0}|${pi}">Damage on it</a> · <a href="#calc" data-calc="att|${bi}|${hardMode ? 1 : 0}|${pi}">Its damage</a></div>`}
      <div class="bmoves">${x.moves.map(id => { const mv = moveById[id]; return mv ? `<a href="#m-${id}" class="bmv t${mv.type}">${esc(mv.name)}</a>` : ''; }).join('')}</div></div>`;
  };
  const hardOn = BS.hard && B.trainers.some(b => b.hard);
  // 17 Dec 2026 (user): the gym trainers (hard-teams.json 'gym') sit under their leader's card, with the same Normal / Hard switch
  bossOptions();
  const G = (B.others || []).filter(t => t.mode === 'gym');
  const gymHTML = b => {
    const L = G.filter(t => t.gym === b.name).sort((x, y) => topLv(x) - topLv(y) || x.id - y.id);
    if (!L.length) return '';
    return `<div class="gymtrainers" style="margin:-6px 0 18px 18px"><h3 style="margin:6px 0 8px">${esc(b.name)}’s gym trainers <span class="muted" style="font-weight:400">· ${L.length}</span></h3>${L.map(t => {
      const team = hardOn || !(t.normal && t.normal.length) ? t.team : t.normal;
      return `<div class="card boss"><div class="bosshead"><h3 style="margin:0">${esc(t.name ? t.cls + ' ' + t.name : t.cls)}</h3><span class="muted">${esc(b.where)} · ${lvRange(team)}</span></div><div class="bteam">${team.map((x, pi) => monCell(x, t._bi, pi, hardOn, !hardOn)).join('')}</div></div>`;
    }).join('')}</div>`;
  };
  host.innerHTML = `<div class="page-head"><h2 style="margin:0">Gym Leaders &amp; Trainers</h2><span class="count">${B.trainers.length} bosses · ${G.length} gym trainers</span></div>
  <div class="seg tog" id="bossMode" style="margin-bottom:12px"><button data-h="0" class="${hardOn ? '' : 'on'}">Normal teams</button><button data-h="1" class="${hardOn ? 'on' : ''}">Hard teams (Harder trainers ON)</button></div>
  <div class="hero-intro">${hardOn
    ? 'Hard mode: switch <b>Harder trainers</b> on at the Littleroot person. The eight gym leaders, the Elite Four and Steven then field these teams: Pokémon of the leader’s type (many from Gen 7–9), the plain game’s levels, a competitive item and a competitive set of four moves and an ability on every Pokémon, and a Mega ace. Every trainer in the game also gets perfect (31) IVs and the best battle AI, and so do your own Pokémon. Each gym’s trainers are listed under their leader: every one of their Pokémon is of the gym’s type.'
    : 'Normal mode (Harder trainers off): the plain game’s own teams for the eight gym leaders, the Elite Four and Steven, with no held items, plus the mod’s Mega ace: a Pokémon of the team that holds the Mega Stone, or the Mega added as the last Pokémon. Roxanne and Brawly have no Mega. Steven keeps his own Metagross and Metagrossite. Each gym’s trainers are listed under their leader: the plain game’s teams, except that the few Pokémon that were not of the gym’s type are swapped for one that is (Lavaridge’s Ninja Boys, Battle Girl and Ace Trainer, Mauville’s Battle Girl).'}</div>
  <div class="note" style="margin:0 0 14px"><b>Preparing for the Elite Four and Steven?</b> See the <a href="#locations">Locations</a> tab for where every Pokémon can be caught, and watch the level caps below if you play with the Level Cap option.${hardOn ? '' : ' Switch to the Hard teams above to see what Harder trainers adds.'}</div>
  <div class="card" style="margin-bottom:16px"><h2>Story and level caps</h2>
    <div class="muted" style="margin-bottom:8px">Mega Evolution switches on when you beat ${leader ? esc(leader.name) : 'the leader of badge ' + B.megaBadge} (badge ${B.megaBadge})${B.bracelet ? ', who also gives the Mega Bracelet' : ''}. Steven gives ${B.steven === 'random' ? 'a random non-legendary Mega Stone' : 'a Mega Stone'}. With the Level Cap option on, no Exp. or Rare Candy goes past the next boss’s top level:</div>
    <div class="caps">${B.trainers.map(b => `<a href="#bosses" data-go="b-${slugName(b.name)}" class="cap"><b>${b.cap}</b><span>${esc(b.name)}</span><small>${esc(b.step)}</small></a>`).join('')}</div></div>
  ${B.trainers.map((b, bi) => `<div class="card boss" id="b-${slugName(b.name)}"><div class="bosshead"><h2>${esc(b.name)}</h2>${typeB(typeNames.indexOf(b.type))}<span class="muted">${esc(b.step)} · ${esc(b.where)} · level cap ${b.cap}</span></div>
    <div class="bteam">${(hardOn && b.hard ? b.hard : b.team).map((x, pi) => monCell(x, bi, pi, hardOn && b.hard)).join('')}</div></div>${gymHTML(b)}`).join('')}
  <div class="stat-note">${hardOn ? 'Hard teams: the items, moves and abilities are chosen for each Pokémon (an ability is shown only where the team sets one). Abilities shown are the Pokémon’s own; a Mega gets its Mega ability when it Mega Evolves.' : 'Normal teams: the moves are the plain game’s own, the Mega ace uses its default level-up moves.'}</div>`;
  $('#bossMode').onclick = e => { const bt = e.target.closest('button'); if (!bt) return; BS.hard = bt.dataset.h === '1'; pageBosses(); };
  $$('.cap', app).length; $$('.cap').forEach(a => { a.onclick = e => { e.preventDefault(); const el = document.getElementById(a.dataset.go); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }; });
}
/* Hard Mode Trainers (16 Dec 2026): the leaders / Elite Four / Steven above, then the rival, the story bosses and every other trainer's Hard team (hard-teams.json) */
const topLv = t => Math.max(...t.team.map(x => x.lv));
const byStory = (a, b) => topLv(a) - topLv(b) || a.id - b.id;
function lvRange(team) { const l = team.map(x => x.lv); const a = Math.min(...l), b = Math.max(...l); return a === b ? 'Lv. ' + a : 'Lv. ' + a + '–' + b; }
function trainerMon(x, bi, pi) {
  const m = byId[x.m]; if (!m) return '';
  const it = x.item ? itemById[x.item] : null;
  const mega = x.mega ? byId[x.mega] : (it && it.mega ? byId[it.mega] : null);
  let abTxt = '';
  if (x.ab) { const a = abil(m); const slot = x.ab >> 4; const id = slot === 3 ? a.h : slot === 2 ? (a.n[1] != null ? a.n[1] : a.n[0]) : a.n[0]; if (id != null && abById[id]) abTxt = `<div class="bab">Ability: ${abLink(id, '')}</div>`; }
  return `<div class="bmon${mega ? ' ace' : ''}"><a class="bhead" href="#p-${m.id}">${spr(m, 1)}<span><b>${esc(m.name)}</b><small>Lv. ${x.lv}</small></span></a>
    ${typesB(m)}${abTxt}
    ${it ? `<div class="bitem"><a href="#i-${it.id}">${ico(it)} ${esc(it.name)}</a></div>` : ''}
    ${mega ? `<div class="bmega">Mega Evolves into <a href="#p-${mega.id}">${esc(mega.name)}</a></div>` : ''}
    <div class="bcalc"><a href="#calc" data-calc="def|${bi}|1|${pi}">Damage on it</a> · <a href="#calc" data-calc="att|${bi}|1|${pi}">Its damage</a></div>
    <div class="bmoves">${x.moves.map(id => { const mv = moveById[id]; return mv ? `<a href="#m-${id}" class="bmv t${mv.type}">${esc(mv.name)}</a>` : ''; }).join('')}</div></div>`;
}
function trainerCard(t, head, sub) {
  bossOptions();
  return `<div class="card boss"><div class="bosshead"><h2>${esc(head)}</h2><span class="muted">${esc(sub)} · ${lvRange(t.team)}</span></div><div class="bteam">${t.team.map((x, pi) => trainerMon(x, t._bi, pi)).join('')}</div></div>`;
}
function pageRival(host, O) {
  const R = O.filter(t => t.mode === 'rival');
  const fights = {};
  R.forEach(t => { const last = t.team[t.team.length - 1]; (fights[last.lv] = fights[last.lv] || {})[last.m] = t; });
  const lvls = Object.keys(fights).map(Number).sort((a, b) => a - b);
  host.innerHTML += `<div class="hero-intro">Your rival (Brendan or May, the same team for both) fights you ${lvls.length} times. With Harder trainers on, every fight after the first is at the level cap of the gym it comes before (the first fight stays level 5), and has one more Pokémon than the plain game (up to 6), a full set and item on each, and the same best battle AI as the gym leaders and the Elite Four. His starter comes last; from fight 4 on (after the 4th gym) it holds its Mega Stone and Mega Evolves. Which starter he has depends on the one you picked.</div>` +
    lvls.map((lv, i) => `<h2 class="sec-h" style="margin:18px 0 8px">Rival fight ${i + 1} <span class="muted" style="font-weight:400">· his starter is level ${lv}</span></h2>` +
      Object.values(fights[lv]).map(t => { const last = byId[t.team[t.team.length - 1].m]; return trainerCard(t, 'If his starter is ' + (last ? last.name : '?'), 'Brendan / May'); }).join('')).join('');
}
function pageStory(host, O) {
  const S = O.filter(t => t.mode === 'boss').sort(byStory);
  host.innerHTML += `<div class="hero-intro">In story order (lowest level first). The story bosses outside the eight gyms: Team Aqua and Team Magma’s leaders and admins, Wally, Zinnia, Wallace, Steven’s other fights and the Elite Four rematches. Each has a full set and item on every Pokémon. A Pokémon holding a Mega Stone keeps its species.</div>` +
    S.map(t => trainerCard(t, t.name || t.cls, t.cls)).join('');
}
function pageOthers(host, O) {
  const A = O.filter(t => t.mode === 'normal').sort(byStory);
  const classes = [...new Set(A.map(t => t.cls))].sort();
  const match = t => (!BS.cls || t.cls === BS.cls) && (!BS.q || norm((t.name || '') + ' ' + t.cls + ' ' + t.team.map(x => (byId[x.m] || {}).name || '').join(' ')).includes(norm(BS.q)));
  const list = A.filter(match);
  host.innerHTML += `<div class="hero-intro">Every other trainer in the game (${A.length}), as they fight with Harder trainers on: the same number of Pokémon as the plain game, levels raised so the team’s top Pokémon is at the level cap of the gym it comes before (14, 16, 21, 28, 30, 35, 45 ...; the post-game trainers keep their levels), a type theme close to the original, many Gen 7–9 Pokémon, a built set of moves, and items from the mid game on. They are listed in story order: lowest level first, so the first routes come first and the post-game trainers come last (the game files do not say where each trainer stands, so the level is what puts them in order).</div>
    <div class="filters"><input class="field" id="tText" placeholder="Find a trainer, class or Pokémon" size="30" value="${esc(BS.q)}">
    <select class="field" id="tCls"><option value="">All classes</option>${classes.map(c => `<option${c === BS.cls ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select><span class="count">${list.length} trainers</span></div>
    <div id="tList">${list.slice(0, BS.shown).map(t => trainerCard(t, t.name || t.cls, t.cls)).join('')}</div>
    ${list.length > BS.shown ? `<button class="btn" id="tMore" style="margin:14px 0">Show more (${list.length - BS.shown} left)</button>` : ''}`;
  $('#tText').oninput = e => { BS.q = e.target.value; BS.shown = 60; pageBosses(); const el = $('#tText'); el.focus(); el.setSelectionRange(el.value.length, el.value.length); };
  $('#tCls').onchange = e => { BS.cls = e.target.value; BS.shown = 60; pageBosses(); };
  const more = $('#tMore'); if (more) more.onclick = () => { BS.shown += 100; pageBosses(); };
}
function pageBosses() {
  title('Hard Mode Trainers');
  const B = D.bosses;
  if (!B) { app.innerHTML = '<div class="empty">No boss data.</div>'; return; }
  const O = B.others || [];
  const secs = [['leaders', 'Gym Leaders & Trainers'], ['rival', 'Rival'], ['story', 'Story bosses'], ['others', 'All other trainers']].filter(s => s[0] === 'leaders' || O.length);
  app.innerHTML = `<div class="page-head"><h1>Hard Mode Trainers</h1><span class="count">${B.trainers.length + O.length} trainers</span></div>
    <div class="hero-intro">Switch <b>Harder trainers</b> on at the Littleroot person and every trainer in the game fights with the best battle AI, perfect (31) IVs and a redesigned team (many Gen 7–9 Pokémon, built moves, items). Pick a group below. These teams only apply to a game that is not randomized (and with the in-game randomizer’s Trainer Pokémon part off).</div>
    <div class="seg tog" id="bossSec" style="margin-bottom:14px">${secs.map(s => `<button data-s="${s[0]}" class="${BS.sec === s[0] ? 'on' : ''}">${s[1]}</button>`).join('')}</div><div id="bossHost"></div>`;
  $('#bossSec').onclick = e => { const bt = e.target.closest('button'); if (!bt) return; BS.sec = bt.dataset.s; pageBosses(); };
  const host = $('#bossHost');
  if (BS.sec === 'rival' && O.length) pageRival(host, O);
  else if (BS.sec === 'story' && O.length) pageStory(host, O);
  else if (BS.sec === 'others' && O.length) pageOthers(host, O);
  else pageLeaders(host);
}
const slugName = s => norm(s).replace(/ /g, '-');
function fmtVal(label, v) {
  if (label === 'type') return typeNames[v] || v;
  if (label === 'category') return CATNAME[v] || v;
  return v;
}
function pageRules() {
  title('Battle rules');
  const R = D.rules; if (!R) { app.innerHTML = '<div class="empty">No rules data.</div>'; return; }
  const mc = (R.moveChanges || []).filter(([id]) => moveById[id]).sort((a, b) => moveById[a[0]]._n < moveById[b[0]]._n ? -1 : 1);
  app.innerHTML = `<div class="page-head"><h1>Battle rules</h1><span class="badge qbuilt">built · awaiting game test</span></div>
  <div class="hero-intro">${esc(R.intro)}</div>
  <div class="card"><h2>Status conditions</h2><table class="mtab rules"><thead><tr><th class="l">Condition</th><th class="l">Original ORAS</th><th class="l">This game</th><th class="l">Note</th></tr></thead><tbody>
    ${R.status.map(r => `<tr><td class="mvn">${esc(r[0])}</td><td>${esc(r[1])}</td><td>${esc(r[2])}</td><td class="muted">${esc(r[3])}</td></tr>`).join('')}</tbody></table></div>
  <div class="card" style="margin-top:16px"><h2>Power Points</h2><p>${esc(R.pp)}</p></div>
  <div class="card" style="margin-top:16px"><h2>Moves that differ from the original game</h2>
    <div class="muted" style="margin-bottom:8px">Read from the game files: every Hoenn-era move whose numbers differ from the unmodified Omega Ruby / Alpha Sapphire (${mc.length} moves; the PP of every move changes too, see above).</div>
    <div class="lsbox"><table class="mtab"><thead><tr><th class="l">Move</th><th class="l">Type</th><th class="l">Changes</th></tr></thead><tbody>
    ${mc.map(([id, ch]) => { const mv = moveById[id]; return `<tr><td class="mvn">${mvLink(mv)}</td><td>${typeSm(mv.type)}</td><td>${ch.map(([l, a, b]) => `${esc(l)}: ${esc(fmtVal(l, a))} → <b>${esc(fmtVal(l, b))}</b>`).join(' · ')}</td></tr>`; }).join('')}</tbody></table></div>
    <div class="muted" style="margin-top:12px"><b>Gen 7–9 moves</b> (no original to compare with) were set to the Champions values: ${esc(R.gen79)}</div></div>
  <div class="card" style="margin-top:16px"><h2>Abilities and other rules</h2><table class="mtab rules"><tbody>${R.other.map(r => `<tr><td class="mvn" style="width:30%">${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`).join('')}</tbody></table></div>
  <div class="card" style="margin-top:16px"><h2>Kept as it was, or left out on purpose</h2><table class="mtab rules"><tbody>${R.kept.map(r => `<tr><td class="mvn" style="width:30%">${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`).join('')}</tbody></table></div>`;
}

/* ---------------------------------------------------------------- QoL (quality-of-life changes) */
const QS = { cat: 'all', status: 'all', text: '' };
function pageQol() {
  title('QoL changes');
  const F = D.features || [];
  const cats = ['all', ...Array.from(new Set(F.map(f => f.cat)))];
  const nGame = F.filter(f => f.status === 'game').length;
  app.innerHTML = `<div class="page-head"><h1>Quality-of-life changes</h1><span class="count" id="count"></span></div>
  <div class="hero-intro">Everything the mod adds to make the game nicer to play: ${F.length} changes. Each one reuses the game’s own screens. ${nGame} have been confirmed by playing; the rest are built and checked offline and wait for an in-game test.</div>
  <div class="filters"><div class="chips" id="qCat">${cats.map(c => `<span class="chip" data-c="${esc(c)}">${c === 'all' ? 'All' : esc(c)}</span>`).join('')}</div></div>
  <div class="filters"><div class="seg" id="qStatus"><button data-s="all">Any status</button><button data-s="game">Confirmed in game</button><button data-s="built">Built, awaiting game test</button></div>
    <input class="field" id="qText" placeholder="Search the changes" size="26"></div>
  <div id="qList" class="qgrid"></div>`;
  const draw = () => {
    const tx = norm(QS.text);
    const list = F.filter(f => (QS.cat === 'all' || f.cat === QS.cat) && (QS.status === 'all' || f.status === QS.status) && (!tx || norm(f.title + ' ' + f.text + ' ' + f.how + ' ' + f.cat).includes(tx)));
    $('#count').textContent = `${list.length} of ${F.length}`;
    $('#qList').innerHTML = list.map(f => `<div class="card qcard${f.on ? '' : ' qoff'}"><div class="qhead"><h3>${esc(f.title)}</h3>
        <span class="badge ${f.status === 'game' ? 'qgame' : 'qbuilt'}">${f.status === 'game' ? 'confirmed in game' : 'built · awaiting test'}</span></div>
      <div class="qcat">${esc(f.cat)}${f.on ? '' : ' · <b>switched off in this project</b>'}</div>
      <p>${esc(f.text)}</p><div class="qhow"><b>How to use:</b> ${esc(f.how)}</div></div>`).join('') || '<div class="empty">No changes match.</div>';
    $$('#qCat .chip').forEach(c => c.classList.toggle('on', c.dataset.c === QS.cat));
    $$('#qStatus button').forEach(b => b.classList.toggle('on', b.dataset.s === QS.status));
  };
  $('#qCat').onclick = e => { const c = e.target.closest('.chip'); if (!c) return; QS.cat = c.dataset.c; draw(); };
  $('#qStatus').onclick = e => { const b = e.target.closest('button'); if (!b) return; QS.status = b.dataset.s; draw(); };
  $('#qText').value = QS.text; $('#qText').oninput = e => { QS.text = e.target.value; draw(); };
  draw();
}

/* ---------------------------------------------------------------- search */
const abIds = m => { const a = abil(m); return a.h ? [...a.n, a.h] : a.n; };
function words(s) { return s.split(' ').filter(Boolean); }
function textScore(field, t) {   // field is normalised text
  if (!field) return 0;
  if (field === t) return 100;
  if (field.startsWith(t)) return 80;
  if (field.includes(' ' + t)) return 60;
  if (field.includes(t)) return 35;
  return 0;
}
function search(q, lim) {
  const toks = words(norm(q).replace(/^#/, ''));
  const raw = q.trim();
  if (!toks.length) return { mons: [], abs: [], items: [], moves: [] };
  const num = /^#?\d{1,4}$/.test(raw) ? parseInt(raw.replace('#', ''), 10) : null;
  const mons = [];
  for (const m of MONS) {
    let total = 0, ok = true;
    for (const t of toks) {
      let s = textScore(m._n, t);
      if (!s) { for (const tn of m._t) { const x = textScore(tn, t); if (x) { s = Math.max(s, x * .45); } } }
      if (!s) { for (const id of abIds(m)) { const a = abById[id]; if (a) { const x = textScore(a._n, t); if (x) s = Math.max(s, x * .35); } } }
      if (!s && num != null && toks.length === 1) { if (m.n === num) s = 90; else if (String(m.n).startsWith(String(num)) && num > 9) s = 20; }
      if (!s && (m.kind === 'custommega') && (t === 'custom' || t === 'mega')) s = 20;
      if (!s) { ok = false; break; }
      total += s;
    }
    if (ok) mons.push([total - (KIND_ORDER[m.kind] ? .5 : 0), m]);
  }
  mons.sort((a, b) => b[0] - a[0] || a[1]._i - b[1]._i);
  const abs = [];
  for (const a of ABS) {
    let total = 0, ok = true;
    for (const t of toks) { let s = textScore(a._n, t); if (!s) s = textScore(a._d, t) * .3; if (!s) { ok = false; break; } total += s; }
    if (ok) abs.push([total, a]);
  }
  abs.sort((a, b) => b[0] - a[0] || a[1].id - b[1].id);
  const items = [];
  for (const it of ITEMS) {
    let total = 0, ok = true;
    for (const t of toks) { let s = textScore(it._n, t); if (!s) s = textScore(norm(it.cat), t) * .4; if (!s) s = textScore(it._d, t) * .25; if (!s) { ok = false; break; } total += s; }
    if (ok) { if (toks.length > 1 && norm(it.cat) === toks.join(' ')) total += 90; items.push([total, it]); }
  }
  items.sort((a, b) => b[0] - a[0] || a[1].id - b[1].id);
  const moves = [];
  for (const mv of MOVES) {
    let total = 0, ok = true;
    for (const t of toks) { let s = textScore(mv._n, t); if (!s) s = textScore(norm(typeNames[mv.type]), t) * .3; if (!s) s = textScore(mv._d, t) * .2; if (!s) { ok = false; break; } total += s; }
    if (ok) moves.push([total, mv]);
  }
  moves.sort((a, b) => b[0] - a[0] || a[1].id - b[1].id);
  return { mons: mons.map(x => x[1]), abs: abs.map(x => x[1]), items: items.map(x => x[1]), moves: moves.map(x => x[1]), lim };
}
function hl(text, q) {
  const toks = words(norm(q)); let out = esc(text);
  if (!toks.length) return out;
  // highlight on the original text, ignoring accents
  const plain = String(text);
  const n = plain.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (n.length !== plain.length) return out;
  const marks = new Array(plain.length).fill(false);
  toks.forEach(t => { let i = n.indexOf(t); while (i >= 0) { for (let k = 0; k < t.length; k++) marks[i + k] = true; i = n.indexOf(t, i + t.length); } });
  let res = '', open = false;
  for (let i = 0; i < plain.length; i++) { if (marks[i] && !open) { res += '<mark>'; open = true; } if (!marks[i] && open) { res += '</mark>'; open = false; } res += esc(plain[i]); }
  return res + (open ? '</mark>' : '');
}
const qIn = $('#q'), drop = $('#drop');
let sel = -1;
function dropHTML(q) {
  const r = search(q);
  const total = r.mons.length + r.abs.length + r.items.length + r.moves.length;
  if (!total) return `<div class="empty" style="padding:16px">Nothing found for “${esc(q)}”.</div>`;
  let h = '';
  if (r.mons.length) h += '<h4>Pokémon</h4>' + r.mons.slice(0, 6).map(m => `<a class="res" href="#p-${m.id}">${spr(m, .6)}<span>${hl(m.name, q)} <span class="dim">${dexNo(m)}</span></span><span style="margin-left:auto">${typesB(m)}</span></a>`).join('');
  if (r.abs.length) h += '<h4>Abilities</h4>' + r.abs.slice(0, 4).map(a => `<a class="res" href="#a-${a.id}"><span>${hl(a.name, q)}</span><span class="muted" style="margin-left:auto;font-size:12px;max-width:55%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">${esc(a.desc)}</span></a>`).join('');
  if (r.items.length) h += '<h4>Items</h4>' + r.items.slice(0, 4).map(i => `<a class="res" href="#i-${i.id}">${ico(i)}<span>${hl(i.name, q)}</span><span class="muted" style="margin-left:auto;font-size:12px;max-width:55%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">${esc(i.desc)}</span></a>`).join('');
  if (r.moves.length) h += '<h4>Moves</h4>' + r.moves.slice(0, 4).map(x => `<a class="res" href="#m-${x.id}"><span>${hl(x.name, q)}</span><span style="margin-left:auto">${typeB(x.type)}</span></a>`).join('');
  h += `<a class="more" href="#s-${qHash(q)}">See all ${total} results →</a>`;
  return h;
}
qIn.addEventListener('input', () => { const q = qIn.value.trim(); sel = -1; if (locHook && /^#(locations|l-)/.test(location.hash)) locHook(q); if (!q) { drop.classList.remove('open'); return; } drop.innerHTML = dropHTML(q); drop.classList.add('open'); });
qIn.addEventListener('focus', () => { if (qIn.value.trim()) { drop.innerHTML = dropHTML(qIn.value.trim()); drop.classList.add('open'); } });
qIn.addEventListener('keydown', e => {
  const items = $$('a.res, a.more', drop);
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!items.length) return; sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; items.forEach((x, i) => x.classList.toggle('sel', i === sel)); items[sel].scrollIntoView({ block: 'nearest' }); }
  else if (e.key === 'Enter') { e.preventDefault(); const q = qIn.value.trim(); if (!q) return; if (locHook && /^#(locations|l-)/.test(location.hash) && sel < 0) { locHook(q); drop.classList.remove('open'); qIn.blur(); return; } if (sel >= 0 && items[sel]) location.hash = items[sel].getAttribute('href'); else location.hash = '#s-' + qHash(q); drop.classList.remove('open'); qIn.blur(); }
  else if (e.key === 'Escape') { drop.classList.remove('open'); qIn.blur(); }
});
document.addEventListener('click', e => {
  const pc = e.target.closest('[data-pcaught]'); if (pc) { PS.caught = pc.dataset.pcaught; savePS(); }
  const ck = e.target.closest('[data-caught]'); if (ck) { e.preventDefault(); e.stopPropagation(); toggleCaught(ck.dataset.caught); return; }
  const cc = e.target.closest('[data-calc]'); if (cc) { const [k, bi, h, pi] = cc.dataset.calc.split('|'); calcPre = { k, bi: +bi, hard: h === '1', pi: +pi }; }
  const f = e.target.closest('[data-find]'); if (f) locQuery = f.dataset.find; if (!e.target.closest('.search-wrap')) drop.classList.remove('open'); else if (e.target.closest('a')) drop.classList.remove('open'); });
document.addEventListener('keydown', e => { if (e.key === '/' && document.activeElement !== qIn && !/input|select|textarea/i.test(document.activeElement.tagName)) { e.preventDefault(); qIn.focus(); qIn.select(); } });
function pageSearch(q) {
  q = q || '';
  title('Search: ' + q);
  if (qIn.value !== q) qIn.value = q;
  const r = search(q);
  const sec = (name, arr, row, lim) => arr.length ? `<div class="search-section"><h2>${name} <span class="count">${arr.length}</span></h2><div class="rows">${arr.slice(0, lim).map(row).join('')}</div>${arr.length > lim ? `<div class="loadmore"><button data-more="${name}">Show all ${arr.length}</button></div>` : ''}</div>` : '';
  const monRowS = m => `<a class="row" href="#p-${m.id}">${spr(m, .8)}<span class="grow"><b>${hl(m.name, q)}</b> <span class="dim">${dexNo(m)}</span> ${kindTag(m)}<small>${(() => { const a = abil(m); return [...a.n, a.h].filter(Boolean).map(i => abById[i] && abById[i].name).join(' · '); })()}</small></span>${typesB(m)}<span class="muted nowrap" style="width:64px;text-align:right">${m.total}</span></a>`;
  const abRowS = a => `<a class="row" href="#a-${a.id}"><span class="grow"><b>${hl(a.name, q)}</b> ${abBadge(a)}<small>${esc(a.desc)}</small></span><span class="muted nowrap">${(owners()[a.id] || []).length} Pokémon</span></a>`;
  const mvRowS = x => `<a class="row" href="#m-${x.id}"><span class="grow"><b>${hl(x.name, q)}</b> ${typeB(x.type)} ${catIcon(x.cat)}<small>${esc(x.desc)}</small></span><span class="muted nowrap">Pow ${powTxt(x)} · Acc ${accTxt(x)}</span></a>`;
  const itRowS = i => `<a class="row" href="#i-${i.id}">${ico(i)}<span class="grow"><b>${hl(i.name, q)}</b> <span class="badge ${i.custom ? 'custom' : 'oras'}">${esc(i.cat)}</span><small>${esc(i.desc)}</small></span><span class="muted nowrap">${i.price ? '₽' + fmt(i.price) : ''}</span></a>`;
  const render = lims => {
    app.innerHTML = `<div class="page-head"><h1>Search</h1><span class="count">“${esc(q)}”: ${r.mons.length} Pokémon, ${r.abs.length} abilities, ${r.items.length} items, ${r.moves.length} moves</span></div>` +
      (sec('Pokémon', r.mons, monRowS, lims.p) + sec('Moves', r.moves, mvRowS, lims.m) + sec('Abilities', r.abs, abRowS, lims.a) + sec('Items', r.items, itRowS, lims.i) || '<div class="empty">Nothing found. Try a name, a number, a type or an ability.</div>');
    $$('[data-more]', app).forEach(b => b.onclick = () => { const k = { 'Pokémon': 'p', 'Abilities': 'a', 'Items': 'i', 'Moves': 'm' }[b.dataset.more]; lims[k] = 1e9; render(lims); });
  };
  render({ p: 60, a: 40, i: 40, m: 40 });
}

/* ---------------------------------------------------------------- start */
$('#mode').value = mode;
$('#mode').onchange = e => { mode = e.target.value; store.set('dex.mode2', mode); route(); };
$('#foot').innerHTML = `<p>Mega Dex · built ${esc(D.generated)} from the mod's game files and project.json · ${fmt(MONS.length)} Pokémon · ${ABS.length} abilities · ${fmt(ITEMS.length)} items</p>
<p>Private fan reference for a personal ROM hack. Pokémon and their names are © Nintendo / Game Freak. Pictures from PKHeX's sprite set and the Mega Editor's own renders.</p>
${D.hasOrigAbilities ? '<p>Abilities shown are the normal ORAS ones. The game file this mod is built on has randomised abilities: use the “Abilities” switch at the top to see those instead.</p>' : ''}`;
route();
})();



