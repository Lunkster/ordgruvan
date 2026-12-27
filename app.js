// Ordgruvan – ordspel på 4x4 rutor. Data i schemat ordgruvan i Supabase-projektet tht.
import { SUPABASE_URL, reserv, saknarAdress, hamta, stoppaSkrivning } from './reserv.js?v=0.6.1';
const SUPABASE_KEY = 'sb_publishable_3wzcVvDgcoupfWSqAis4eg_bz2e6jiG'; // publik nyckel, skyddet ligger i databasen
const SCHEMA = 'ordgruvan';
const VER = '0.6.1';
const SECS = 240;

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tal = n => Number(n).toLocaleString('sv-SE');
// 4→1, 5→2, 6→4, 7→7, 8→11 … samma som ordgruvan.ordpoang() i databasen
const base = len => { const n = len - 4; return 1 + n * (n + 1) / 2 };
const pts = (w, gold) => base(w.length) * (gold ? 2 : 1);
const NB = [...Array(16)].map((_, i) => [...Array(16).keys()].filter(j => j !== i && Math.abs((j >> 2) - (i >> 2)) <= 1 && Math.abs((j & 3) - (i & 3)) <= 1));

/* ---------- Supabase ---------- */
async function api(path) {
  const r = await hamta(`${SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: SUPABASE_KEY, Accept: 'application/json', 'Accept-Profile': SCHEMA } });
  if (!r.ok) throw new Error(await felText(r));
  return r.json();
}
async function rpc(fn, args) {
  if (fn !== 'kolla_pin') stoppaSkrivning();   // allt annat skriver
  const r = await hamta(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', 'Content-Profile': SCHEMA, 'Accept-Profile': SCHEMA },
    body: JSON.stringify(args),
  });
  if (!r.ok) throw new Error(await felText(r));
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
async function felText(r) { const t = await r.text(); try { return JSON.parse(t).message || t } catch { return t } }

/* ---------- lokalt ---------- */
const LS = 'ordgruvan-spelare';
const minns = v => { try { if (v === undefined) return JSON.parse(localStorage.getItem(LS)); v ? localStorage.setItem(LS, JSON.stringify(v)) : localStorage.removeItem(LS) } catch { } return v };

/* ---------- tillstånd ---------- */
let BOARDS = null, DICT = null, PRE = null;
let me = minns() || null;      // { id, namn, pin }
let mine = [];                 // mina rundor från v_runda
let top = [];                  // v_topplista
let G = null;                  // pågående runda
let READY = null;              // plannummer som väntar på startknappen
let lbTab = 'totalpoang';

/* ---------- ordlista och planer ---------- */
async function loadData() {
  const [b, d] = await Promise.all([fetch(`data/planer.json?v=${VER}`).then(r => r.json()), fetch(`data/ordlista.txt?v=${VER}`).then(r => r.text())]);
  BOARDS = b; DICT = new Set(d.split('\n')); PRE = new Set();
  for (const w of DICT) for (let k = 1; k < w.length; k++) PRE.add(w.slice(0, k));
  $('loadMsg').textContent = '';
  renderStart();
}
// alla ord på planen; värdet anger om något sätt att lägga ordet går genom guldrutan
function allWords(letters, gold) {
  const res = new Map();
  const dfs = (i, s, used, hasG) => {
    s += letters[i];
    if (!PRE.has(s) && !DICT.has(s)) return;
    used |= 1 << i; hasG = hasG || i === gold;
    if (s.length >= 4 && DICT.has(s)) res.set(s, res.get(s) || hasG);
    if (PRE.has(s)) for (const j of NB[i]) if (!(used >> j & 1)) dfs(j, s, used, hasG);
  };
  for (let i = 0; i < 16; i++) dfs(i, '', 0, false);
  return res;
}

/* ---------- vyer ---------- */
const VIEWS = ['login', 'start', 'game', 'result', 'person', 'plan'];
function show(id) { for (const s of VIEWS) $(s).classList.toggle('hide', s !== id); window.scrollTo(0, 0) }

async function refresh() {
  const [t, m] = await Promise.all([
    api('v_topplista?select=*'),
    api(`v_runda?select=plan,klar,poang,antal_ord,langsta_ord,ord,guldord,startad&spelare_id=eq.${me.id}`),
  ]);
  top = t; mine = m;
}
const played = () => new Set(mine.map(r => r.plan));
const nextBoard = () => { const p = played(); let n = 1; while (p.has(n)) n++; return n };

const TABS = [['totalpoang', 'Totalpoäng'], ['snitt', 'Snitt per plan'], ['basta_runda', 'Bästa runda'], ['flest_ord', 'Flest ord'], ['langsta_ord', 'Längsta ord']];
function renderStart() {
  if (!me) return;
  $('who').textContent = 'Spelar som ' + me.namn; $('who').dataset.href = '#spelare/' + me.id;
  const n = nextBoard();
  $('nextTitle').textContent = 'Plan ' + tal(n);
  $('play').textContent = 'Spela plan ' + tal(n);
  $('play').disabled = !BOARDS || n > 10000 || reserv;
  if (BOARDS && n <= 10000) {
    const [l, y] = BOARDS[n - 1];
    // bara guldrutans plats visas – bokstäverna avslöjas när rundan startar
    $('mini').innerHTML = [...l].map((c, i) => `<b class="${i === y ? 'g' : ''}">?</b>`).join('');
  }
  const s = top.find(r => r.spelare_id === me.id) || {};
  $('myStats').innerHTML = [['Spelade planer', s.planer || 0], ['Totalpoäng', s.totalpoang || 0], ['Snitt', s.snitt || 0], ['Bästa runda', s.basta_runda || 0], ['Flest ord', s.flest_ord || 0]]
    .map(([k, v]) => `<div><b>${tal(v)}</b><span>${k}</span></div>`).join('') + `<div class="w"><b>${esc((s.langsta_ord || '–').toUpperCase())}</b><span>Längsta ord</span></div>`;
  renderChart();
  $('tabs').innerHTML = TABS.map(([k, t]) => `<button data-t="${k}" aria-pressed="${k === lbTab}">${t}</button>`).join('');
  const rows = top.filter(r => r.planer > 0);
  const k = lbTab;
  rows.sort(k === 'langsta_ord' ? (a, b) => (b.langsta_ord || '').length - (a.langsta_ord || '').length : (a, b) => b[k] - a[k]);
  const val = r => k === 'langsta_ord' ? `${esc((r.langsta_ord || '').toUpperCase())}<small>${(r.langsta_ord || '').length} bokstäver</small>` : `${tal(r[k])}<small>${tal(r.planer)} ${r.planer === 1 ? "plan" : "planer"}</small>`;
  $('lb').innerHTML = rows.length ? rows.map((r, i) => `<li class="lnk" data-href="#spelare/${r.spelare_id}"><span class="rk">${i + 1}</span><span class="nm">${esc(r.namn)}</span><span class="v">${val(r)}</span></li>`).join('')
    : '<li class="mute">Ingen har spelat än. Bli först!</li>';
}
// Utvecklingen: en punkt per spelad plan (i den ordning de spelades) och glidande medel över de senaste MA planerna
const MA = 5;
function renderChart(el = $('chart'), rounds = mine) {
  const r = rounds.filter(x => x.klar).sort((a, b) => a.startad < b.startad ? -1 : 1).map(x => x.poang);
  if (r.length < 2) { el.innerHTML = `<p class="mute" style="margin:0">Grafen visas efter minst två spelade planer.</p>`; return }
  const avg = r.map((_, i) => { const w = r.slice(Math.max(0, i - MA + 1), i + 1); return w.reduce((a, b) => a + b, 0) / w.length });
  const W = 640, H = 220, L = 34, R = 10, T = 10, B = 26;
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500].find(s => Math.max(...r) / s <= 5) || 1000;
  const ymax = Math.max(step, Math.ceil(Math.max(...r) / step) * step);
  const x = i => L + (r.length === 1 ? 0 : i * (W - L - R) / (r.length - 1)), y = v => T + (1 - v / ymax) * (H - T - B);
  let g = '';
  for (let v = 0; v <= ymax; v += step) g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="gl"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${tal(v)}</text>`;
  const xs = Math.max(1, Math.ceil(r.length / 8));
  for (let i = 0; i < r.length; i += xs) g += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${i + 1}</text>`;
  const dots = r.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="${r.length > 60 ? 2.5 : 4}" class="pt"><title>Runda ${i + 1}: ${tal(v)} poäng</title></circle>`).join('');
  const line = `<polyline class="ma" points="${avg.map((v, i) => `${x(i)},${y(v)}`).join(' ')}"/>`;
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Poäng per spelad plan">${g}${dots}${line}</svg>
    <div class="leg"><span><i class="pt"></i>Poäng per plan</span><span><i class="ma"></i>Snitt av de senaste ${MA} planerna</span></div>`;
}
$('tabs').addEventListener('click', e => { const t = e.target.closest('button')?.dataset.t; if (t) { lbTab = t; renderStart() } });

/* ---------- spelarval ---------- */
let chosen = null;
async function showLogin() {
  show('login'); $('who').textContent = '';
  try { top = await api('v_topplista?select=spelare_id,namn&order=namn'); } catch (e) { $('loginErr').textContent = 'Kunde inte hämta spelarna: ' + e.message }
  $('plList').innerHTML = top.length ? top.map(p => `<button data-id="${p.spelare_id}">${esc(p.namn)}</button>`).join('') : '<span class="mute">Inga spelare än – skapa dig själv nedan.</span>';
}
$('plList').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  chosen = top.find(p => p.spelare_id === +b.dataset.id);
  $('plList').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
  $('pinRow').classList.remove('hide'); $('loginBtn').classList.remove('hide'); $('loginBtn').textContent = 'Logga in som ' + chosen.namn;
  $('pin').value = ''; $('pin').focus();
});
async function doLogin() {
  $('loginErr').textContent = '';
  const pin = $('pin').value.trim();
  try {
    if (!await rpc('kolla_pin', { p_spelare: chosen.spelare_id, p_pin: pin })) { $('loginErr').textContent = 'Fel PIN.'; return }
    me = minns({ id: chosen.spelare_id, namn: chosen.namn, pin }); await enter();
  } catch (e) { $('loginErr').textContent = e.message }
}
$('loginBtn').onclick = doLogin;
$('pin').addEventListener('keydown', e => { if (e.key === 'Enter') doLogin() });
$('newBtn').onclick = async () => {
  $('newErr').textContent = '';
  const namn = $('newName').value.trim(), pin = $('newPin').value.trim();
  if (!namn) { $('newErr').textContent = 'Skriv ett namn.'; return }
  if (!/^\d{4}$/.test(pin)) { $('newErr').textContent = 'PIN ska vara fyra siffror.'; return }
  try { const id = await rpc('ny_spelare', { p_namn: namn, p_pin: pin }); me = minns({ id, namn, pin }); await enter() }
  catch (e) { $('newErr').textContent = e.message }
};
$('byt').onclick = () => { me = minns(null); showLogin() };

async function enter() {
  show('start'); renderStart();
  try { await refresh() } catch (e) { $('startErr').textContent = 'Kunde inte hämta topplistan: ' + e.message }
  renderStart();
  // en runda som avbröts (t.ex. omladdad sida) och fortfarande har tid kvar återupptas
  const open = mine.find(r => !r.klar);
  if (open && BOARDS) {
    const endAt = new Date(open.startad).getTime() + SECS * 1000;
    if (endAt - Date.now() > 3000) return startGame({ n: open.plan, endAt, ord: open.ord, guldord: open.guldord });
  }
  route();   // direktlänk till en spelar- eller bansida
}

/* ---------- spelet ---------- */
// Visar planen med dolda bokstäver och en startknapp. Rundan startar först när man trycker.
function ready() {
  $('startErr').textContent = '';
  const n = nextBoard();
  if (!BOARDS || n > 10000) return;
  const gold = BOARDS[n - 1][1];
  G = null; READY = n;
  show('game');
  $('gBoard').textContent = 'Plan ' + tal(n);
  $('timer').textContent = fmt(SECS); $('timer').classList.remove('low');
  $('score').textContent = '0'; $('found').innerHTML = ''; $('word').textContent = ''; $('word').className = '';
  $('grid').innerHTML = [...Array(16)].map((_, i) => `<div class="c dold${i === gold ? ' g' : ''}" data-i="${i}"></div>`).join('') + '<svg></svg>'
    + `<div class="go"><button id="goBtn">Starta</button><button class="alt" id="goBack">Tillbaka</button><p class="err" id="goErr"></p></div>`;
  $('goBtn').onclick = () => startGame();
  $('goBack').onclick = () => { READY = null; show('start'); renderStart() };
}
async function startGame(resume) {
  const n = resume ? resume.n : READY;
  if (!resume) {
    $('goBtn').disabled = true;
    try { await rpc('starta_runda', { p_spelare: me.id, p_pin: me.pin, p_plan: n }) }
    catch (e) { $('goBtn').disabled = false; $('goErr').textContent = e.message; try { await refresh() } catch { } return }
    mine.push({ plan: n, klar: false, ord: [], guldord: [] });
  }
  READY = null;
  const [letters, gold] = BOARDS[n - 1];
  G = { n, letters: [...letters], gold, path: [], endAt: resume ? resume.endAt : Date.now() + SECS * 1000, found: [] };
  if (resume) G.found = resume.ord.map(w => ({ w, g: resume.guldord.includes(w), p: pts(w, resume.guldord.includes(w)) }));
  show('game');
  $('gBoard').textContent = 'Plan ' + tal(n);
  $('grid').innerHTML = G.letters.map((c, i) => `<div class="c${i === gold ? ' g' : ''}" data-i="${i}">${esc(c)}</div>`).join('') + '<svg></svg>';
  renderFound(); tick();
}
function renderFound() {
  $('found').innerHTML = G.found.slice().reverse().map(f => `<span class="chip${f.g ? ' g' : ''}">${esc(f.w)}<i>${f.p}</i></span>`).join('');
  $('score').textContent = tal(G.found.reduce((a, f) => a + f.p, 0));
}
function tick() {
  if (!G) return;
  const left = Math.max(0, Math.ceil((G.endAt - Date.now()) / 1000));
  $('timer').textContent = fmt(left);
  $('timer').classList.toggle('low', left <= 15);
  if (left <= 0) return endGame();
  setTimeout(tick, 250);
}
const fmt = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
// kort vibration när ett ord hittas (fungerar i Android-webbläsare, inte i Safari på iPhone)
const buzz = p => { try { navigator.vibrate?.(p) } catch { } };
const cur = () => G.path.map(i => G.letters[i]).join('');
function drawPath() {
  const cells = $('grid').querySelectorAll('.c');
  cells.forEach((c, i) => c.classList.toggle('on', G.path.includes(i)));
  const svg = $('grid').querySelector('svg'), r = $('grid').getBoundingClientRect();
  const p = G.path.map(i => { const b = cells[i].getBoundingClientRect(); return `${b.left - r.left + b.width / 2},${b.top - r.top + b.height / 2}` });
  svg.setAttribute('viewBox', `0 0 ${r.width} ${r.height}`);
  svg.innerHTML = p.length > 1 ? `<polyline points="${p.join(' ')}" fill="none" stroke="var(--sel)" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" opacity=".55"/>` : '';
  const w = cur(), el = $('word');
  el.textContent = w;
  el.className = w.length >= 4 && DICT.has(w) ? (G.found.some(f => f.w === w) ? 'dup' : 'good') : '';
}
function cellAt(x, y) {
  for (const c of $('grid').querySelectorAll('.c')) {
    const b = c.getBoundingClientRect();
    if (Math.hypot(x - (b.left + b.width / 2), y - (b.top + b.height / 2)) < b.width * 0.42) return +c.dataset.i;
  }
  return -1;
}
function touchCell(i) {
  if (i < 0) return;
  const p = G.path, last = p[p.length - 1];
  if (!p.length) p.push(i);
  else if (i === p[p.length - 2]) p.pop();
  else if (!p.includes(i) && NB[last].includes(i)) p.push(i);
  else return;
  drawPath();
}
let flashT;
function flash(text, cls) {
  const el = $('word'); el.textContent = text; el.className = cls;
  clearTimeout(flashT); flashT = setTimeout(() => { if (!G || !G.path.length) { el.textContent = ''; el.className = '' } }, 900);
}
function submit() {
  const w = cur(), gold = G.path.includes(G.gold);
  G.path = []; drawPath();
  if (w.length < 2) return;
  if (w.length < 4) return flash(w + ': för kort', 'bad');
  if (!DICT.has(w)) return flash(w + ': inget ord', 'bad');
  const had = G.found.find(f => f.w === w);
  if (had) {
    if (gold && !had.g) { had.g = true; had.p = pts(w, true); buzz([40, 60, 40]); renderFound(); queueSave(); return flash(`${w} guld! +${had.p / 2}`, 'good') }
    return flash(w + ': redan tagen', 'dup');
  }
  const p = pts(w, gold);
  G.found.push({ w, p, g: gold });
  buzz(gold ? [40, 60, 40] : 40);
  renderFound(); queueSave();
  flash(`${w} +${p}`, 'good');
}
const grid = $('grid');
grid.addEventListener('pointerdown', e => { if (!G) return; e.preventDefault(); grid.setPointerCapture(e.pointerId); G.path = []; G.down = true; touchCell(cellAt(e.clientX, e.clientY)) });
grid.addEventListener('pointermove', e => { if (G?.down) touchCell(cellAt(e.clientX, e.clientY)) });
const up = () => { if (G?.down) { G.down = false; submit() } };
grid.addEventListener('pointerup', up); grid.addEventListener('pointercancel', up);

/* ---------- spara ---------- */
let saveT, saving = Promise.resolve();
const payload = (g, klar) => ({ p_spelare: me.id, p_pin: me.pin, p_plan: g.n, p_ord: g.found.map(f => f.w), p_guldord: g.found.filter(f => f.g).map(f => f.w), p_klar: klar });
function queueSave() { clearTimeout(saveT); const g = G; saveT = setTimeout(() => { saving = saving.then(() => rpc('spara_runda', payload(g, false))).catch(e => console.warn(e)) }, 2000) }

async function endGame() {
  if (!G) return;
  const g = G; G = null; clearTimeout(saveT);
  showResult(g);
  let ok = false;
  for (let i = 0; i < 4 && !ok; i++) {
    try { await saving; await rpc('spara_runda', payload(g, true)); ok = true }
    catch (e) { if (/avslutad/.test(e.message)) ok = true; else await new Promise(r => setTimeout(r, 1500 * (i + 1))) }
  }
  $('rErr').textContent = ok ? '' : 'Resultatet kunde inte sparas – kontrollera nätet.';
  try { await refresh() } catch { }
  renderOthers(g.n);
}

function showResult(g) {
  show('result');
  const [letters, gold] = BOARDS[g.n - 1];
  const all = allWords([...letters], gold);
  const max = [...all].reduce((a, [w, gg]) => a + pts(w, gg), 0);
  const score = g.found.reduce((a, f) => a + f.p, 0);
  const myWords = new Set(g.found.map(f => f.w));
  $('rBoard').textContent = 'Plan ' + tal(g.n);
  $('rScore').textContent = tal(score) + ' poäng';
  $('rSub').textContent = `${g.found.length} av ${all.size} möjliga ord`;
  const pct = all.size ? Math.min(100, Math.round(100 * g.found.length / all.size)) : 0;
  $('rBar').style.width = pct + '%';
  $('rBarTxt').textContent = `Du hittade ${pct} % av orden. Planens maxpoäng är ${tal(max)}.`;
  $('rMineH').textContent = `Dina ord (${g.found.length})`;
  $('rMine').innerHTML = g.found.length ? g.found.slice().sort((a, b) => b.p - a.p || a.w.localeCompare(b.w, 'sv'))
    .map(f => `<span class="chip${f.g ? ' g' : ''}" data-w="${esc(f.w)}">${esc(f.w)}<i>${f.p}</i></span>`).join('') : '<span class="mute">Inga ord den här gången.</span>';
  // missade ord visas bara från 5 bokstäver; fyrbokstavsorden räknas men listas inte
  const missed = [...all].filter(([w]) => !myWords.has(w) && w.length >= 5).sort((a, b) => pts(b[0], b[1]) - pts(a[0], a[1]) || a[0].localeCompare(b[0], 'sv'));
  $('rMissed').innerHTML = missed.slice(0, 40).map(([w, gg]) => `<span class="chip miss${gg ? ' g' : ''}" data-w="${esc(w)}">${esc(w)}<i>${pts(w, gg)}</i></span>`).join('');
  const m4 = [...all].filter(([w]) => !myWords.has(w) && w.length === 4).length;
  $('rMissedH').textContent = `Ord du missade (${missed.length})`;
  // högst 40 visas, de som ger mest poäng först
  $('rMissedMore').textContent = [missed.length ? '' : 'Du missade inga ord med 5 bokstäver eller fler.', missed.length > 40 ? `Här visas de 40 som ger mest poäng – ${missed.length - 40} till visas inte.` : '', m4 ? `Dessutom ${m4} ord med 4 bokstäver, som inte visas.` : ''].filter(Boolean).join(' ');
  $('rOthers').innerHTML = '<li class="mute">Hämtar…</li>';
  lastPlan = g.n;
  renderBoard($('rGrid'), letters, gold);
  $('rWord').textContent = 'Tryck på ett ord för att se var det ligger.';
}
// En spelplan där man kan trycka på ord (chips med data-w i samma vy) och se vägen.
// Guldord visas genom guldrutan om det går.
function renderBoard(el, letters, gold) {
  el._b = { letters: [...letters], gold };
  el.innerHTML = el._b.letters.map((c, i) => `<div class="c${i === gold ? ' g' : ''}">${esc(c)}</div>`).join('') + '<svg></svg>';
}
function findPath(b, w, wantGold) {
  let best = null;
  const dfs = (i, k, path) => {
    if (b.letters[i] !== w[k]) return false;
    path = [...path, i];
    if (k === w.length - 1) { if (!best || (!best.includes(b.gold) && path.includes(b.gold))) best = path; return wantGold ? path.includes(b.gold) : true }
    for (const j of NB[i]) if (!path.includes(j) && dfs(j, k + 1, path)) return true;
    return false;
  };
  for (let i = 0; i < 16; i++) if (dfs(i, 0, [])) break;
  return best;
}
function showPath(grid, label, w, wantGold) {
  const p = findPath(grid._b, w, wantGold) || [];
  const cells = [...grid.querySelectorAll('.c')], r = grid.getBoundingClientRect();
  cells.forEach((c, i) => c.classList.toggle('on', p.includes(i)));
  const xy = p.map(i => { const b = cells[i].getBoundingClientRect(); return [b.left - r.left + b.width / 2, b.top - r.top + b.height / 2] });
  const svg = grid.querySelector('svg');
  svg.setAttribute('viewBox', `0 0 ${r.width} ${r.height}`);
  svg.innerHTML = xy.length > 1 ? `<polyline points="${xy.map(q => q.join(',')).join(' ')}" fill="none" stroke="var(--sel)" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" opacity=".55"/><circle cx="${xy[0][0]}" cy="${xy[0][1]}" r="9" fill="var(--sel)" opacity=".8"/>` : '';
  if (label) label.textContent = `${w.toUpperCase()} · ${pts(w, wantGold)} poäng`;
  grid.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
document.addEventListener('click', e => {
  const c = e.target.closest('.chip[data-w]'); if (!c) return;
  const sec = c.closest('section'), grid = sec?.querySelector('.rgrid');
  if (grid?._b) showPath(grid, sec.querySelector('.rword'), c.dataset.w, c.classList.contains('g'));
});
async function renderOthers(n) {
  let rows = [];
  try { rows = await api(`v_runda?select=spelare_id,namn,poang,antal_ord,langsta_ord&plan=eq.${n}&klar=is.true&order=poang.desc`) }
  catch (e) { $('rOthers').innerHTML = `<li class="mute">Kunde inte hämta: ${esc(e.message)}</li>`; return }
  $('rOthers').innerHTML = rows.map((r, i) => `<li class="lnk" data-href="#spelare/${r.spelare_id}"><span class="rk">${i + 1}</span><span class="nm">${esc(r.namn)}${r.spelare_id === me.id ? ' (du)' : ''}<br><small class="mute">${r.antal_ord} ord · längst: ${esc((r.langsta_ord || '–').toUpperCase())}</small></span><span class="v">${tal(r.poang)}<small>poäng</small></span></li>`).join('')
    + (rows.length < 2 ? '<li class="mute">Ingen annan har spelat den här planen än. När någon gör det syns deras resultat här.</li>' : '');
}

$('play').onclick = () => ready();
$('again').onclick = () => ready();
$('home').onclick = () => { show('start'); renderStart() };
$('rPlanLink').onclick = () => { if (lastPlan) location.hash = '#plan/' + lastPlan };

/* ---------- spelar- och bansidor (#spelare/ID, #plan/N) ---------- */
let lastPlan = null;
const dag = t => t ? String(t).slice(0, 10) : '';
document.addEventListener('click', e => { const g = e.target.closest('[data-href]'); if (g) location.hash = g.dataset.href });
function route() {
  if (!me) return;
  const m = location.hash.match(/^#(spelare|plan)\/(\d+)$/);
  if (m && !G && READY == null) return m[1] === 'spelare' ? showPerson(+m[2]) : showPlan(+m[2]);
  if (!$('person').classList.contains('hide') || !$('plan').classList.contains('hide')) { show('start'); renderStart() }
}
addEventListener('hashchange', route);
for (const b of document.querySelectorAll('.backBtn')) b.onclick = () => { location.hash = '' };

async function showPerson(id) {
  show('person');
  const p = top.find(r => r.spelare_id === id);
  $('pName').textContent = p ? p.namn + (id === me.id ? ' (du)' : '') : 'Spelare';
  $('pStats').innerHTML = p ? [['Spelade planer', p.planer || 0], ['Totalpoäng', p.totalpoang || 0], ['Snitt', p.snitt || 0], ['Bästa runda', p.basta_runda || 0], ['Flest ord', p.flest_ord || 0]]
    .map(([k, v]) => `<div><b>${tal(v)}</b><span>${k}</span></div>`).join('') + `<div class="w"><b>${esc((p.langsta_ord || '–').toUpperCase())}</b><span>Längsta ord</span></div>` : '';
  $('pChart').innerHTML = ''; $('pList').innerHTML = '<li class="mute">Hämtar…</li>';
  let rows;
  try { rows = await api(`v_runda?select=plan,klar,poang,antal_ord,langsta_ord,startad&spelare_id=eq.${id}&klar=is.true&order=startad.desc`) }
  catch (e) { $('pList').innerHTML = `<li class="mute">Kunde inte hämta: ${esc(e.message)}</li>`; return }
  renderChart($('pChart'), rows);
  const best = Math.max(0, ...rows.map(r => r.poang));
  $('pListH').textContent = `Spelade planer (${rows.length})`;
  $('pList').innerHTML = rows.length ? rows.map(r => `<li class="lnk" data-href="#plan/${r.plan}"><span class="rk">${tal(r.plan)}</span><span class="nm">Plan ${tal(r.plan)}${r.poang === best ? ' ★' : ''}<br><small class="mute">${dag(r.startad)} · ${r.antal_ord} ord · längst: ${esc((r.langsta_ord || '–').toUpperCase())}</small></span><span class="v">${tal(r.poang)}<small>poäng</small></span></li>`).join('')
    : '<li class="mute">Inga spelade planer än.</li>';
}

async function showPlan(n) {
  if (!BOARDS || n < 1 || n > 10000) return;
  show('plan');
  $('qTitle').textContent = 'Plan ' + tal(n);
  const [letters, gold] = BOARDS[n - 1];
  // bokstäverna och orden visas bara för den som själv har spelat planen
  const open = mine.some(r => r.plan === n && r.klar);
  $('qBoardCard').classList.toggle('hide', !open); $('qNone').classList.toggle('hide', !open);
  $('qClosed').classList.toggle('hide', open);
  $('qList').innerHTML = '<li class="mute">Hämtar…</li>';
  let rows;
  try { rows = await api(`v_runda?select=spelare_id,namn,poang,antal_ord,langsta_ord,ord,guldord,startad&plan=eq.${n}&klar=is.true&order=poang.desc`) }
  catch (e) { $('qList').innerHTML = `<li class="mute">Kunde inte hämta: ${esc(e.message)}</li>`; return }
  const all = open ? allWords([...letters], gold) : new Map();
  const max = [...all].reduce((a, [w, gg]) => a + pts(w, gg), 0);
  $('qSub').textContent = open ? `${all.size} möjliga ord · maxpoäng ${tal(max)} · spelad av ${rows.length}` : `Spelad av ${rows.length}`;
  const chips = r => r.ord.map(w => [w, r.guldord.includes(w)]).sort((a, b) => pts(b[0], b[1]) - pts(a[0], a[1]) || a[0].localeCompare(b[0], 'sv'))
    .map(([w, gg]) => `<span class="chip${gg ? ' g' : ''}" data-w="${esc(w)}">${esc(w)}<i>${pts(w, gg)}</i></span>`).join('');
  $('qList').innerHTML = rows.length ? rows.map((r, i) => `<li class="col"><div class="lbrow lnk" data-href="#spelare/${r.spelare_id}"><span class="rk">${i + 1}</span><span class="nm">${esc(r.namn)}${r.spelare_id === me.id ? ' (du)' : ''}<br><small class="mute">${dag(r.startad)} · ${r.antal_ord} ord · längst: ${esc((r.langsta_ord || '–').toUpperCase())}</small></span><span class="v">${tal(r.poang)}<small>poäng</small></span></div>`
    + (open && r.ord.length ? `<details><summary>Visa orden</summary><div class="row" style="gap:6px;margin-top:8px">${chips(r)}</div></details>` : '') + '</li>').join('')
    : '<li class="mute">Ingen har spelat planen än.</li>';
  if (open) {
    renderBoard($('qGrid'), letters, gold);
    $('qWord').textContent = 'Tryck på ett ord för att se var det ligger.';
    const anyone = new Set(rows.flatMap(r => r.ord));
    const none = [...all].filter(([w]) => !anyone.has(w) && w.length >= 5).sort((a, b) => pts(b[0], b[1]) - pts(a[0], a[1]) || a[0].localeCompare(b[0], 'sv'));
    $('qNoneH').textContent = `Ord ingen hittade (${none.length})`;
    $('qNoneList').innerHTML = none.slice(0, 40).map(([w, gg]) => `<span class="chip miss${gg ? ' g' : ''}" data-w="${esc(w)}">${esc(w)}<i>${pts(w, gg)}</i></span>`).join('');
    $('qNoneMore').textContent = none.length > 40 ? `Här visas de 40 som ger mest poäng – ${none.length - 40} till visas inte. Ord med 4 bokstäver visas inte.` : 'Ord med 4 bokstäver visas inte.';
  }
}

/* ---------- nyheter (i-knappen) ---------- */
const SEEN = 'ordgruvan-nytt-sett';
let NEWS = [];
fetch(`data/nyheter.json?v=${VER}`).then(r => r.json()).then(d => {
  NEWS = d; const key = d[0] ? d[0].datum + '/' + d[0].punkter.length : '';
  $('infoBtn').classList.toggle('new', !!key && localStorage.getItem(SEEN) !== key);
  $('infoBtn')._key = key;
}).catch(() => { });
$('infoBtn').onclick = () => {
  $('newsList').innerHTML = NEWS.length ? NEWS.map(d => `<h3>${esc(d.datum)}</h3><ul>${d.punkter.map(p => `<li>${esc(p)}</li>`).join('')}</ul>`).join('') : '<p class="mute">Inga nyheter.</p>';
  $('news').showModal();
  try { localStorage.setItem(SEEN, $('infoBtn')._key) } catch { }
  $('infoBtn').classList.remove('new');
};
$('newsClose').onclick = () => $('news').close();
$('news').addEventListener('click', e => { if (e.target === $('news')) $('news').close() });

/* ---------- iPhone: ingen zoom vid dubbeltryck ---------- */
for (const t of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(t, e => e.preventDefault(), { passive: false });
let lastTouch = 0;
document.addEventListener('touchend', e => { const now = Date.now(); if (now - lastTouch < 350 && !e.target.closest('input,textarea,select')) e.preventDefault(); lastTouch = now }, { passive: false });


/* ---------- installera som app ---------- */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => console.warn('sw', e));
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; $('install').classList.remove('hide') });
addEventListener('appinstalled', () => { installEvt = null; $('install').classList.add('hide') });
$('install').onclick = async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('install').classList.add('hide') };
// iPhone/iPad har ingen installationsknapp – visa hur man gör i Safari
if (!standalone && /iPhone|iPad|iPod/.test(navigator.userAgent)) $('iosHint').classList.remove('hide');

/* ---------- start (inte förrän reservens adress är angiven, se reserv.js) ---------- */
if (!saknarAdress) {
loadData().then(() => { if (me && !G) enter() }).catch(() => { $('loadMsg').textContent = 'Kunde inte ladda ordlistan. Ladda om sidan.' });
if (me) { show('start'); renderStart(); } else showLogin();
}
