/* 擂台共用引擎 — 對決邏輯
 * 君王擂台、詞人擂台共用這一份；每個擂台在自己的 HTML 裡先設定 window.SHOWDOWN_CONFIG，
 * 指定資料檔、儲存空間前綴、稱呼與時代順序。人物資料一律放在各自的 JSON。
 */
(function(){

const CFG = Object.assign({
  dataUrl: 'assets/君王擂台/monarchs.json',
  storagePrefix: 'monarch-showdown',
  dataFile: 'monarchs.json',
  noun: '帝王',                                    // 「N 位帝王」「參戰 N 位帝王」
  nounFull: '君王',                                // 「至少保留 2 位君王」
  fallbackLines: ['{name}：這第一，朕收下了。', '排名有終，史筆無盡。'],
  stampText: '擁立',                               // 蓋在勝方卡片上的印文
  eraOrder: ['商','周','秦','漢','魏晉南北朝','隋','唐','五代十國','宋','元','明','清']
}, window.SHOWDOWN_CONFIG || {});

const DATA_URL = CFG.dataUrl;
const STORAGE_KEY = CFG.storagePrefix + ':ratings-v2';
const DATA_KEY = CFG.storagePrefix + ':data-v2';
const PICK_KEY = CFG.storagePrefix + ':picked-v1';

// 選角畫面的時代排序；資料裡沒對上的 era 會排在最後
const ERA_ORDER = CFG.eraOrder;

const START_RATING = 1500;
const K = 24;
const SENTIMENT_DELTA = 6;
const MIN_SEEN = 3;          // 每位參賽者至少要被抽到幾次，排名才算有依據
const TYPE_SPEED = 45;       // 對話框打字速度 (ms/字)

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let MONARCHS = [];           // 資料庫裡所有人
let SEED_MONARCHS = [];      // 從資料 JSON 讀到的原始名單
let picked = new Set();      // 玩家勾選、實際會上場的 id

let ratings = {};            // id -> {rating, wins, losses, bothLike, bothDislike, seen}
let prevPairKey = null;
let currentA = null, currentB = null;
let totalVotes = 0;
let round = 1;
let lastCheckpoint = 0;
let busy = false;

const $ = id => document.getElementById(id);

/* ---------- 儲存 ---------- */

function lsGet(key){
  try{ return localStorage.getItem(key); }catch(e){ return null; }
}
function lsSet(key, value){
  try{ localStorage.setItem(key, value); }catch(e){ /* 無痕模式等情況：不存也能玩 */ }
}

function normalize(m){
  return {
    id: m.id,
    name: m.name || '',
    era: m.era || '其他',
    dynasty: m.dynasty || '',
    years: m.years || '',
    desc: m.desc || '',
    img: m.img || '',
    lines: Array.isArray(m.lines) ? m.lines.filter(Boolean) : []
  };
}

async function loadSeed(){
  const res = await fetch(DATA_URL, {cache:'no-cache'});
  if(!res.ok) throw new Error(res.status + ' ' + res.statusText);
  const json = await res.json();
  const list = Array.isArray(json) ? json : (json.monarchs || json.poets || json.people);
  if(!Array.isArray(list) || list.length < 2) throw new Error(CFG.dataFile + ' 格式不正確');
  const used = new Set();
  return list.map(m => {
    const item = normalize(m);
    if(!item.id || used.has(item.id)) item.id = generateId(item.name, used);
    else used.add(item.id);
    return item;
  });
}

function loadCustomData(){
  const raw = lsGet(DATA_KEY);
  if(!raw) return null;
  try{
    const parsed = JSON.parse(raw);
    if(Array.isArray(parsed) && parsed.length >= 2) return parsed.map(normalize);
  }catch(e){ /* 壞掉的本機資料就忽略 */ }
  return null;
}

function saveData(){ lsSet(DATA_KEY, JSON.stringify(MONARCHS)); }
function saveState(){ lsSet(STORAGE_KEY, JSON.stringify({ratings, totalVotes, round, lastCheckpoint})); }

function loadState(){
  const raw = lsGet(STORAGE_KEY);
  if(raw){
    try{
      const parsed = JSON.parse(raw);
      ratings = parsed.ratings || {};
      totalVotes = parsed.totalVotes || 0;
      round = parsed.round || 1;
      lastCheckpoint = parsed.lastCheckpoint || 0;
    }catch(e){ ratings = {}; }
  }
  initRatings();
}

/* ---------- 選角（誰要上場） ---------- */

// 回傳 true 代表讀到玩家存過的選擇，false 代表這是第一次玩（預設全選）
function loadPicked(){
  const raw = lsGet(PICK_KEY);
  if(raw){
    try{
      const arr = JSON.parse(raw);
      if(Array.isArray(arr)){
        const valid = arr.filter(id => MONARCHS.some(m => m.id === id));
        if(valid.length >= 2){
          picked = new Set(valid);
          return true;
        }
      }
    }catch(e){ /* 壞掉的本機資料就當成沒選過 */ }
  }
  picked = new Set(MONARCHS.map(m => m.id));
  return false;
}

function savePicked(){ lsSet(PICK_KEY, JSON.stringify([...picked])); }

// 實際參戰名單：對決、排行榜、結算、穩定場數都以這份為準
function activeMonarchs(){ return MONARCHS.filter(m => picked.has(m.id)); }

function defaultEntry(){
  return {rating: START_RATING, wins:0, losses:0, bothLike:0, bothDislike:0, seen:0};
}

function initRatings(){
  MONARCHS.forEach(m => {
    if(!ratings[m.id]) ratings[m.id] = defaultEntry();
    else if(typeof ratings[m.id].seen !== 'number') ratings[m.id].seen = 0;
  });
}

function slugify(name){
  const base = String(name).trim().toLowerCase().replace(/[^a-z0-9一-龥]+/g,'-').replace(/^-+|-+$/g,'');
  return base || 'monarch';
}

function generateId(name, usedIds){
  let id = slugify(name);
  let i = 1;
  while(usedIds.has(id)){ id = slugify(name) + '-' + (++i); }
  usedIds.add(id);
  return id;
}

/* ---------- 穩定次數：跟人數綁在一起 ---------- */

// 要排出穩定名次，需要的場數隨人數成長：
//   1. 排序本身大約需要 n·log2(n) 次比較
//   2. 每位參賽者至少要被抽到 MIN_SEEN 次，一場涵蓋兩人 → n·MIN_SEEN/2 場
// 取兩者較大值。
function targetVotes(){
  const n = activeMonarchs().length;
  if(n < 2) return 0;
  return Math.max(Math.ceil(n * MIN_SEEN / 2), Math.ceil(n * Math.log2(n)));
}

function avgPerMonarch(target){
  const n = activeMonarchs().length || 1;
  return Math.round((target * 2 / n) * 10) / 10;
}

/* ---------- 對決 ---------- */

// 優先讓「被比較次數最少」的人上場，人越多越需要平均曝光
function pickPair(){
  const pool = activeMonarchs().sort((x,y) => {
    const d = ratings[x.id].seen - ratings[y.id].seen;
    return d !== 0 ? d : Math.random() - 0.5;
  });
  const headSize = Math.max(2, Math.ceil(pool.length / 2));
  let a, b, key, attempts = 0;
  do{
    a = pool[Math.floor(Math.random() * headSize)];
    b = pool[Math.floor(Math.random() * pool.length)];
    key = [a.id, b.id].sort().join('|');
    attempts++;
  } while((a.id === b.id || key === prevPairKey) && attempts < 40);
  prevPairKey = key;
  return [a, b];
}

function glyphOf(m){
  return (m.name || '？').trim().charAt(0);
}

function fillPortrait(el, m, cls){
  el.innerHTML = '';
  if(m.img){
    const img = document.createElement('img');
    img.src = m.img;
    img.alt = m.name;
    img.addEventListener('error', () => {
      img.remove();
      el.appendChild(makeGlyph(m, cls));
    });
    el.appendChild(img);
  }else{
    el.appendChild(makeGlyph(m, cls));
  }
}

function makeGlyph(m, cls){
  const span = document.createElement('span');
  if(cls) span.className = cls;
  span.textContent = glyphOf(m);
  return span;
}

function renderCard(side, m){
  fillPortrait($('portrait'+side), m, '');
  $('dynasty'+side).textContent = m.dynasty + (m.years ? ' · ' + m.years : '');
  $('name'+side).textContent = m.name;
  $('years'+side).textContent = '';
  $('desc'+side).textContent = m.desc;
}

function renderRound(){
  const target = targetVotes();
  $('roundNum').textContent = round;
  $('totalVotes').textContent = totalVotes;
  $('targetVotes').textContent = target;
  const pct = target ? Math.min(100, Math.round((totalVotes / target) * 100)) : 0;
  $('progressFill').style.width = pct + '%';
  $('scaleNote').textContent =
    `上場 ${activeMonarchs().length} 位${CFG.noun}（共 ${MONARCHS.length} 位）→ 約需 ${target} 場才會穩定` +
    `（每位平均被比較 ${avgPerMonarch(target)} 次）`;
}

function maybeShowCheckpoint(){
  const target = targetVotes();
  if(target > 0 && totalVotes - lastCheckpoint >= target){
    lastCheckpoint = totalVotes;
    saveState();
    $('overlayText').innerHTML =
      `你已經評了 <b>${totalVotes}</b> 場。<br>` +
      `${activeMonarchs().length} 位${CFG.noun}需要約 ${target} 場（每位平均 ${avgPerMonarch(target)} 次）才能排出穩定名次，` +
      `目前的排行榜已具參考性。要看結算，還是繼續評下去？`;
    $('overlay').classList.add('show');
  }
}

function newDuel(){
  const [a,b] = pickPair();
  currentA = a; currentB = b;
  renderCard('A', a);
  renderCard('B', b);
  renderRound();
  const cardA = $('cardA'), cardB = $('cardB');
  [cardA, cardB].forEach(c => {
    c.classList.remove('dim','fading');
    c.classList.add('entering');
  });
  ['A','B'].forEach(s => {
    const st = $('stamp'+s);
    st.classList.remove('show');
    st.textContent = CFG.stampText;
    st.style.color = '';
    st.style.borderColor = '';
  });
  setTimeout(()=>{
    cardA.classList.remove('entering');
    cardB.classList.remove('entering');
  }, 400);
}

function eloUpdate(winnerId, loserId){
  const w = ratings[winnerId], l = ratings[loserId];
  const expectedW = 1/(1+Math.pow(10,(l.rating - w.rating)/400));
  const expectedL = 1 - expectedW;
  w.rating = Math.round(w.rating + K*(1-expectedW));
  l.rating = Math.round(l.rating + K*(0-expectedL));
  w.wins++; l.losses++;
  w.seen++; l.seen++;
}

function sentimentUpdate(idA, idB, positive){
  const a = ratings[idA], b = ratings[idB];
  const delta = positive ? SENTIMENT_DELTA : -SENTIMENT_DELTA;
  a.rating = Math.max(800, Math.round(a.rating + delta));
  b.rating = Math.max(800, Math.round(b.rating + delta));
  if(positive){ a.bothLike++; b.bothLike++; } else { a.bothDislike++; b.bothDislike++; }
  a.seen++; b.seen++;
}

function transitionToNext(){
  round++;
  totalVotes++;
  saveState();
  if($('board').classList.contains('show')) renderBoard();
  const cardA = $('cardA'), cardB = $('cardB');
  const delay = reduceMotion ? 0 : 480;
  cardA.classList.add('fading');
  cardB.classList.add('fading');
  setTimeout(()=>{
    newDuel();
    busy = false;
    maybeShowCheckpoint();
  }, delay);
}

function choose(side){
  if(busy) return;
  busy = true;
  const winner = side === 'A' ? currentA : currentB;
  const loser = side === 'A' ? currentB : currentA;
  eloUpdate(winner.id, loser.id);

  $('stamp'+side).classList.add('show');
  $('card'+(side==='A'?'B':'A')).classList.add('dim');

  transitionToNext();
}

function bothSentiment(positive){
  if(busy) return;
  busy = true;
  sentimentUpdate(currentA.id, currentB.id, positive);

  ['A','B'].forEach(s => {
    const st = $('stamp'+s);
    st.textContent = positive ? '喜' : '厭';
    st.style.color = positive ? 'var(--jade-soft)' : 'var(--faded)';
    st.style.borderColor = positive ? 'var(--jade-soft)' : 'var(--faded)';
    st.classList.add('show');
  });

  transitionToNext();
}

/* ---------- 排行榜 ---------- */

function sortedMonarchs(){
  return activeMonarchs().sort((x,y) => ratings[y.id].rating - ratings[x.id].rating);
}

function escapeHtml(s){
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function renderBoard(){
  const sorted = sortedMonarchs();
  const rowsEl = $('rows');
  rowsEl.innerHTML = '';
  sorted.forEach((m, i) => {
    const r = ratings[m.id];
    const rank = i+1;
    const rankClass = rank===1?'top1':rank===2?'top2':rank===3?'top3':'';
    const row = document.createElement('div');
    row.className = 'row' + (rank===1 ? ' champion' : '');
    row.innerHTML = `
      <div class="rank ${rankClass}">${rank}</div>
      <div>
        <div class="row-name">${rank===1 ? '<span class="crown">👑</span>' : ''}${escapeHtml(m.name)}</div>
        <div class="row-sub">${escapeHtml(m.dynasty)} · ${escapeHtml(m.years)}</div>
      </div>
      <div style="text-align:right">
        <div class="row-rating">${r.rating}</div>
        <div class="row-stats">${r.wins}勝 ${r.losses}敗 · ${r.bothLike}同好 ${r.bothDislike}同厭 · 出場${r.seen}</div>
      </div>
    `;
    rowsEl.appendChild(row);
  });
  $('boardCount').textContent = '參戰 '+sorted.length+' 位'+CFG.noun+' · 已評 '+totalVotes+' 次';
}

/* ---------- 結算畫面 ---------- */

let dialogLines = [];
let dialogIndex = 0;
let typeTimer = null;
let typing = false;

function fallbackLines(m){
  return CFG.fallbackLines.map(t => t.replace('{name}', m.name));
}

function buildFinale(){
  const sorted = sortedMonarchs();
  const champ = sorted[0];
  const r = ratings[champ.id];
  const target = targetVotes();

  $('finaleSub').textContent =
    `${sorted.length} 位${CFG.noun} · 已評 ${totalVotes} / ${target} 場 · ` +
    (totalVotes >= target ? '名次已趨穩定' : `再 ${target - totalVotes} 場名次才會穩定`);

  const portrait = $('finalePortrait');
  const plate = portrait.querySelector('.finale-plate');
  portrait.innerHTML = '';
  fillPortrait(portrait, champ, 'glyph');
  portrait.appendChild(plate);

  $('finaleName').textContent = champ.name;
  $('finaleMeta').textContent = `${champ.dynasty}${champ.years ? ' · ' + champ.years : ''} · 評分 ${r.rating}（${r.wins}勝 ${r.losses}敗）`;

  $('dialogName').textContent = champ.name;
  dialogLines = (champ.lines && champ.lines.length) ? champ.lines.slice() : fallbackLines(champ);
  dialogIndex = 0;
  typeLine(dialogLines[0]);

  const runner = $('runnerUp');
  runner.innerHTML = '';
  sorted.slice(1,3).forEach((m, i) => {
    const el = document.createElement('div');
    el.className = 'runner';
    el.innerHTML = `
      <div class="r-rank">第 ${i+2} 名</div>
      <div class="r-name">${escapeHtml(m.name)}</div>
      <div class="r-rating">評分 ${ratings[m.id].rating}</div>
    `;
    runner.appendChild(el);
  });

  fireConfetti();
}

function typeLine(text){
  clearInterval(typeTimer);
  const el = $('dialogText');
  const next = $('dialogNext');
  next.textContent = dialogIndex >= dialogLines.length - 1 ? '↻' : '▼';
  if(reduceMotion){
    el.textContent = text;
    typing = false;
    return;
  }
  typing = true;
  el.innerHTML = '<span class="typed"></span><span class="dialog-caret"></span>';
  const typed = el.querySelector('.typed');
  let i = 0;
  typeTimer = setInterval(()=>{
    typed.textContent = text.slice(0, ++i);
    if(i >= text.length){
      clearInterval(typeTimer);
      typing = false;
      const caret = el.querySelector('.dialog-caret');
      if(caret) caret.remove();
    }
  }, TYPE_SPEED);
}

function advanceDialog(){
  if(!dialogLines.length) return;
  if(typing){
    clearInterval(typeTimer);
    typing = false;
    $('dialogText').textContent = dialogLines[dialogIndex];
    return;
  }
  dialogIndex = (dialogIndex + 1) % dialogLines.length;
  typeLine(dialogLines[dialogIndex]);
}

function stopDialog(){
  clearInterval(typeTimer);
  typing = false;
}

/* ---------- 彩帶 ---------- */

function fireConfetti(){
  const layer = $('confettiLayer');
  layer.innerHTML = '';
  if(reduceMotion) return;
  const colors = ['var(--gold)','var(--seal-red)','var(--jade-soft)','var(--gold-soft)','var(--parchment)'];
  for(let i=0;i<46;i++){
    const el = document.createElement('div');
    el.className = 'confetti-piece';
    const size = 6 + Math.random()*6;
    el.style.left = (Math.random()*100)+'%';
    el.style.setProperty('--drift', Math.round((Math.random()-0.5)*160)+'px');
    el.style.setProperty('--rot', Math.round(Math.random()*360)+'deg');
    el.style.width = size+'px';
    el.style.height = (size*0.4)+'px';
    el.style.background = colors[Math.floor(Math.random()*colors.length)];
    el.style.animationDelay = (Math.random()*0.5)+'s';
    el.style.animationDuration = (1.8 + Math.random()*1.3)+'s';
    layer.appendChild(el);
  }
  setTimeout(()=>{ layer.innerHTML=''; }, 3400);
}

/* ---------- 點將錄（選角畫面） ---------- */

const openEras = new Set();   // 展開中的時代

function groupByEra(){
  const map = new Map();
  MONARCHS.forEach(m => {
    const era = m.era || '其他';
    if(!map.has(era)) map.set(era, []);
    map.get(era).push(m);
  });
  const rank = era => {
    const i = ERA_ORDER.indexOf(era);
    return i < 0 ? ERA_ORDER.length : i;
  };
  return [...map.entries()].sort((a,b) => rank(a[0]) - rank(b[0]));
}

function makePick(m){
  const label = document.createElement('label');
  label.className = 'pick';
  label.dataset.id = m.id;
  const glyph = m.img
    ? `<span class="pick-glyph"><img src="${escapeAttr(m.img)}" alt=""></span>`
    : `<span class="pick-glyph">${escapeHtml(glyphOf(m))}</span>`;
  label.innerHTML = `
    <input type="checkbox">
    ${glyph}
    <span class="pick-text">
      <span class="pick-name">${escapeHtml(m.name)}</span>
      <span class="pick-sub">${escapeHtml(m.dynasty)}${m.years ? ' · ' + escapeHtml(m.years) : ''}</span>
    </span>
  `;
  label.querySelector('input').addEventListener('change', (e) => {
    if(e.target.checked) picked.add(m.id); else picked.delete(m.id);
    savePicked();
    syncRosterUI();
  });
  return label;
}

function renderRoster(){
  const list = $('eraList');
  list.innerHTML = '';
  groupByEra().forEach(([era, members]) => {
    const block = document.createElement('div');
    block.className = 'era' + (openEras.has(era) ? ' open' : '');
    block.dataset.era = era;

    const head = document.createElement('div');
    head.className = 'era-head';
    head.innerHTML = `
      <button type="button" class="era-toggle">
        <span class="era-caret">▶</span>
        <span>${escapeHtml(era)}</span>
        <span class="era-count"></span>
      </button>
      <label class="era-check-label"><input type="checkbox" class="era-check">整代</label>
    `;

    const body = document.createElement('div');
    body.className = 'era-body';
    members.forEach(m => body.appendChild(makePick(m)));

    head.querySelector('.era-toggle').addEventListener('click', () => {
      if(openEras.has(era)) openEras.delete(era); else openEras.add(era);
      block.classList.toggle('open');
    });
    head.querySelector('.era-check').addEventListener('change', (e) => {
      members.forEach(m => { if(e.target.checked) picked.add(m.id); else picked.delete(m.id); });
      savePicked();
      syncRosterUI();
    });

    block.appendChild(head);
    block.appendChild(body);
    list.appendChild(block);
  });
  const blocks = [...list.querySelectorAll('.era')];
  $('expandAll').textContent =
    (blocks.length && blocks.every(b => b.classList.contains('open'))) ? '收合全部' : '展開全部';
  syncRosterUI();
}

function syncRosterUI(){
  document.querySelectorAll('#eraList .era').forEach(block => {
    const picks = [...block.querySelectorAll('.pick')];
    let on = 0;
    picks.forEach(p => {
      const checked = picked.has(p.dataset.id);
      p.querySelector('input').checked = checked;
      p.classList.toggle('on', checked);
      if(checked) on++;
    });
    block.querySelector('.era-count').textContent = `${on} / ${picks.length}`;
    block.classList.toggle('some', on > 0 && on < picks.length);
    const box = block.querySelector('.era-check');
    box.checked = picks.length > 0 && on === picks.length;
    box.indeterminate = on > 0 && on < picks.length;
  });

  const n = picked.size;
  $('rosterCount').innerHTML = `已選 <b>${n}</b> / ${MONARCHS.length} 位`;
  const ok = n >= 2;
  $('startBtn').disabled = !ok;
  $('rosterHint').textContent = ok
    ? `${n} 位上場 → 約需 ${targetVotes()} 場才能排出穩定名次`
    : '至少要選 2 位才能開始對決';
}

function setAllPicked(on){
  picked = on ? new Set(MONARCHS.map(m => m.id)) : new Set();
  savePicked();
  syncRosterUI();
}

function toggleAllEras(){
  const blocks = [...document.querySelectorAll('#eraList .era')];
  const allOpen = blocks.every(b => b.classList.contains('open'));
  blocks.forEach(b => {
    b.classList.toggle('open', !allOpen);
    if(allOpen) openEras.delete(b.dataset.era); else openEras.add(b.dataset.era);
  });
  $('expandAll').textContent = allOpen ? '展開全部' : '收合全部';
}

function startDuels(){
  if(picked.size < 2) return;
  savePicked();
  prevPairKey = null;
  newDuel();
  showView('duel');
}

/* ---------- 畫面切換 ---------- */

let currentView = 'duel';

function showView(name){
  if(currentView === 'finale' && name !== 'finale') stopDialog();
  currentView = name;
  $('duelView').style.display = name === 'duel' ? 'block' : 'none';
  $('roster').classList.toggle('show', name === 'roster');
  $('finale').classList.toggle('show', name === 'finale');
  $('board').classList.toggle('show', name === 'board');
  $('editView').classList.toggle('show', name === 'edit');
  $('toggleBoard').textContent = name === 'board' ? '返回對決' : '查看排行榜';
  if(name === 'duel'){
    // 名單可能在選角畫面被改過，場上的人若已落選就重抽
    if(!currentA || !currentB || !picked.has(currentA.id) || !picked.has(currentB.id)) newDuel();
    else renderRound();
  }
  if(name === 'roster') renderRoster();
  if(name === 'board') renderBoard();
  if(name === 'finale') buildFinale();
  if(name === 'edit') renderEditRows();
  window.scrollTo({top:0, behavior: reduceMotion ? 'auto' : 'smooth'});
}

function hideOverlay(){ $('overlay').classList.remove('show'); }

/* ---------- 資料編輯 ---------- */

function escapeAttr(s){
  return String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
}

function makeEditRow(m){
  const row = document.createElement('div');
  row.className = 'edit-row';
  row.dataset.id = m ? m.id : '';
  row.innerHTML = `
    <input type="text" placeholder="姓名，例：唐太宗 李世民" value="${m ? escapeAttr(m.name) : ''}" data-field="name">
    <input type="text" placeholder="時代（選角分組）" value="${m ? escapeAttr(m.era) : ''}" data-field="era">
    <input type="text" placeholder="朝代" value="${m ? escapeAttr(m.dynasty) : ''}" data-field="dynasty">
    <input type="text" placeholder="年份" value="${m ? escapeAttr(m.years) : ''}" data-field="years">
    <input type="text" placeholder="一句話簡介" value="${m ? escapeAttr(m.desc) : ''}" data-field="desc">
    <input type="text" placeholder="圖片路徑（可留空）" value="${m ? escapeAttr(m.img) : ''}" data-field="img">
    <input type="text" placeholder="奪冠台詞，用 | 分隔多句" value="${m ? escapeAttr((m.lines||[]).join(' | ')) : ''}" data-field="lines">
    <button type="button" class="del-row" title="刪除">×</button>
  `;
  row.querySelector('.del-row').addEventListener('click', () => row.remove());
  return row;
}

function renderEditRows(){
  const container = $('editRows');
  container.innerHTML = '';
  MONARCHS.forEach(m => container.appendChild(makeEditRow(m)));
}

function collectEditRows(){
  const usedIds = new Set();
  const newList = [];
  [...document.querySelectorAll('#editRows .edit-row')].forEach(row => {
    const val = f => row.querySelector(`[data-field="${f}"]`).value.trim();
    const name = val('name');
    if(!name) return; // 空白列直接略過
    let id = row.dataset.id;
    if(id && !usedIds.has(id)) usedIds.add(id);
    else id = generateId(name, usedIds);
    newList.push({
      id,
      name,
      era: val('era') || '其他',
      dynasty: val('dynasty'),
      years: val('years'),
      desc: val('desc'),
      img: val('img'),
      lines: val('lines').split('|').map(s => s.trim()).filter(Boolean)
    });
  });
  return newList;
}

function saveEditData(){
  const newList = collectEditRows();
  if(newList.length < 2){
    alert(`至少需要保留 2 位${CFG.nounFull}，才能進行對決。`);
    return;
  }
  const knownIds = new Set(MONARCHS.map(m => m.id));
  MONARCHS = newList;
  // 保留原本的勾選；新加的人預設上場
  picked = new Set(MONARCHS.filter(m => picked.has(m.id) || !knownIds.has(m.id)).map(m => m.id));
  if(picked.size < 2) picked = new Set(MONARCHS.map(m => m.id));
  savePicked();
  initRatings();
  saveData();
  saveState();
  prevPairKey = null;
  renderEditRows();
  renderRound();       // 人數變了 → 穩定所需場數跟著變
  newDuel();
  showView('board');
}

function exportData(){
  const payload = {
    version: 3,
    note: 'era 決定選角畫面的時代分組（順序見各擂台 HTML 的 SHOWDOWN_CONFIG.eraOrder）；img 為相對於「互動遊戲/」資料夾的路徑，可留空；lines 是奪冠後在對話框說的話。',
    monarchs: collectEditRows()
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {type:'application/json'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = CFG.dataFile;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href), 1000);
}

function restoreDefaultData(){
  if(!confirm(`確定要還原成 ${CFG.dataFile} 裡的 ${SEED_MONARCHS.length} 位${CFG.nounFull}資料嗎？你自行新增或修改的內容會被覆蓋。`)) return;
  MONARCHS = SEED_MONARCHS.map(m => ({...m}));
  picked = new Set(MONARCHS.map(m => m.id));
  savePicked();
  initRatings();
  saveData();
  saveState();
  prevPairKey = null;
  renderEditRows();
  renderRound();
  newDuel();
}

function resetAll(){
  if(!confirm('確定要清除所有評分並重新開始嗎？此動作無法復原。')) return;
  ratings = {};
  totalVotes = 0;
  round = 1;
  lastCheckpoint = 0;
  initRatings();
  saveState();
  hideOverlay();
  newDuel();
  showView('duel');
}

/* ---------- 事件 ---------- */

$('cardA').addEventListener('click', () => choose('A'));
$('cardB').addEventListener('click', () => choose('B'));
document.querySelectorAll('.enthrone').forEach(btn=>{
  btn.addEventListener('click', (e)=>{ e.stopPropagation(); choose(btn.dataset.side); });
});
$('cardA').addEventListener('keydown', (e)=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); choose('A'); }});
$('cardB').addEventListener('keydown', (e)=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); choose('B'); }});
$('bothLike').addEventListener('click', ()=>bothSentiment(true));
$('bothDislike').addEventListener('click', ()=>bothSentiment(false));

$('toggleBoard').addEventListener('click', ()=> showView(currentView === 'board' ? 'duel' : 'board'));
$('rosterBtn').addEventListener('click', ()=> showView('roster'));
$('startBtn').addEventListener('click', startDuels);
$('pickAll').addEventListener('click', ()=> setAllPicked(true));
$('pickNone').addEventListener('click', ()=> setAllPicked(false));
$('expandAll').addEventListener('click', toggleAllEras);
$('finaleBtn').addEventListener('click', ()=> showView('finale'));
$('finaleBoardBtn').addEventListener('click', ()=> showView('board'));
$('finaleBackBtn').addEventListener('click', ()=> showView('duel'));
$('boardFinaleBtn').addEventListener('click', ()=> showView('finale'));
$('editBtn').addEventListener('click', ()=> showView('edit'));
$('backFromEdit').addEventListener('click', ()=> showView('board'));
$('resetBtn').addEventListener('click', resetAll);
$('addRowBtn').addEventListener('click', ()=> $('editRows').appendChild(makeEditRow(null)));
$('saveDataBtn').addEventListener('click', saveEditData);
$('exportBtn').addEventListener('click', exportData);
$('restoreDefaultBtn').addEventListener('click', restoreDefaultData);

$('dialogBox').addEventListener('click', advanceDialog);
$('dialogBox').addEventListener('keydown', (e)=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); advanceDialog(); }});

$('overlayShowFinale').addEventListener('click', ()=>{ hideOverlay(); showView('finale'); });
$('overlayContinue').addEventListener('click', hideOverlay);

/* ---------- 啟動 ---------- */

(async function init(){
  try{
    SEED_MONARCHS = await loadSeed();
  }catch(e){
    console.error(`讀取 ${CFG.dataFile} 失敗：`, e);
    document.querySelector('.wrap').insertAdjacentHTML('afterbegin',
      `<p style="color:var(--danger); text-align:center; font-size:13px;">讀取人物資料 (${DATA_URL}) 失敗：${escapeHtml(e.message)}</p>`);
    SEED_MONARCHS = [];
  }
  const custom = loadCustomData();
  MONARCHS = (custom && custom.length >= 2) ? custom : SEED_MONARCHS.map(m => ({...m}));
  if(MONARCHS.length < 2){
    $('duelView').innerHTML = `<p class="hint">沒有足夠的${CFG.nounFull}資料，無法開始對決。</p>`;
    return;
  }
  const hadPick = loadPicked();
  loadState();
  if(hadPick && activeMonarchs().length >= 2){
    newDuel();                 // 之前選過人了，直接接著打
  }else{
    renderRound();
    showView('roster');        // 第一次玩：先問你跟誰熟
  }
})();

})();
