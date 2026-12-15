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
let mode = store.get('dex.mode') === 'orig' && D.hasOrigAbilities ? 'orig' : 'game';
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
  const m = /^([paisx])-(.+)$/.exec(h);
  if (m) { a = { p: 'pokemon', a: 'ability', i: 'item', s: 'search' }[m[1]]; arg = m[2]; }
  const tab = a === 'ability' || a === 'abilities' ? 'abilities' : a === 'item' || a === 'items' ? 'items' : a === 'search' ? '' : 'pokemon';
  $$('nav.tabs a').forEach(x => x.classList.toggle('on', x.dataset.tab === tab));
  $('#modeWrap').style.display = D.hasOrigAbilities ? '' : 'none';
  const key = a + '/' + arg;
  if (a === 'pokemon' && arg) pagePokemon(arg);
  else if (a === 'ability' && arg) pageAbility(+arg);
  else if (a === 'item' && arg) pageItem(+arg);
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
  };
  $('#fTypes').onclick = e => { const c = e.target.closest('.chip'); if (!c) return; const t = +c.dataset.t; const i = PS.types.indexOf(t); if (i >= 0) PS.types.splice(i, 1); else { if (PS.types.length >= 2) PS.types.shift(); PS.types.push(t); } update(); };
  $('#fGens').onclick = e => { const c = e.target.closest('.chip'); if (!c) return; const g = +c.dataset.g; const i = PS.gens.indexOf(g); if (i >= 0) PS.gens.splice(i, 1); else PS.gens.push(g); update(); };
  $('#fSrc').onclick = e => { const b = e.target.closest('button'); if (!b) return; PS.src = b.dataset.s; update(); };
  $('#fView').onclick = e => { const b = e.target.closest('button'); if (!b) return; PS.view = b.dataset.v; update(); };
  $('#fForms').onchange = e => { PS.forms = e.target.checked; update(); };
  $('#fText').oninput = e => { PS.text = e.target.value; update(true); };
  $('#fAb').oninput = e => { PS.ab = e.target.value; update(true); };
  $('#fReset').onclick = () => { Object.assign(PS, { types: [], gens: [], src: 'all', forms: true, text: '', ab: '', sort: 'n', dir: 1 }); update(); };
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
  <div class="card" style="margin-top:16px"><h2>Pokédex entries</h2>${dexTexts}</div>`;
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
  <div class="mon-head"><h1><span class="item-name">${ico(it)} ${esc(it.name)}</span></h1><div class="pn"><a href="#items">All items</a></div></div>
  <div class="card"><div class="big-desc">${esc(it.desc)}</div>
    <table class="kv" style="max-width:520px"><tr><th>Category</th><td>${esc(it.cat)}</td></tr><tr><th>Price</th><td>${it.price ? '₽' + fmt(it.price) : 'not sold'}</td></tr>
    <tr><th>Item number</th><td>${it.id}${it.added ? ' <span class="badge new">added by the mod</span>' : ''}</td></tr>
    ${it.move ? `<tr><th>Teaches</th><td>${esc(it.move)}</td></tr>` : ''}</table>
    ${it.note ? `<div class="note"><b>Differs from the real games:</b> ${esc(it.note)}</div>` : ''}</div>
  ${m ? `<div class="card" style="margin-top:16px"><h2>Mega Evolution</h2><a class="owner" style="display:inline-flex" href="#p-${m.id}">${spr(m, 1)}<span><span class="nm">${esc(m.name)}</span><small>${m.types.map(t => typeNames[t]).join(' / ')} · Total ${m.total}</small></span></a>
    ${(m.where || []).length ? `<div class="muted" style="margin-top:10px"><b>Where to get it</b><br>${m.where.map(esc).join('<br>')}</div>` : ''}</div>` : ''}`;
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
  if (!toks.length) return { mons: [], abs: [], items: [] };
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
  return { mons: mons.map(x => x[1]), abs: abs.map(x => x[1]), items: items.map(x => x[1]), lim };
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
  const total = r.mons.length + r.abs.length + r.items.length;
  if (!total) return `<div class="empty" style="padding:16px">Nothing found for “${esc(q)}”.</div>`;
  let h = '';
  if (r.mons.length) h += '<h4>Pokémon</h4>' + r.mons.slice(0, 6).map(m => `<a class="res" href="#p-${m.id}">${spr(m, .6)}<span>${hl(m.name, q)} <span class="dim">${dexNo(m)}</span></span><span style="margin-left:auto">${typesB(m)}</span></a>`).join('');
  if (r.abs.length) h += '<h4>Abilities</h4>' + r.abs.slice(0, 4).map(a => `<a class="res" href="#a-${a.id}"><span>${hl(a.name, q)}</span><span class="muted" style="margin-left:auto;font-size:12px;max-width:55%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">${esc(a.desc)}</span></a>`).join('');
  if (r.items.length) h += '<h4>Items</h4>' + r.items.slice(0, 4).map(i => `<a class="res" href="#i-${i.id}">${ico(i)}<span>${hl(i.name, q)}</span><span class="muted" style="margin-left:auto;font-size:12px;max-width:55%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">${esc(i.desc)}</span></a>`).join('');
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
  const itRowS = i => `<a class="row" href="#i-${i.id}">${ico(i)}<span class="grow"><b>${hl(i.name, q)}</b> <span class="badge ${i.custom ? 'custom' : 'oras'}">${esc(i.cat)}</span><small>${esc(i.desc)}</small></span><span class="muted nowrap">${i.price ? '₽' + fmt(i.price) : ''}</span></a>`;
  const render = lims => {
    app.innerHTML = `<div class="page-head"><h1>Search</h1><span class="count">“${esc(q)}”: ${r.mons.length} Pokémon, ${r.abs.length} abilities, ${r.items.length} items</span></div>` +
      (sec('Pokémon', r.mons, monRowS, lims.p) + sec('Abilities', r.abs, abRowS, lims.a) + sec('Items', r.items, itRowS, lims.i) || '<div class="empty">Nothing found. Try a name, a number, a type or an ability.</div>');
    $$('[data-more]', app).forEach(b => b.onclick = () => { const k = { 'Pokémon': 'p', 'Abilities': 'a', 'Items': 'i' }[b.dataset.more]; lims[k] = 1e9; render(lims); });
  };
  render({ p: 60, a: 40, i: 40 });
}

/* ---------------------------------------------------------------- start */
$('#mode').value = mode;
$('#mode').onchange = e => { mode = e.target.value; store.set('dex.mode', mode); route(); };
$('#foot').innerHTML = `<p>Mega Dex · built ${esc(D.generated)} from the mod's game files and project.json · ${fmt(MONS.length)} Pokémon · ${ABS.length} abilities · ${fmt(ITEMS.length)} items</p>
<p>Private fan reference for a personal ROM hack. Pokémon and their names are © Nintendo / Game Freak. Pictures from PKHeX's sprite set and the Mega Editor's own renders.</p>
${D.hasOrigAbilities ? '<p>The game file this mod is built on has randomised abilities. Use the “Abilities” switch at the top to see either the file’s abilities or the original ORAS ones.</p>' : ''}`;
route();
})();
