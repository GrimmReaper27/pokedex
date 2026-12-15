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
  const h = location.hash.replace(/^#/, '');
  let a = h, arg = '';
  const m = /^([paismx])-(.+)$/.exec(h);
  if (m) { a = { p: 'pokemon', a: 'ability', i: 'item', s: 'search', m: 'move' }[m[1]]; arg = m[2]; }
  const tab = a === 'ability' || a === 'abilities' ? 'abilities' : a === 'item' || a === 'items' ? 'items' : a === 'move' || a === 'moves' ? 'moves' : a === 'qol' ? 'qol' : a === 'bosses' ? 'bosses' : a === 'rules' ? 'rules' : a === 'shops' ? 'items' : a === 'search' ? '' : 'pokemon';
  $$('nav.tabs a').forEach(x => x.classList.toggle('on', x.dataset.tab === tab));
  $('#modeWrap').style.display = D.hasOrigAbilities ? '' : 'none';
  const key = a + '/' + arg;
  if (a === 'pokemon' && arg) pagePokemon(arg);
  else if (a === 'ability' && arg) pageAbility(+arg);
  else if (a === 'item' && arg) pageItem(+arg);
  else if (a === 'move' && arg) pageMove(+arg);
  else if (a === 'moves') pageMoves();
  else if (a === 'qol') pageQol();
  else if (a === 'bosses') pageBosses();
  else if (a === 'rules') pageRules();
  else if (a === 'shops') pageShops();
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
    <td class="who"><div class="who-in">${spr(m, .85)}<div><a class="nm" href="#p-${m.id}">${esc(m.name)}</a>${kindTag(m) ? ' ' + kindTag(m) : ''}</div></div></td>
    <td>${typesB(m)}</td><td class="ab hide-m">${abHTML}</td>
    <td class="tot c${band(m.total / 6)}">${m.total}</td>
    ${m.stats.map(v => `<td class="st hide-m"><b class="c${band(v)}">${v}</b><i class="b${band(v)}" style="width:${Math.min(100, v / 255 * 100).toFixed(0)}%"></i></td>`).join('')}</tr>`;
}
function monTile(m) {
  return `<a class="tile" href="#p-${m.id}">${spr(m, 1.15)}<div class="num">${dexNo(m)}</div><div class="nm">${esc(m.name)}</div>${typesB(m)}<div class="tt">Total ${m.total}</div></a>`;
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
  <details id="fBox"><summary>Filters</summary>
  <div class="filters"><span class="label">Types</span><div class="chips" id="fTypes">${typeNames.map((t, i) => `<span class="chip type t${i}" data-t="${i}">${esc(t)}</span>`).join('')}</div></div>
  <div class="filters"><span class="label">Generation</span><div class="chips" id="fGens">${gens.map(g => `<span class="chip" data-g="${g}">${g}</span>`).join('')}</div>
    <span class="label" style="margin-left:10px">Show</span><div class="seg" id="fSrc">
      <button data-s="all">All</button><button data-s="oras">Original</button><button data-s="import">Gen 7–9 added</button><button data-s="mega">All Megas</button><button data-s="custom">Custom Megas</button></div>
    <label class="muted nowrap"><input type="checkbox" id="fForms"> alternate forms</label></div>
  <div class="filters"><span class="label">Base stats</span><div class="rng" id="fRng">${RNG_KEYS.map(([k, l]) => `<label>${l}<input class="field" type="number" min="0" max="999" inputmode="numeric" data-k="${k}" data-i="0" placeholder="min"><input class="field" type="number" min="0" max="999" inputmode="numeric" data-k="${k}" data-i="1" placeholder="max"></label>`).join('')}</div></div>
  <div class="filters"><span class="label">Egg group</span><select class="field" id="fEgg"><option value="">- Any -</option>${D.eggGroups.map((g, i) => g ? `<option value="${i}">${esc(g)}</option>` : '').join('')}</select>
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
    $('#fEgg').value = PS.egg; $('#fSort').value = PS.sort; $('#fDir').textContent = PS.dir > 0 ? 'Ascending ▴' : 'Descending ▾';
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
  $('#fSort').onchange = e => { PS.sort = e.target.value; PS.dir = (e.target.value === 'n' || e.target.value === 'name') ? 1 : -1; update(); };
  $('#fDir').onclick = () => { PS.dir = -PS.dir; update(); };
  $('#fRng').oninput = e => { const el = e.target; if (!el.dataset.k) return; const r = PS.rng[el.dataset.k] || (PS.rng[el.dataset.k] = ['', '']); r[+el.dataset.i] = el.value; update(true); };
  $('#fReset').onclick = () => { Object.assign(PS, { types: [], gens: [], src: 'all', forms: true, text: '', ab: '', sort: 'n', dir: 1, rng: {}, egg: '' }); update(); };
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
    <div class="pn">${prev ? `<a href="#p-${prev.id}">← ${esc(prev.name)}</a>` : ''}<a href="#pokemon">All Pokémon</a>${next ? `<a href="#p-${next.id}">${esc(next.name)} →</a>` : ''}</div></div>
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
  ${(m.cosmetic || []).length ? `<div class="card" style="margin-top:16px"><h2>Cosmetic forms</h2><div class="muted">Same stats and abilities, only the look differs: ${m.cosmetic.map(esc).join(', ')}.</div></div>` : ''}
  ${learnCardHTML(m)}
  <div class="card" style="margin-top:16px"><h2>Pokédex entries</h2>${dexTexts}</div>`;
  initLearn(m);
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
function pageItems() {
  title('Items');
  const cats = ['all', ...Array.from(new Set(ITEMS.map(i => i.cat))).sort()];
  app.innerHTML = `
  <div class="page-head"><h1>Items</h1><span class="count" id="count"></span></div>
  <div class="hero-intro">Every named item in the game: ${fmt(ITEMS.length)} in total, ${fmt(ITEMS.filter(i => i.added).length)} of them added by the mod (Mega Stones, TM101–TM270, Gen 7/8/9 items).</div>
  <div class="filters"><div class="chips" id="iCat">${cats.map(c => `<span class="chip" data-c="${esc(c)}">${c === 'all' ? 'All' : esc(c)}</span>`).join('')}</div></div>
  <div class="filters"><input class="field" id="iText" placeholder="Search name or description" size="30"><label class="muted nowrap"><input type="checkbox" id="iAdded"> only items added by the mod</label></div>
  <table class="list"><thead><tr><th data-k="name">Item</th><th data-k="cat" class="hide-m">Category</th><th data-k="desc">Description</th><th data-k="price" style="text-align:right">Price</th></tr></thead><tbody id="itRows"></tbody></table><div class="sentinel" id="sent"></div>`;
  let shown = [], upto = 0;
  const more = () => { const part = shown.slice(upto, upto + 150); upto += part.length; $('#itRows').insertAdjacentHTML('beforeend', part.map(it => `<tr data-id="${it.id}"><td class="n"><div class="item-name">${ico(it)}<a href="#i-${it.id}">${esc(it.name)}</a>${it.added ? '' : ''}</div></td><td class="hide-m"><span class="badge ${it.custom ? 'custom' : 'oras'}">${esc(it.cat)}</span></td><td class="d">${esc(it.desc)}</td><td class="r">${it.price ? '₽' + fmt(it.price) : '–'}</td></tr>`).join('')); };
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
    ${it.move ? `<tr><th>Teaches</th><td>${esc(it.move)}</td></tr>` : ''}</table>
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

/* ---------------------------------------------------------------- shops, bosses, battle rules */
const SHOPS = D.shops || [];
function soldAt(id) {
  const marts = SHOPS.filter(s => s.badges != null && s.items.includes(id));
  const out = [];
  if (marts.length) { const from = Math.min(...marts.map(s => s.badges)); out.push({ name: from === 0 ? 'Every Poké Mart' : `Poké Marts, from ${from} badge${from === 1 ? '' : 's'}`, id: marts[0].id }); }
  SHOPS.filter(s => s.badges == null && s.items.includes(id)).forEach(s => out.push({ name: s.name, id: s.id }));
  return out;
}
function soldHTML(it) {
  const at = soldAt(it.id);
  const m = it.mega ? byId[it.mega] : null;
  const other = m && m.where && m.where.length ? m.where : [];
  if (!at.length && !other.length) return `<div class="card" style="margin-top:16px"><h2>Where to get it</h2><div class="muted">Not sold in any shop.${it.custom ? ' No fixed place is set for this Mega Stone in the project.' : ' It is found, given or held by a Pokémon in the game.'}</div></div>`;
  return `<div class="card" style="margin-top:16px"><h2>Where to get it</h2>
    ${at.length ? `<div class="muted" style="margin-bottom:6px">Sold at (read from the game's shop lists):</div><ul class="plain">${at.map(s => `<li><a href="#shops">${esc(s.name)}</a></li>`).join('')}</ul>` : ''}
    ${other.length ? `<div class="muted" style="margin:8px 0 6px">Also:</div><ul class="plain">${other.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}</div>`;
}
function pageShops() {
  title('Shops');
  let prev = [];
  const cards = SHOPS.map(s => {
    let items = s.items, note = '';
    if (s.badges != null && s.badges > 0) { items = s.items.filter(i => !prev.includes(i)); note = `<span class="muted"> · everything in the list before it, plus:</span>`; }
    if (s.badges != null) prev = s.items;
    return `<div class="card shop"><h3>${esc(s.name)} <span class="muted" style="font-weight:400">· ${s.items.length} items</span>${note}</h3>
      ${items.length ? `<div class="shopitems">${items.map(id => { const it = itemById[id]; return it ? `<a class="sitem" href="#i-${id}">${ico(it)}<span>${esc(it.name)}</span><small>${it.price ? '₽' + fmt(it.price) : ''}</small></a>` : ''; }).join('')}</div>` : '<div class="muted">Nothing new.</div>'}</div>`;
  });
  app.innerHTML = `<div class="page-head"><h1>Shops</h1><span class="count">${SHOPS.length} shop lists</span><a href="#items" style="margin-left:auto">← All items</a></div>
  <div class="hero-intro">What every shop in the game sells, read from the game’s own shop lists (the built <code>code.bin</code>). The Poké Marts change with your badge count; the Lilycove Department Store and the town TM counters sell the Gen 7–9 items and TM101–TM270. Shops the mod has no name for are shown as “Specialty shop”. Everything here is the file’s stock: the in-game randomizer does not change shops.</div>
  <div class="filters"><input class="field" id="sText" placeholder="Find an item in the shops" size="28"></div><div id="shopList" class="shopgrid">${cards.join('')}</div>`;
  $('#sText').oninput = e => {
    const tx = norm(e.target.value);
    $$('#shopList .card').forEach(c => { let any = false; $$('.sitem', c).forEach(a => { const ok = !tx || norm(a.textContent).includes(tx); a.style.display = ok ? '' : 'none'; if (ok) any = true; }); c.style.display = any || !tx ? '' : 'none'; });
  };
}
function pageBosses() {
  title('Bosses');
  const B = D.bosses;
  if (!B) { app.innerHTML = '<div class="empty">No boss data.</div>'; return; }
  const leader = B.trainers.find(b => b.step === 'Badge ' + B.megaBadge);
  const monCell = (x) => {
    const m = byId[x.m]; if (!m) return '';
    const it = x.item ? itemById[x.item] : null;
    const mega = x.mega ? byId[x.mega] : (it && it.mega ? byId[it.mega] : null);
    return `<div class="bmon${mega ? ' ace' : ''}"><a class="bhead" href="#p-${m.id}">${spr(m, 1)}<span><b>${esc(m.name)}</b><small>Lv. ${x.lv}</small></span></a>
      ${typesB(m)}
      ${it ? `<div class="bitem"><a href="#i-${it.id}">${ico(it)} ${esc(it.name)}</a></div>` : ''}
      ${mega ? `<div class="bmega">Mega Evolves into <a href="#p-${mega.id}">${esc(mega.name)}</a></div>` : ''}
      <div class="bmoves">${x.moves.map(id => { const mv = moveById[id]; return mv ? `<a href="#m-${id}" class="bmv t${mv.type}">${esc(mv.name)}</a>` : ''; }).join('')}</div></div>`;
  };
  app.innerHTML = `<div class="page-head"><h1>Gym leaders &amp; Elite Four</h1><span class="count">${B.trainers.length} bosses</span></div>
  <div class="hero-intro">The teams the mod gives the eight gym leaders, the Elite Four and Steven: Pokémon of the leader’s type (many from Gen 7–9), the plain game’s levels and a held item each, and from ${leader ? esc(leader.name) : 'the third badge'} on the team’s ace holds a Mega Stone. Steven keeps his own Metagross and Metagrossite.</div>
  <div class="note" style="margin:0 0 14px"><b>Only on a game that is not randomized.</b> A randomized game file keeps the randomizer’s boss teams, and the in-game randomizer shuffles any team again. Your own randomized game therefore does not have these teams; a plain Alpha Sapphire does (the play pack).</div>
  <div class="card" style="margin-bottom:16px"><h2>Story and level caps</h2>
    <div class="muted" style="margin-bottom:8px">Mega Evolution switches on when you beat ${leader ? esc(leader.name) : 'the leader of badge ' + B.megaBadge} (badge ${B.megaBadge})${B.bracelet ? ', who also gives the Mega Bracelet' : ''}. Steven gives ${B.steven === 'random' ? 'a random non-legendary Mega Stone' : 'a Mega Stone'}. With the Level Cap option on, no Exp. or Rare Candy goes past the next boss’s top level:</div>
    <div class="caps">${B.trainers.map(b => `<a href="#bosses" data-go="b-${slugName(b.name)}" class="cap"><b>${b.cap}</b><span>${esc(b.name)}</span><small>${esc(b.step)}</small></a>`).join('')}</div></div>
  ${B.trainers.map(b => `<div class="card boss" id="b-${slugName(b.name)}"><div class="bosshead"><h2>${esc(b.name)}</h2>${typeB(typeNames.indexOf(b.type))}<span class="muted">${esc(b.step)} · ${esc(b.where)} · level cap ${b.cap}</span></div>
    <div class="bteam">${b.team.map(monCell).join('')}</div></div>`).join('')}
  <div class="stat-note">Moves are the last four a Pokémon learns by level up at its level. Held items are chosen for each team.</div>`;
  $$('.cap', app).length; $$('.cap').forEach(a => { a.onclick = e => { e.preventDefault(); const el = document.getElementById(a.dataset.go); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }; });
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
qIn.addEventListener('input', () => { const q = qIn.value.trim(); sel = -1; if (!q) { drop.classList.remove('open'); return; } drop.innerHTML = dropHTML(q); drop.classList.add('open'); });
qIn.addEventListener('focus', () => { if (qIn.value.trim()) { drop.innerHTML = dropHTML(qIn.value.trim()); drop.classList.add('open'); } });
qIn.addEventListener('keydown', e => {
  const items = $$('a.res, a.more', drop);
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!items.length) return; sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; items.forEach((x, i) => x.classList.toggle('sel', i === sel)); items[sel].scrollIntoView({ block: 'nearest' }); }
  else if (e.key === 'Enter') { e.preventDefault(); const q = qIn.value.trim(); if (!q) return; if (sel >= 0 && items[sel]) location.hash = items[sel].getAttribute('href'); else location.hash = '#s-' + qHash(q); drop.classList.remove('open'); qIn.blur(); }
  else if (e.key === 'Escape') { drop.classList.remove('open'); qIn.blur(); }
});
document.addEventListener('click', e => { if (!e.target.closest('.search-wrap')) drop.classList.remove('open'); else if (e.target.closest('a')) drop.classList.remove('open'); });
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
