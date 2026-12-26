import { plantGarden } from './garden.js?v=17';
import { showPlum } from './plum.js?v=3';
import { applyTones, layOutPoems, markRhymes, shrinkExtras } from './poem-tones.js?v=13';
import { takeNotes, createNotes, wantsMargin, FOLD_ICON } from './notes.js?v=5';
import { callStickman, YANG_HEAD } from './stickman.js?v=32';
import { AT_ABOUT } from './stickman-lines.js?v=4';
import { festivalsOn, noBirthdayToday } from './festival.js?v=2';

const KIND_LABEL = { document: '設定', image: '圖片' };

const content = document.getElementById('content');
const sidebar = document.getElementById('sidebar');
const sidebarList = document.getElementById('sidebar-list');
const topbar = document.querySelector('.topbar');
const menuButton = document.getElementById('menu-button');
const sidebarToggle = document.getElementById('sidebar-toggle');
const themeButton = document.getElementById('theme-button');
const searchInput = document.getElementById('search-input');

let items = [];
let blurbs = new Map(); // 故事集名稱 → 一句簡介
let picks = []; // 精選推薦的篇名
let festivals = []; // 節日.md 的每一行
let currentPath = '';
let readerNotes = null; // 註解，沒有註解就沒有
let renderId = 0; // 換頁時加一，讓還在下載的舊頁面知道自己過期了

// ---------- 小工具 ----------

const escapeHtml = text => String(text).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const encodePath = path => path.split('/').map(encodeURIComponent).join('/');
const pageLink = path => '#/' + encodePath(path);
const pickRandom = list => list[Math.floor(Math.random() * list.length)];
const ofType = type => visibleItems().filter(item => item.type === type);
const folderOf = path => path.split('/').slice(0, -1).join('/');
const formatNumber = n => n.toLocaleString('zh-Hant');

// 資料夾前面的「014-」只用來排序，畫面和網址都不顯示
const hideNumbers = path => path.replace(/(^|\/)\d+-(?=[^/]*\/)/g, '$1');
const itemLink = item => pageLink(hideNumbers(item.path));

function normalizeItem(raw) {
    const fileName = raw.path.split('/').pop();
    let name = raw.title || fileName.replace(/\.[^.]+$/, '');
    // 檔名只有數字時看不出是哪一部，前面補上資料夾名
    if (/^\d+$/.test(name)) name = `${raw.path.split('/').at(-2).replace(/^\d+-/, '')} ${name}`;
    const isPlaceholder = raw.description === `關於 ${fileName} 的簡要說明。`;
    return {
        ...raw,
        book: raw.book && raw.book.replace(/^\d+-/, ''),
        tags: raw.tags || [],
        collections: raw.collections || [],
        // 設定都列在「設定」欄底下，名稱不必再寫一次「設定」
        title: raw.type === 'document' ? name.replace(/(?!^)設定$/, '') : name,
        description: isPlaceholder ? '' : raw.description || ''
    };
}

// index.html 一開頭就先去抓的檔案，這裡直接接手，不用等程式載完才開始抓
function early(file) {
    const waiting = window.earlyFiles?.[file];
    if (waiting) delete window.earlyFiles[file];
    return waiting || fetch(encodePath(file), { cache: 'no-cache' });
}
async function loadJson(file) {
    const response = await early(file);
    if (!response.ok) throw new Error(`讀不到 ${file}`);
    return response.json();
}
// 網站一開始要用的四個檔：文章清單，和三個使用者自己寫的清單檔
const SITE_FILES = ['metadata.json', '故事集簡介.md', '精選推薦.md', '節日.md'];
// 清單檔取出每一行「- 」後面的字
const listOf = text => [...text.matchAll(/^- (.+?)\s*$/gm)].map(([, line]) => line);
function useSiteData([metadata, blurbText, pickText, festivalText]) {
    festivals = listOf(festivalText);
    items = JSON.parse(metadata).map(normalizeItem);
    // 故事集簡介.md 的每一行是「名稱：簡介」
    blurbs = new Map(listOf(blurbText).filter(line => line.includes('：')).map(line => [line.slice(0, line.indexOf('：')), line.slice(line.indexOf('：') + 1)]));
    picks = listOf(pickText);
}
// 上次讀到的先存在讀者的瀏覽器，下次一打開就能先用
function savedSiteData() {
    try {
        const saved = JSON.parse(localStorage.getItem('siteData'));
        return Array.isArray(saved) && saved.length === SITE_FILES.length && saved.every(text => typeof text === 'string') ? saved : null;
    } catch { return null; }
}
function saveSiteData(texts) {
    try { localStorage.setItem('siteData', JSON.stringify(texts)); } catch { /* 存不下就算了，下次照常用抓的 */ }
}

// ---------- 設定預設藏起來 ----------

// 只記在這次開啟的分頁，下次再來又是藏起來的
const isPeeking = () => sessionStorage.getItem('peek') === 'yes';
const isHidden = item => item.type === 'document' && !isPeeking();
// 遊戲不出現在網站任何地方，只保留舊的分享連結能轉過去
// 放在「插圖」資料夾裡的圖只出現在用到它的文章裡，不列進目錄、圖庫和搜尋
const isIllustration = item => item.type === 'image' && item.path.split('/').includes('插圖');
const visibleItems = () => items.filter(item => item.type !== 'webpage' && !isHidden(item) && !isIllustration(item));
const peekButton = () => items.some(item => item.type === 'document')
    ? `<button class="peek-button" data-action="peek">${isPeeking() ? '把設定藏回去' : '我想偷看設定'}</button>`
    : '';

// 可以收合的區塊，收合的狀態記在瀏覽器
const closedSections = () => JSON.parse(localStorage.getItem('closedSections') || '[]');
const foldTitle = open => open ? '收合' : '展開';
const fold = (key, heading, body) => {
    const open = !closedSections().includes(key);
    return `<details data-section="${escapeHtml(key)}"${open ? ' open' : ''}><summary title="${foldTitle(open)}">${heading}<span class="fold-icon">${FOLD_ICON}</span></summary>${body}</details>`;
};

// 設定先分世界觀（和故事集同一套名稱）；沒寫類別的直接列在世界觀底下，人物等類別再分一層
function settingKinds(list, key) {
    const links = part => `<ul>${part.map(item =>
        `<li><a href="${itemLink(item)}"${item.path === currentPath ? ' aria-current="page"' : ''}>${escapeHtml(item.title)}</a></li>`).join('')}</ul>`;
    const loose = list.filter(item => !item.group);
    const kinds = [...Map.groupBy(list.filter(item => item.group), item => item.group)].sort(([a], [b]) => (b === '人物') - (a === '人物'));
    return `<div class="setting-kinds">${loose.length ? links(loose) : ''}${kinds.map(([kind, part]) => fold(`${key}/${kind}`, `<h4>${escapeHtml(kind)}</h4>`, links(part))).join('')}</div>`;
}
function settingsTree(documents) {
    const worlds = new Map();
    for (const item of documents) {
        for (const name of item.collections.length ? item.collections : [NO_COLLECTION]) {
            if (!worlds.has(name)) worlds.set(name, []);
            worlds.get(name).push(item);
        }
    }
    return [...worlds].map(([name, list]) => fold(`設定/${name}`, `<h3>${escapeHtml(name)}</h3>`, settingKinds(list, `設定/${name}`))).join('');
}

const PEOPLE_PAGE = '所有人物';
const isPerson = item => item.type === 'document' && item.group === '人物';

async function togglePeek() {
    sessionStorage.setItem('peek', isPeeking() ? 'no' : 'yes');
    const current = items.find(item => item.path === currentPath);
    // 正在看小說或圖片時只更新左邊，不打斷閱讀位置
    if (current && current.type !== 'document') return renderSidebar();
    const scroll = window.scrollY;
    const menuOpen = sidebar.classList.contains('open');
    await route();
    window.scrollTo(0, scroll);
    if (menuOpen) menuButton.click();
}

// ---------- 分類與推薦 ----------

const NO_COLLECTION = '未分類';
const collectionLink = name => pageLink(`故事集/${name}`);
const collectionNames = item => item.collections.join('、');
const inCollection = (item, name) => name === NO_COLLECTION ? !item.collections.length : item.collections.includes(name);

// 正劇是有章節順序的作品；其他資料夾各是一本小書；番外看資料夾名稱；其餘是單篇
const isMain = item => Boolean(item.series) && !item.book;
const isExtra = item => !isMain(item) && item.path.split('/').some(folder => folder.startsWith('番外'));
const partRank = item => isMain(item) ? 0 : item.book ? 3 : isExtra(item) ? 1 : 2;
// 詞依詞牌排（小令、中調、長調），不是詞的排最後
const tuneOrder = item => item.tune ? item.tune.order : 999;
const byReadingOrder = (a, b) => partRank(a) - partRank(b)
    || (a.book || '').localeCompare(b.book || '')
    || (a.series && b.series ? a.series.localeCompare(b.series) || a.chapter - b.chapter : 0)
    || tuneOrder(a) - tuneOrder(b);

// 依故事集分組的小說與設定，有正劇的排前面；沒填故事集的小說放在最後的「未分類」
function textsByCollection() {
    const texts = visibleItems().filter(item => item.type === 'novel' || item.type === 'document');
    const groups = [...new Set(texts.flatMap(item => item.collections))]
        .map(name => [name, texts.filter(item => item.collections.includes(name)).sort(byReadingOrder)])
        .sort(([, a], [, b]) => b.some(isMain) - a.some(isMain));
    const unsorted = ofType('novel').filter(novel => !novel.collections.length);
    if (unsorted.length) groups.push([NO_COLLECTION, unsorted]);
    return groups;
}

// 共同的 tag 越多、越少見，分數越高
function relatedTo(item) {
    const usage = {};
    visibleItems().forEach(other => other.tags.forEach(tag => { usage[tag] = (usage[tag] || 0) + 1; }));
    return visibleItems()
        .filter(other => other.path !== item.path && !(item.series && other.series === item.series)) // 同一部的其他回已經有上一章／下一章
        .map(other => ({
            other,
            score: other.tags.filter(tag => item.tags.includes(tag)).reduce((sum, tag) => sum + 1 / usage[tag], 0)
                + (other.collections.some(name => item.collections.includes(name)) ? .1 : 0) // 沒有共同 tag 時推薦同一個故事集
        }))
        .filter(entry => entry.score > 0)
        .sort((a, b) => b.score - a.score)
        .map(entry => entry.other);
}

// ---------- 共用版面 ----------

function novelList(novels) {
    return `<ul class="novel-list">${novels.map(novel => `
        <li>
            <a class="novel-title" href="${itemLink(novel)}">${escapeHtml(novel.title)}</a>
            <span class="meta">${formatNumber(novel.words)} 字</span>
            <p>${escapeHtml(novel.description || novel.excerpt)}</p>
        </li>`).join('')}</ul>`;
}

// 圖不顯示檔名。縮圖牆只放繪師，點開才有描述和人物；沒寫的就不顯示。給報讀軟體的說明用描述的第一行，沒有就說「圖片」
const imageLabel = image => image.description.split('\n')[0] || '圖片';

function imageGrid(images) {
    return `<ul class="image-grid">${images.map(image => `
        <li><a href="${itemLink(image)}">
            <img src="${encodePath(image.path)}" alt="${escapeHtml(imageLabel(image))}" loading="lazy">
            ${image.artist ? `<span>繪師：${escapeHtml(image.artist)}</span>` : ''}
        </a></li>`).join('')}</ul>`;
}

// 咚咚後面註明是哪個故事集，已經列在故事集底下時不用
function linkList(list, showsCollection = true) {
    return `<ul class="link-list">${list.map(item => `
        <li><a href="${itemLink(item)}">${escapeHtml(item.title)}</a> <span class="meta">${item.type === 'novel' ? showsCollection ? escapeHtml(collectionNames(item)) : '' : KIND_LABEL[item.type] || '檔案'}</span></li>`).join('')}</ul>`;
}

// 文章所屬的目錄頁；沒填故事集的小說回「未分類」，其他檔案沒有目錄
function contentsLink(item) {
    const name = item.collections[0] || (item.type === 'novel' ? NO_COLLECTION : '');
    return name && collectionLink(name);
}
function breadcrumb(item) {
    const folders = folderOf(hideNumbers(item.path)).split('/').filter(Boolean);
    const links = contentsLink(item)
        ? [`<a href="${contentsLink(item)}">${escapeHtml(item.collections[0] || NO_COLLECTION)}</a>`, item.book && escapeHtml(item.book)].filter(Boolean)
        : folders.map((name, i) => `<a href="${pageLink(folders.slice(0, i + 1).join('/'))}">${escapeHtml(name)}</a>`);
    return `<nav class="breadcrumb" aria-label="所在位置"><a href="#/">首頁</a> › ${links.join(' › ')}</nav>`;
}

function setPage(title, html) {
    document.title = title ? `${title}｜浮言亂語` : '浮言亂語';
    content.innerHTML = html;
    document.body.classList.toggle('reading', Boolean(content.querySelector('.reader')));
    fitScreen();
    updateFocus();
}

// 標題右邊的按鈕，左邊導覽和首頁共用
function headingButton(path, label) {
    return `<a class="heading-button" href="${pageLink(path)}"${currentPath === path ? ' aria-current="page"' : ''}>${label}</a>`;
}
const allNovelsButton = () => headingButton('小說', '所有咚咚');
const allPeopleButton = () => visibleItems().some(isPerson) ? headingButton(PEOPLE_PAGE, PEOPLE_PAGE) : '';

function renderSidebar() {
    const link = (href, label, note) => {
        const active = decodeURIComponent(href) === '#/' + currentPath;
        return `<li><a href="${href}"${active ? ' aria-current="page"' : ''}>${escapeHtml(label)}</a>${note ? `<span class="meta">${escapeHtml(note)}</span>` : ''}</li>`;
    };

    sidebarList.innerHTML = `
        <ul>${link('#/', '首頁')}<li><button class="link-button" data-action="dice">隨機帶我去</button></li>${link(pageLink(OMEN_PAGE), OMEN_PAGE)}</ul>
        <div class="heading-row"><h2>故事集</h2>${allNovelsButton()}</div>
        <ul>${textsByCollection().map(([name, list]) => link(collectionLink(name), name, list.length)).join('')}</ul>
        ${isPeeking() ? `<div class="heading-row"><h2>設定</h2>${allPeopleButton()}</div>${settingsTree(ofType('document'))}` : ''}
        ${peekButton()}`;
}

// ---------- 各種頁面 ----------

// 首頁的摘句一次三句；「換一批」照洗好的順序往下拿，整輪拿完才重洗，所以不會馬上重複
let quoteQueue = [];
function nextQuotes(quotes) {
    if (quoteQueue.length < 3) quoteQueue = shuffle(quotes).filter(quote => !quoteQueue.includes(quote.text)).map(quote => quote.text);
    const batch = quoteQueue.splice(0, 3);
    return batch.map(text => quotes.find(quote => quote.text === text)).filter(Boolean).map(({ text, novel }) => `
        <li><span>${escapeHtml(text)}</span><a href="${itemLink(novel)}">《${escapeHtml(novel.title)}》</a><span class="brush-gap">&nbsp;</span><button class="brush-button" data-action="copyQuote" data-title="${escapeHtml(novel.title)}" title="抄下這句" aria-label="抄下這句：${escapeHtml(text)}">${BRUSH}</button></li>`).join('');
}
const allQuotes = () => ofType('novel').flatMap(novel => (novel.quotes || []).map(text => ({ text, novel })));

// 今天是節日的話，首頁多一塊；慶祝內容是作者在 節日.md 寫的，沒寫就只有名稱
function festivalBox() {
    try {
        const today = festivalsOn(festivals);
        const someone = today.length ? '' : noBirthdayToday(festivals);
        if (someone) return `<section class="box festival"><div class="heading-row"><h2>${escapeHtml(someone)}！我也不知道他是不是今天生日。</h2></div></section>`;
        return today.map(({ name, words }) => `<section class="box festival"><div class="heading-row"><h2>今天是${escapeHtml(name)}</h2></div>
            ${words ? `<p>${window.marked ? marked.parseInline(words, { breaks: true, gfm: true }) : escapeHtml(words)}</p>` : ''}</section>`).join('');
    } catch (error) {
        console.error(error);
        return '';
    }
}

function renderHome() {
    const novels = ofType('novel');
    const featured = picks.map(title => novels.find(novel => novel.title === title)).filter(Boolean);
    const totalWords = novels.reduce((sum, novel) => sum + novel.words, 0);
    const quotes = allQuotes();
    // 依寫作日期，新的在前；沒填日期的不列
    const latest = novels.filter(novel => novel.written).sort((a, b) => b.written.localeCompare(a.written)).slice(0, 6);

    const box = (title, body, action = '') => `<section class="box"><div class="heading-row"><h2>${title}</h2>${action}</div>${body}</section>`;

    setPage('', `
        <div class="welcome">
            <canvas class="plum" role="img" aria-label="月光下的水墨梅樹"></canvas>
            <div class="welcome-text">
            <h1>歡迎來到浮言亂語</h1>
            <p>這裡收著 <a href="${pageLink('小說')}">${novels.length} 篇咚咚</a>，共 ${formatNumber(totalWords)} 字。不知道從哪裡看起，就<button class="link-button" data-action="dice" title="隨機帶你去一篇">貞</button>一卦。</p>
            </div>
        </div>
        ${festivalBox()}
        ${(() => { try { return resumeBox(); } catch (error) { console.error(error); return ''; } })()}
        <div class="home-grid">
            <div>
                ${featured.length ? box('精選推薦', featured.map(novel => `
                    <article class="pick"><h3><a href="${itemLink(novel)}">${escapeHtml(novel.title)}</a></h3>
                    <p class="excerpt">${escapeHtml(novel.excerpt)}</p>
                    <p><a href="${itemLink(novel)}">閱讀全文</a> <span class="meta">${formatNumber(novel.words)} 字</span></p></article>`).join('')) : ''}
                ${quotes.length ? box('書中摘句', `<ul class="quotes">${nextQuotes(quotes)}</ul>`, quotes.length > 3 ? '<button class="heading-button" data-action="moreQuotes">換一批</button>' : '') : ''}
                ${box('故事集', bookshelf(), allNovelsButton())}
            </div>
            <div>
                ${box('最近收錄', `<ul class="link-list">${latest.map(novel => `
                    <li class="with-note"><a href="${itemLink(novel)}">${escapeHtml(novel.title)}</a><span class="meta">${novel.written}</span></li>`).join('')}</ul>`)}
                ${isPeeking() ? box('設定', settingsTree(ofType('document')), allPeopleButton()) : ''}
                ${peekButton()}
            </div>
        </div>`);
    paintPlum();
}

// 首頁的故事集：一本一本的書，滑上去（手機點一下）翻出簡介
function bookshelf() {
    return `<ul class="shelf">${textsByCollection().map(([name, list]) => {
        const count = `${list.length} 篇`;
        const blurb = blurbs.get(name);
        return `<li><a class="volume" href="${collectionLink(name)}">
            <span class="volume-cover"><span class="volume-title">${escapeHtml(name)}</span><span class="volume-count">${count}</span></span>
            ${blurb ? `<span class="volume-page"><strong aria-hidden="true">${escapeHtml(name)}</strong><span>${escapeHtml(blurb)}</span><span class="volume-hint" aria-hidden="true">再點一下翻開</span></span>` : ''}</a></li>`;
    }).join('')}</ul>`;
}

function paintPlum() {
    const canvas = content.querySelector('.plum');
    if (!canvas) return;
    // 「舞桑林」外觀（卜兆圖鑑的獎勵）：梅樹換成洛陽城或祭台
    if (document.documentElement.dataset.look === 'sanglin') import('./scenes.js?v=9').then(({ showScene }) => { if (canvas.isConnected) showScene(canvas); }).catch(() => showPlum(canvas));
    else {
        showPlum(canvas);
        canvas.setAttribute('aria-label', '月光下的水墨梅樹');
    }
}

function shuffle(list) {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

function renderListing(title, list, emptyText) {
    const novels = list.filter(item => item.type === 'novel');
    const images = list.filter(item => item.type === 'image');
    const others = list.filter(item => item.type !== 'novel' && item.type !== 'image');
    setPage(title, `
        <h1>${escapeHtml(title)}</h1>
        ${list.length ? '' : `<p>${emptyText}</p>`}
        ${novels.length ? novelList(novels) : ''}
        ${others.length ? linkList(others) : ''}
        ${images.length ? imageGrid(images) : ''}`);
}

// 跨世界觀的清單，才需要在名字右邊標出是哪個世界觀
function renderPeople() {
    setPage(PEOPLE_PAGE, `<h1>${PEOPLE_PAGE}</h1><ul class="link-list people">${ofType('document').filter(isPerson).map(item => `
        <li class="with-note"><a href="${itemLink(item)}">${escapeHtml(item.title)}</a><span class="meta">${escapeHtml(collectionNames(item))}</span></li>`).join('')}</ul>`);
}

function renderAllNovels() {
    setPage('所有咚咚', `<h1>所有咚咚</h1>${textsByCollection().map(([name, list]) => [name, list.filter(item => item.type === 'novel')]).filter(([, list]) => list.length).map(([name, list]) => `
        <h2 class="section-title"><a href="${collectionLink(name)}">${escapeHtml(name)}</a></h2>
        ${novelList(list)}`).join('')}`);
}

function renderCollection(name) {
    // 「未分類」只列小說，否則所有沒填的圖片都會跑進來
    const list = name === NO_COLLECTION ? ofType('novel') : visibleItems();
    const inside = list.filter(item => inCollection(item, name)).sort(byReadingOrder);
    if (inside.some(item => isMain(item) || item.tune || item.book)) renderContents(name, inside);
    else renderListing(name, inside, '這個故事集還沒有內容。');
}

// 目錄的一列：章次、篇名、點線、字數
// 詩詞另外標幾首；只有格律或還沒寫完的沒有首數
function lengthNote(item) {
    if (item.poems === undefined) return `${formatNumber(item.words)} 字`;
    const poems = item.poems ? `${item.poems} 首` : item.excerpt ? '未完' : '只有格律';
    return item.tune ? [`${item.tune.length} 字`, escapeHtml(item.tune.mode || item.tune.rhyme || ''), poems].filter(Boolean).join('・') : poems;
}
function contentsRow(item) {
    const [, label, title] = item.title.match(/^(序|第[^\s]{1,4}[回章話]|\d+)\s+(.+)$/) || [null, '', item.title];
    return `<li><a href="${itemLink(item)}">
        ${item.series ? `<span class="contents-label">${escapeHtml(label)}</span>` : ''}
        <span class="contents-title">${escapeHtml(title)}</span>
        <span class="contents-dots"></span>
        <span class="meta">${lengthNote(item)}</span></a></li>`;
}

// 有正劇的故事集：像書本目錄，正劇在前，番外與其他短篇分開放在後面
function renderContents(name, list) {
    const novels = list.filter(item => item.type === 'novel' && !item.book);
    const books = Map.groupBy(list.filter(item => item.book), item => item.book);
    const main = novels.filter(isMain);
    const tunes = novels.some(item => item.tune) ? ['小令', '中調', '長調', '曲'] : [];
    const countPoems = part => part.reduce((sum, item) => sum + (item.poems || 0), 0);
    const poemKinds = [
        ['詩', novels.filter(item => !item.tune)],
        ['詞', novels.filter(item => item.tune && item.tune.group !== '曲')],
        ['曲', novels.filter(item => item.tune?.group === '曲')]
    ].filter(([, part]) => part.length);
    const documents = list.filter(item => item.type === 'document');
    const images = list.filter(item => item.type === 'image');
    const section = (title, part, note = `${part.length} 篇`) => part.length ? fold(`${name}/${title}`, `<h2>${escapeHtml(title)}<span class="meta">${note}</span></h2>`, `<ol>${part.map(contentsRow).join('')}</ol>`) : '';
    setPage(name, `
        <div class="contents">
            <header>
                <h1>${escapeHtml(name)}</h1>
                ${tunes.length ? `<p class="meta">共 ${countPoems(novels)} 首（${poemKinds.map(([kind, part]) => `${kind} ${countPoems(part)}`).join('、')}）</p>` : ''}
                ${main.length ? `<p class="meta">正劇 ${main.length} 章，共 ${formatNumber(main.reduce((sum, item) => sum + item.words, 0))} 字</p>
                <a class="btn" href="${itemLink(main[0])}">從頭開始讀</a>` : ''}
            </header>
            ${section('正劇', main)}
            ${[...books].map(([book, part]) => section(book, part, `小書・${part.length} 篇`)).join('')}
            ${section(main.length ? '番外' : '單篇', tunes.length ? [] : novels.filter(item => !isMain(item)))}
            ${section('詩', tunes.length ? novels.filter(item => !item.tune) : [])}
            ${tunes.map(group => section(group === '曲' ? group : `詞・${group}`, novels.filter(item => item.tune && item.tune.group === group))).join('')}
        </div>
        ${documents.length ? fold(`${name}/設定`, '<h2 class="section-title">設定</h2>', settingKinds(documents, `設定/${name}`)) : ''}
        ${images.length ? fold(`${name}/圖片`, '<h2 class="section-title">圖片</h2>', imageGrid(images)) : ''}`);
}

// ---------- 日期 ----------

// 摘句圖卡上的日期用國字（網站上照原本的數字）：2026-04-24 → 二〇二六年四月二十四日；只寫到年或月的就到那裡為止
const DIGITS = '〇一二三四五六七八九';
const chineseNumber = n => (n >= 20 ? DIGITS[Math.floor(n / 10)] : '') + (n >= 10 ? '十' : '') + (n % 10 || !n ? DIGITS[n % 10] : '');
function chineseDate(date) {
    const [year, month, day] = String(date).split(/[-/.]/);
    if (!/^\d{4}$/.test(year)) return date;
    return [...year].map(digit => DIGITS[digit]).join('') + '年' + (Number(month) ? chineseNumber(Number(month)) + '月' : '') + (Number(month) && Number(day) ? chineseNumber(Number(day)) + '日' : '');
}

// ---------- 全文搜尋 ----------

let texts = null; // 每篇的內文，第一次搜尋時才下載
let findAt = null; // 從搜尋結果點進來時，要跳到的那一句
const SHOWN_LINES = 3; // 每篇先列幾句
const MORE_LINES = 20; // 展開後最多再列幾句

// 截出關鍵字前後的一小段，並標出關鍵字
function snippet(line, words) {
    const lower = line.toLowerCase();
    const first = Math.min(...words.map(word => lower.indexOf(word)).filter(at => at >= 0));
    const start = first > 24 ? first - 16 : 0;
    const end = Math.min(line.length, start + 72);
    let html = start ? '……' : '';
    for (let i = start; i < end;) {
        const word = words.filter(other => lower.startsWith(other, i)).sort((a, b) => b.length - a.length)[0];
        html += word ? `<mark>${escapeHtml(line.slice(i, i + word.length))}</mark>` : escapeHtml(line[i]);
        i += word ? word.length : 1;
    }
    return html + (end < line.length ? '……' : '');
}

async function renderSearch(query, id) {
    searchInput.value = query;
    const words = [...new Set(query.toLowerCase().split(/\s+/).filter(Boolean))];
    const heading = `搜尋「${query}」`;
    let failed = false;
    if (!texts) {
        setPage(heading, `<h1>${escapeHtml(heading)}</h1><p>搜尋中……</p>`);
        const loaded = await loadJson('search.json').catch(error => { console.error(error); });
        if (loaded) texts = loaded;
        failed = !loaded;
        if (id !== renderId) return;
    }
    const found = visibleItems().map(item => {
        const info = [item.title, hideNumbers(item.path), item.description, item.excerpt, item.artist, ...(item.people || []), ...item.tags, ...item.collections].join(' ').toLowerCase();
        const text = texts?.[item.path] || '';
        const lower = text.toLowerCase();
        if (!words.every(word => info.includes(word) || lower.includes(word))) return null;
        const matched = line => words.filter(word => line.toLowerCase().includes(word)).length;
        // 同時有好幾個關鍵字的句子排前面
        const lines = text.split('\n').filter(matched).sort((a, b) => matched(b) - matched(a));
        return { item, lines, inTitle: words.every(word => item.title.toLowerCase().includes(word)) };
    }).filter(Boolean).sort((a, b) => b.inTitle - a.inTitle);
    const works = found.filter(({ item }) => item.type !== 'image');
    const images = found.filter(({ item }) => item.type === 'image').map(({ item }) => item);

    const hits = (item, lines) => lines.map(line =>
        `<li><a href="${itemLink(item)}" data-find="${escapeHtml(line)}" data-words="${escapeHtml(words.join(' '))}">${snippet(line, words)}</a></li>`).join('');
    setPage(heading, `
        <h1>${escapeHtml(heading)}</h1>
        ${failed ? '<p>內文暫時搜不到，先列出篇名符合的。重新整理可以再試一次。</p>' : ''}
        ${found.length ? '' : '<p>找不到符合的內容。換個關鍵字，或按上面的「貞」隨機讀一篇。</p>'}
        ${works.length ? `<ul class="novel-list search-list">${works.map(({ item, lines }) => `
            <li>
                <a class="novel-title" href="${itemLink(item)}">${escapeHtml(item.title)}</a>
                <span class="meta">${escapeHtml(item.type === 'novel' ? collectionNames(item) : KIND_LABEL[item.type] || '檔案')}${lines.length ? `・內文 ${lines.length} 處` : ''}</span>
                ${lines.length ? `<ul class="hits">${hits(item, lines.slice(0, SHOWN_LINES))}</ul>` : `<p>${escapeHtml(item.description || item.excerpt || '')}</p>`}
                ${lines.length > SHOWN_LINES ? `<details><summary class="more-hits">再看 ${Math.min(MORE_LINES, lines.length - SHOWN_LINES)} 處<span class="fold-icon">${FOLD_ICON}</span></summary><ul class="hits">${hits(item, lines.slice(SHOWN_LINES, SHOWN_LINES + MORE_LINES))}</ul></details>` : ''}
            </li>`).join('')}</ul>` : ''}
        ${images.length ? imageGrid(images) : ''}`);
}

// 在文章裡找出那一句，回傳關鍵字的範圍；空白與 md 符號不比對，平仄小字和註解跳過
function findInPage(page, { line, words }) {
    const isNoise = char => /[\s*_`\\]/.test(char);
    const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT, node =>
        node.parentElement.closest('header, .tone, .tone-remark, .tune-form, .note-ref, .margin-notes, .endnotes') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT);
    const places = [];
    let text = '';
    while (walker.nextNode()) {
        [...walker.currentNode.data].reduce((offset, char) => {
            if (!isNoise(char)) {
                for (let i = 0; i < char.length; i++) places.push([walker.currentNode, offset + i]);
                text += char;
            }
            return offset + char.length;
        }, 0);
    }
    const squeeze = value => [...value].filter(char => !isNoise(char)).join('').toLowerCase();
    const lower = text.toLowerCase();
    const wanted = squeeze(line);
    const from = Math.max(0, lower.indexOf(wanted));
    const ranges = words.map(squeeze).filter(Boolean).map(word => {
        const at = lower.indexOf(word, from);
        if (at < 0) return null;
        const range = document.createRange();
        range.setStart(...places[at]);
        const [node, offset] = places[at + word.length - 1];
        range.setEnd(node, offset + 1);
        return { at, range };
    }).filter(Boolean).sort((a, b) => a.at - b.at);
    return ranges.map(({ range }) => range);
}

// 同一部作品的上一章與下一章；直排時往左翻，所以下一章在左邊（由 CSS 對調）
function chapterNav(item) {
    if (!item.series) return '';
    const chapters = visibleItems().filter(other => other.series === item.series).sort((a, b) => a.chapter - b.chapter);
    const index = chapters.indexOf(item);
    const link = (chapter, label, kind) => chapter
        ? `<a class="chapter-link ${kind}" rel="${kind}" href="${itemLink(chapter)}"><span class="meta">${label}</span><span>${escapeHtml(chapter.title)}</span></a>`
        : '<span class="chapter-link"></span>';
    return `<nav class="chapter-nav" aria-label="章節">
        ${link(chapters[index - 1], '上一章', 'prev')}
        <span class="chapter-count">${item.collections[0] ? `<a href="${collectionLink(item.collections[0])}">目錄</a>` : ''}<span class="meta">${index + 1} / ${chapters.length}</span></span>
        ${chapters[index + 1] ? link(chapters[index + 1], '下一章', 'next') : `<span class="chapter-link chapter-end next">${item.finished ? '完結灑花花！阿你還想看喔，自己寫！' : '救命喔寫文好難！等等我QAQ'}</span>`}
    </nav>`;
}

function relatedSection(item) {
    const related = relatedTo(item);
    const novels = related.filter(other => other.type === 'novel').slice(0, 4);
    const others = related.filter(other => other.type === 'document').slice(0, 3);
    const images = related.filter(other => other.type === 'image').slice(0, 4);
    if (!novels.length && !others.length && !images.length) return '';
    return `<aside class="related">
        <h2>推薦閱讀</h2>
        ${novels.length ? novelList(novels) : ''}
        ${others.length ? linkList(others) : ''}
        ${images.length ? imageGrid(images) : ''}
    </aside>`;
}

function renderImage(item) {
    setPage(imageLabel(item), `
        ${breadcrumb(item)}
        <div class="page-head"><span></span><div class="page-actions">${item.share ? '<button class="btn" data-action="share">複製連結</button>' : ''}</div></div>
        <img class="full-image" src="${encodePath(item.path)}" alt="${escapeHtml(imageLabel(item))}">
        ${item.artist ? `<p class="artist">繪師：${escapeHtml(item.artist)}</p>` : ''}
        ${item.description ? `<p class="description">${escapeHtml(item.description)}</p>` : ''}
        ${relatedSection(item)}`);
}

function renderOtherFile(item) {
    setPage(item.title, `
        ${breadcrumb(item)}
        <h1>${escapeHtml(item.title)}</h1>
        <p class="description">${escapeHtml(item.description)}</p>
        <p><a href="${encodePath(item.path)}">開啟檔案</a></p>
        ${relatedSection(item)}`);
}

// ---------- 閱讀頁 ----------

// Obsidian 的 [[連結]] 與 ![[圖片]]
function convertWikiLinks(text) {
    return text.replace(/(!?)\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]/g, (all, embed, target, label) => {
        const name = target.trim().split('/').pop();
        const item = [...visibleItems(), ...items.filter(isIllustration)].find(i => i.title === name || i.path.split('/').pop() === name || i.path.split('/').pop() === name + '.md');
        if (!item) return embed ? '' : escapeHtml(label || name); // 找不到的圖片直接略過
        return embed && item.type === 'image'
            ? `<img src="${encodePath(item.path)}" alt="${escapeHtml(label || name)}">`
            : `<a href="${itemLink(item)}">${escapeHtml(label || name)}</a>`;
    });
}

// Obsidian 外掛的分欄標記不顯示；用空白公式畫的橫線（$$\frac{\ }{}$$）當成分隔線
function cleanObsidian(text) {
    return text
        .replace(/^```start-multi-column\n[\s\S]*?^```[ \t]*$/gm, '')
        .replace(/^(?:---|===) *(?:start-multi-column.*|column-break|end-column|end-multi-column)(?: *(?:---|===))? *$/gm, '')
        .replace(/^\$\$([\s\S]*?)\$\$[ \t]*$/gm, (all, math) => math.replace(/\\frac|\\[ ,;:!]|[{}\s]/g, '') ? all : '\n---\n');
}
// 一般文章的段落只換行沒空行時，逐行各成一段；詩詞的短句維持整段內縮
function splitProse(p) {
    const lines = [[]];
    for (const node of p.childNodes) {
        if (node.nodeName === 'BR') lines.push([]);
        else lines.at(-1).push(node);
    }
    if (!lines.some(nodes => nodes.map(node => node.textContent).join('').trim().length > 50)) return;
    p.replaceWith(...lines.filter(nodes => nodes.some(node => node.textContent.trim() || node.nodeType !== Node.TEXT_NODE)).map(nodes => {
        const paragraph = document.createElement('p');
        paragraph.append(...nodes);
        return paragraph;
    }));
}
// 有數學式的文章才去載數學式工具，其他頁面不受影響
const KATEX = 'https://cdn.jsdelivr.net/npm/katex@0.16.22/dist/katex.min';
let katexReady = null;
async function drawMath(page) {
    const spots = [...page.querySelectorAll('.math')];
    if (!spots.length) return;
    katexReady ||= new Promise((resolve, reject) => {
        const sheet = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: KATEX + '.css' });
        const script = Object.assign(document.createElement('script'), { src: KATEX + '.js', onload: resolve, onerror: reject });
        document.head.append(sheet, script);
    });
    try {
        await katexReady;
        spots.forEach(spot => window.katex.render(spot.dataset.tex, spot, { throwOnError: false }));
    } catch (error) {
        console.error(error); // 載不到就照原樣顯示算式的寫法
        katexReady = null;
    }
}
function markdownToFragment(source, path) {
    const body = source.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/^---\n[\s\S]*?\n---(?:\n|$)/, '');
    // 數學式 $...$ 先收起來，免得裡面的 \ 和 _ 被當成 md 語法；裡面有中文的不算
    const maths = body.replace(/\$(?=\S)([^$\n\u4e00-\u9fff]*?[\\^_=][^$\n\u4e00-\u9fff]*?)(?<=\S)\$/g, (all, tex) => `<span class="math" data-tex="${escapeHtml(tex)}">${escapeHtml(tex)}</span>`);
    const { text, notes } = takeNotes(convertWikiLinks(cleanObsidian(maths)), note => marked.parseInline(note, { breaks: true, gfm: true }));
    const template = document.createElement('template');
    template.innerHTML = marked.parse(text, { breaks: true, gfm: true });
    const fragment = template.content;

    // 標點前面多打的空白會讓標點單獨掉到下一行開頭
    const walker = document.createTreeWalker(fragment, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
        const node = walker.currentNode;
        if (!node.parentElement?.closest('pre, code')) node.data = node.data.replace(/[ \t\u3000\u200b]+(?=[，。、；：？！」』）])/g, '');
    }
    fragment.querySelectorAll('p').forEach(splitProse);
    fragment.querySelectorAll('p').forEach(p => {
        if (!p.textContent.trim() && !p.querySelector('img')) return p.remove(); // 圖片找不到時會留下空段落
        // 段落裡有換行的多半是詩詞，整段一起內縮
        if (p.querySelector('br')) p.classList.add('verse');
        // 作者自己打的段首空格去掉，避免縮排兩次
        p.childNodes.forEach((node, i) => {
            const startsLine = i === 0 || node.previousSibling.nodeName === 'BR';
            if (startsLine && node.nodeType === Node.TEXT_NODE) node.data = node.data.replace(/^[\s\u3000]+/, '');
        });
    });
    // md 裡的相對圖片路徑是相對於 md 檔，不是相對於首頁
    const base = new URL(encodePath(path), location.href.split('#')[0]);
    fragment.querySelectorAll('img').forEach(img => {
        const src = img.getAttribute('src');
        if (!items.some(item => encodePath(item.path) === src)) img.src = new URL(src, base);
    });
    return { fragment, notes };
}

const isVertical = () => localStorage.getItem('writingMode') === 'vertical';
const MIN_SIZE = 14;
const MAX_SIZE = 32;
const fontSize = () => Number(localStorage.getItem('fontSize')) || 20;
// 閱讀模式只留文章；換章或重新整理都維持，關掉分頁就結束
const isFocused = () => sessionStorage.getItem('focus') === 'on';
const updateFocus = () => document.documentElement.classList.toggle('focus', isFocused() && Boolean(content.querySelector('.reader')));

function applyReaderSettings() {
    const reader = content.querySelector('.reader');
    if (!reader) return;
    reader.classList.toggle('vertical', isVertical());
    reader.style.setProperty('--reader-size', fontSize() + 'px');
    // 幾號字寫在 － ＋ 中間，到頭了那顆就不能按
    const group = reader.querySelector('.size-group');
    if (group) {
        group.querySelector('.size-now').value = fontSize();
        group.querySelector('[data-action="smaller"]').disabled = fontSize() <= MIN_SIZE;
        group.querySelector('[data-action="larger"]').disabled = fontSize() >= MAX_SIZE;
    }
    content.querySelector('[data-action="direction"]').textContent = isVertical() ? '改為橫排' : '改為直排';
    // 沒有平仄可標的文章，逐字對照的開關不影響它
    const tones = content.querySelector('[data-action="tones"]');
    const showTones = !tones.hidden && localStorage.getItem('tones') === 'on';
    reader.classList.toggle('show-tones', showTones);
    tones.setAttribute('aria-pressed', String(showTones));
    readerNotes?.refresh();
    const margin = content.querySelector('[data-action="notes"]');
    margin.hidden = !readerNotes?.hasRoom();
    margin.setAttribute('aria-pressed', String(wantsMargin()));
}

// 改變排版前記住讀到哪一段，改完再捲回同一段
function readingTop() {
    return content.querySelector('.reader-tools').getBoundingClientRect().bottom;
}
// 正在讀的那一段
function currentBlock(page) {
    const edge = page.getBoundingClientRect();
    return textBlocks(page).find(block => {
        const rect = block.getBoundingClientRect();
        return isVertical() ? rect.left < edge.right - 40 : rect.bottom > readingTop() + 10;
    });
}
const textBlocks = page => [...page.children].filter(block => !block.matches('.margin-notes'));
function scrollToBlock(page, block) {
    if (isVertical()) {
        page.scrollLeft += block.getBoundingClientRect().right - page.getBoundingClientRect().right + 32;
        window.scrollTo(0, 0);
    } else {
        // 第一次捲動後工具列會吸到頂端、位置改變，所以再校正一次
        for (let i = 0; i < 2; i++) window.scrollBy(0, block.getBoundingClientRect().top - readingTop() - 16);
    }
}
function keepPosition(change) {
    const page = content.querySelector('.page');
    const current = currentBlock(page);
    const atStart = current === page.firstElementChild;
    change();
    if (!current || atStart) page.scrollLeft = 0;
    else scrollToBlock(page, current);
}

// ---------- 繼續閱讀 ----------

// 只存在讀者自己的瀏覽器。每部作品記一筆，最多三部
const loadProgress = () => JSON.parse(localStorage.getItem('reading') || '[]');
const saveProgress = list => localStorage.setItem('reading', JSON.stringify(list.slice(0, 3)));
let resumeAt = null; // 從首頁按「繼續閱讀」進來時，要跳到的位置
let progressTimer = 0;

const workOf = item => item.series || item.path;

// 有新回：記下讀者讀這部作品時已經有哪幾回，之後多出來的就是新的。也只存在讀者自己的瀏覽器
const loadFollowed = () => JSON.parse(localStorage.getItem('followed') || '{}');
const chaptersOf = series => visibleItems().filter(other => other.series === series).sort((a, b) => a.chapter - b.chapter);
function follow(series) {
    const followed = loadFollowed();
    followed[series] = chaptersOf(series).map(chapter => hideNumbers(chapter.path));
    localStorage.setItem('followed', JSON.stringify(followed));
}
// 改過檔名或換過故事集的不算新的
const newChapters = (series, known) => chaptersOf(series).filter(chapter => !known.includes(hideNumbers(chapter.path)) && !chapter.aliases?.some(old => known.includes(old)));
const blockText = block => block.textContent.trim().slice(0, 24);

function rememberPosition() {
    const page = content.querySelector('.page');
    const item = page && items.find(other => other.path === page.dataset.path);
    if (item?.type !== 'novel') return;
    const block = currentBlock(page);
    if (!block || block === page.firstElementChild) return; // 剛打開還沒往下讀，不蓋掉上次的紀錄
    const rect = page.getBoundingClientRect();
    const percent = isVertical()
        ? (page.clientWidth - page.scrollLeft) / page.scrollWidth
        : (innerHeight - rect.top) / rect.height;
    saveProgress([
        { work: workOf(item), path: item.path, block: textBlocks(page).indexOf(block), text: blockText(block), percent: Math.min(100, Math.round(percent * 100)) },
        ...loadProgress().filter(entry => entry.work !== workOf(item))
    ]);
}
function watchPosition() {
    clearTimeout(progressTimer);
    progressTimer = setTimeout(rememberPosition, 400);
}

function resumeReading(page, { block, text }) {
    const blocks = textBlocks(page);
    // 文章改過時段落會往前或往後移，先找開頭相同的那一段
    const target = blocks[block] && blockText(blocks[block]) === text ? blocks[block] : blocks.find(other => blockText(other) === text) || blocks[block];
    if (target) scrollToBlock(page, target);
}

// 首頁的「繼續閱讀」；讀完一章就接下一章，整部讀完就不再列出
function resumeBox() {
    const rows = loadProgress().map(entry => {
        const item = visibleItems().find(other => other.path === entry.path) || visibleItems().find(other => other.aliases?.includes(hideNumbers(entry.path)));
        if (!item) return '';
        const done = entry.percent >= 98;
        const next = done && item.series && visibleItems().find(other => other.series === item.series && other.chapter === item.chapter + 1);
        if (done && !next) return '';
        return `<li><a class="resume-link" href="${itemLink(next || item)}"${next ? '' : ` data-resume="${escapeHtml(entry.path)}"`}>${escapeHtml((next || item).title)}</a>
            <span class="meta">${[next && '下一章', item.collections.length && escapeHtml(collectionNames(item))].filter(Boolean).join('・')}</span>
            <button class="btn" data-action="forget" data-work="${escapeHtml(entry.work)}" aria-label="移除 ${escapeHtml(item.title)} 的閱讀紀錄">移除</button></li>`;
    }).join('');
    const fresh = Object.entries(loadFollowed()).map(([series, known]) => {
        const [first] = newChapters(series, known);
        if (!first) return '';
        return `<li><span class="new-badge">有新的</span><a class="resume-link" href="${itemLink(first)}">${escapeHtml(first.title)}</a>
            <span class="meta">${escapeHtml(collectionNames(first))}</span>
            <button class="btn" data-action="seen" data-series="${escapeHtml(series)}" aria-label="不再提醒 ${escapeHtml(first.title)}">知道了</button></li>`;
    }).join('');
    return (rows || fresh) && `<section class="box resume"><div class="heading-row"><h2>繼續閱讀</h2></div><ul>${fresh}${rows}</ul></section>`;
}

// ---------- 複製名言與連結 ----------

const BRUSH = '<svg class="brush" viewBox="0 0 24 24" aria-hidden="true"><use href="#brush"/></svg>';
const SITE = 'https://fuscnthu.github.io/';
const toast = document.getElementById('toast');
let toastTimer = 0;
function showToast(message) {
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
}
async function copyText(text, message) {
    try {
        await navigator.clipboard.writeText(text);
        showToast(message);
        return true;
    } catch (error) {
        console.warn('複製失敗', error);
        showToast('瀏覽器不讓網站複製，請改用網址列分享');
    }
}
const MAX_QUOTE = 120; // 名言最多幾個字，免得整篇被一次複製走
const quoteText = (text, title) => `「${text}」\n——《${title}》，浮言亂語`;

// 選取的文字；篇名下的字數、平仄小字、格名、註解編號不算
const NOT_QUOTE = '.meta, .tone, .tone-remark, .tune-form, .note-ref, .note-number, .margin-notes';
function selectedQuote() {
    const selection = getSelection();
    const page = content.querySelector('.page');
    if (!page || selection.isCollapsed || !selection.rangeCount) return '';
    const range = selection.getRangeAt(0);
    const parent = range.commonAncestorContainer;
    if (!page.contains(parent) || (parent.closest ? parent : parent.parentElement).closest(NOT_QUOTE)) return '';
    return cleanText(range);
}
function cleanText(range) {
    const copy = document.createElement('div');
    copy.append(range.cloneContents());
    copy.querySelectorAll(NOT_QUOTE).forEach(node => node.remove());
    copy.querySelectorAll('br').forEach(br => br.replaceWith('\n'));
    copy.querySelectorAll('p, h1, h2, h3, li, blockquote, header').forEach(block => block.append('\n'));
    return copy.textContent.replace(/[ \t]*\n\s*/g, '\n').trim();
}

// 回報錯字：打開作者的 Google 表單，篇名和原句先填好。換表單時這四個代號都要換
const TYPO_FORM = 'https://docs.google.com/forms/d/e/1FAIpQLSePaetbok3rnrh06umbWip3N6vlPMQDrC0JpK8pFewmJYRVKA/viewform';
const TYPO_TITLE = 'entry.1954753420';
const TYPO_SENTENCE = 'entry.750584103';
function typoLink(item, sentence = '') {
    const fields = new URLSearchParams({ usp: 'pp_url', [TYPO_TITLE]: item.title + (item.collections.length ? `（${item.collections.join('、')}）` : '') });
    if (sentence) fields.set(TYPO_SENTENCE, sentence.replace(/\s*\n\s*/g, ' '));
    return `${TYPO_FORM}?${fields}`;
}
// 只選一兩個字時，把整句一起帶上，作者才找得到在哪裡；選太長就只留開頭
function typoSentence(quote) {
    if (quote.length > MAX_QUOTE) return quote.slice(0, MAX_QUOTE) + '……';
    const range = getSelection().getRangeAt(0);
    const start = range.startContainer.nodeType === Node.TEXT_NODE ? range.startContainer.parentElement : range.startContainer;
    const block = start.closest('p, li, h1, h2, h3, pre');
    if (quote.length > 10 || !block?.contains(range.endContainer)) return quote;
    const whole = document.createRange();
    whole.selectNodeContents(block);
    const text = cleanText(whole);
    whole.setEnd(range.startContainer, range.startOffset);
    const at = text.indexOf(quote, cleanText(whole).length);
    if (at < 0) return quote;
    const from = Math.max(...[...'。！？\n'].map(mark => at ? text.lastIndexOf(mark, at - 1) + 1 : 0), at - MAX_QUOTE / 2);
    const rest = text.slice(at + quote.length);
    const end = quote.search(/[。！？]$/) >= 0 ? 0 : rest.search(/[。！？\n]/) + 1 || rest.length;
    const sentence = text.slice(from, at + quote.length + Math.min(end, MAX_QUOTE / 2)).trim();
    return sentence === quote ? quote : `${sentence}（選的是「${quote}」）`;
}

const quoteTools = document.getElementById('quote-tools');
const quoteButton = document.getElementById('quote-button');
const typoButton = document.getElementById('typo-link');
let picked = ''; // 先記下選到的句子：點按鈕的瞬間，瀏覽器可能已經取消選取
let pressing = false;
function placeQuoteButton() {
    const quote = selectedQuote();
    if (!quote && pressing) return; // 正在按，先不要收走按鈕
    picked = quote;
    quoteTools.hidden = !quote;
    if (!quote) return;
    typoButton.href = typoLink(items.find(item => item.path === currentPath), typoSentence(quote));
    const isLong = quote.replace(/\s/g, '').length > MAX_QUOTE;
    quoteButton.disabled = isLong;
    document.getElementById('card-button').hidden = isLong;
    const label = isLong ? `名言最多 ${MAX_QUOTE} 字` : '抄下這句';
    if (quoteButton.title !== label) {
        quoteButton.title = label;
        quoteButton.setAttribute('aria-label', label);
        quoteButton.innerHTML = isLong ? label : BRUSH;
    }
    const rect = getSelection().getRangeAt(0).getBoundingClientRect();
    const limit = (value, max) => Math.max(8, Math.min(value, max));
    // 放在選取範圍下方，手機系統自己的選單通常在上方
    quoteTools.style.left = limit(rect.left + rect.width / 2 - quoteTools.offsetWidth / 2, innerWidth - quoteTools.offsetWidth - 8) + 'px';
    quoteTools.style.top = limit(rect.bottom + 10, innerHeight - quoteTools.offsetHeight - 8) + 'px';
}

// 工具列照實際寬度放按鈕：放得下幾個就放幾個，剩下的從最後面開始收進「更多」
let toolsObserver;
function setupTools(tools) {
    const more = tools.querySelector('.more-button');
    const list = tools.querySelector('.more-tools');
    const where = tools.querySelector('.reader-where');
    const buttons = [...tools.querySelectorAll(':scope > .btn:not(.more-button)')];
    const fits = () => (where.hidden ? more.hidden ? buttons.at(-1) : more : where).getBoundingClientRect().right <= tools.getBoundingClientRect().right - parseFloat(getComputedStyle(tools).paddingRight) + 1;
    const fit = () => {
        if (!tools.offsetWidth) return; // 閱讀模式時整列藏起來，量不到
        const focused = document.activeElement;
        more.hidden = true;
        buttons.forEach(button => more.before(button));
        where.hidden = false;
        const movable = buttons.filter(button => !button.hidden && !button.matches('a'));
        const direction = movable.shift();
        const collect = () => {
            while (!fits() && movable.length) {
                more.hidden = false;
                list.prepend(movable.pop());
            }
        };
        collect();
        // 手機上篇名放不下整個就不放，下面已經有大標題
        const title = where.firstElementChild;
        if (isNarrow.matches && (!fits() || title.scrollWidth > title.clientWidth + 1)) {
            where.hidden = true;
            // 空出來的位置再放回按鈕
            buttons.forEach(button => more.before(button));
            more.hidden = true;
            movable.splice(0, Infinity, ...buttons.filter(button => !button.hidden && !button.matches('a') && button !== direction));
            const last = () => [...tools.querySelectorAll(':scope > .btn')].filter(button => !button.hidden).at(-1);
            const room = tools.getBoundingClientRect().right - parseFloat(getComputedStyle(tools).paddingRight) + 1;
            while (last().getBoundingClientRect().right > room && movable.length + 1) {
                more.hidden = false;
                const button = movable.pop() || direction;
                list.prepend(button);
                if (button === direction) break;
            }
        }
        if (more.hidden) closeTools();
        if (focused !== document.activeElement && tools.contains(focused)) focused.focus({ preventScroll: true });
    };
    toolsObserver?.disconnect();
    toolsObserver = new ResizeObserver(fit);
    [tools, ...buttons].forEach(element => toolsObserver.observe(element));
    fit();
}

async function renderReader(item, id, given) {
    let text = given; // 隱藏咚咚的內文是解開亂碼來的，不用再抓
    if (text === undefined && drawn?.path === item.path) text = await drawn.text;
    drawn = null;
    if (text === undefined) {
        const response = await fetch(encodePath(item.path), { cache: 'no-cache' });
        if (!response.ok) throw new Error(`讀不到 ${item.path}`);
        text = await response.text();
    }
    const { fragment, notes } = markdownToFragment(text, item.path);
    if (id !== renderId) return;

    markRhymes(fragment);
    if (item.tune?.group === '曲') shrinkExtras(fragment);
    // 正文自己就以標題開頭時，不再重複顯示篇名
    if (fragment.firstElementChild?.tagName === 'H1' && !fragment.firstElementChild.textContent.trim()) fragment.firstElementChild.remove();
    const hasOwnTitle = fragment.firstElementChild?.tagName === 'H1';
    const meta = [
        item.words && `${formatNumber(item.words)} 字`,
        item.written ? `${item.written} 寫` : item.date && `${item.date} 收錄`
    ].filter(Boolean).join('　');

    setPage(item.title, `
        ${breadcrumb(item)}
        <div class="reader${item.type === 'novel' ? ' book' : ''}">
            <div class="reader-tools">
                ${contentsLink(item) ? `<a class="btn" href="${contentsLink(item)}">← 回目錄</a>` : ''}
                <button class="btn" data-action="direction"></button>
                <button class="btn" data-action="focus">閱讀模式</button>
                <span class="btn size-group" role="group" aria-label="字的大小"><button data-action="smaller" aria-label="字縮小">－</button><input class="size-now" type="text" inputmode="numeric" maxlength="2" autocomplete="off" aria-label="幾號字，可以直接輸入 14 到 32"><button data-action="larger" aria-label="字放大">＋</button></span>
                <button class="btn" data-action="tones" hidden>逐字對照</button>
                <button class="btn" data-action="notes" hidden>邊注</button>
                ${item.share ? '<button class="btn" data-action="share">複製連結</button>' : ''}
                <button class="btn more-button" data-action="more" aria-expanded="false" aria-controls="more-tools" hidden>更多</button>
                <div id="more-tools" class="more-tools"></div>
                <div class="reader-where">
                    <a class="reader-title" href="${contentsLink(item) || '#/'}" title="${escapeHtml(item.title)}（回目錄）">${escapeHtml(item.title)}</a>
                    ${item.collections.length ? `<span class="reader-world">${item.collections.map(name => `<a href="${collectionLink(name)}">${escapeHtml(name)}</a>`).join('、')}</span>` : ''}
                </div>
            </div>
            <div class="sheet"><article class="page" tabindex="0" aria-label="${escapeHtml(item.title)}">
                <header>
                    ${hasOwnTitle ? '' : `<h1>${escapeHtml(item.title)}</h1>`}
                    ${meta ? `<p class="meta">${meta}</p>` : ''}
                </header>
            </article></div>
        </div>
        ${chapterNav(item)}
        <p class="typo-note">看到錯字？<a href="${escapeHtml(typoLink(item))}" target="_blank" rel="noopener noreferrer">跟作者說</a></p>
        ${relatedSection(item)}`);
    const page = content.querySelector('.page');
    page.dataset.path = item.path;
    if (item.series) follow(item.series);
    const hasTones = item.poems !== undefined && applyTones(fragment, item.tune?.sheets);
    if (item.poems !== undefined) layOutPoems(fragment);
    page.append(fragment);
    readerNotes = notes.length ? createNotes(notes, page, isVertical) : null;
    drawMath(page);
    content.querySelector('[data-action="tones"]').hidden = !hasTones;
    page.addEventListener('wheel', event => {
        // 直排時把上下滾動換成左右翻；翻到底就讓整頁繼續捲
        if (!isVertical() || event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
        const step = event.deltaMode === 1 ? event.deltaY * 32 : event.deltaY;
        const before = page.scrollLeft;
        page.scrollLeft -= step;
        if (page.scrollLeft !== before) event.preventDefault();
    }, { passive: false });
    page.addEventListener('scroll', watchPosition, { passive: true });
    applyReaderSettings();
    setupTools(content.querySelector('.reader-tools'));
    const resume = resumeAt?.path === item.path ? resumeAt : null;
    resumeAt = null;
    const hits = findAt?.path === hideNumbers(item.path) ? findInPage(page, findAt) : [];
    findAt = null;
    if (hits.length) {
        if (window.Highlight) CSS.highlights.set('hit', new Highlight(...hits));
        scrollToBlock(page, hits[0]);
        document.fonts.ready.then(() => { if (id === renderId) scrollToBlock(page, hits[0]); });
    }
    if (resume) {
        resumeReading(page, resume);
        // 字型載入後排版會變，再對準一次
        document.fonts.ready.then(() => { if (id === renderId) resumeReading(page, resume); });
    }
}

// 內容寫在 自我介紹.md
async function renderAbout(id) {
    const file = '自我介紹.md';
    const response = await fetch(encodePath(file), { cache: 'no-cache' });
    if (!response.ok) throw new Error(`讀不到 ${file}`);
    const { fragment } = markdownToFragment(await response.text(), file);
    if (id !== renderId) return;
    setPage('自我介紹', `<div class="about-page">
        ${document.documentElement.dataset.look === 'sanglin' ? `<div class="lounger court">
            <p><span class="clause">自己看。</span></p>
            <svg viewBox="-28 -78 60 80" aria-hidden="true"><path class="y-robe" d="M-19 0Q-22 -14 -9 -19H9Q22 -14 19 0Z"/><path class="y-fold" d="M-9 -19Q-15 -12 -13 -4M9 -19Q15 -12 13 -4"/><path class="y-hemband" d="M-20.300 -4.500Q0 -2 20.300 -4.500L19 0H-19Z"/><path class="y-pleat" d="M-14.500 -3.500v3.500M-9.500 -3v3M-4.800 -2.800v2.800M0 -2.700v2.700M4.800 -2.800v2.800M9.500 -3v3M14.500 -3.500v3.500"/><path class="y-robe" d="M-9 -30.500Q0 -34 9 -30.500L8 -16H-8Z"/><ellipse class="y-shade" cx="0" cy="-31" rx="8.500" ry="3"/><path class="y-collar" d="M-4.500 -32.500L1 -23L5.500 -32.500"/><path class="y-sash" stroke-width="2.600" d="M-2.800 -15L-5 -5M2.300 -15L6 -5"/><path class="y-sash" stroke-width="2.800" stroke-linecap="butt" d="M-7.800 -15H7.800"/><path class="y-belt" stroke-width="3.200" d="M-8.200 -18H8.200"/><path class="y-studs" d="M-6.500 -18H7"/><path class="y-cord" stroke-width=".9" d="M0 -13.500Q-5 -17 -5 -13.500Q-5 -10 0 -13.500Q5 -17 5 -13.500Q5 -10 0 -13.500M0 -13.500l-1.800 5M0 -13.500l1.800 5"/>
            <path class="y-robe" d="M-8.500 -30L-17 -18Q-18.500 -9 -11.500 -10.500L-6 -31.500Z"/><path class="y-fold" d="M-16 -17.500Q-13 -15.500 -11.500 -18"/><path class="y-hemband" d="M-10.800 -33L-5.500 -32L-6.300 -28.500L-11.800 -29.800Z"/>
            <path class="y-robe" d="M6 -31.500Q11.500 -31 13.500 -27.500L15.500 -35.500L22 -34.500L22 -15Q19 -8.500 15.500 -15.500L8 -21Z"/><path class="y-fold" d="M15.500 -15.500Q16.500 -21 14.500 -24"/><path class="y-hemband" d="M15.300 -38.500L22.200 -37.500L22 -34L15.500 -35Z"/>
            <g transform="translate(0 -44) rotate(-5) scale(1.45)">${YANG_HEAD}<path class="y-hair" d="M-7.600 -5.800L-6.800 -1.200L-4.700 -5.500L-2.200 -2.300L-.2 -5.800L2.300 -2.600L4.400 -5.500L6.900 -1.200L7.700 -5.800Z"/></g>
            <circle class="y-hand" cx="-9.300" cy="-34.500" r="2.800"/><circle class="mirror" cx="22.500" cy="-47" r="7.500"/><circle class="mirror-face" cx="22.500" cy="-47" r="5.300"/><path class="mirror-shine" d="M19 -49Q20.500 -52 23.500 -51.500"/><circle class="y-hand" cx="18.800" cy="-39.800" r="2.800"/></svg>
        </div>` : `<div class="lounger">
            <p>${AT_ABOUT.split(/(?<=[，。！？])/).map(part => `<span class="clause">${escapeHtml(part)}</span>`).join('')}</p>
            <svg viewBox="-24 -37 40 38" aria-hidden="true"><path d="M4 -18L0 -1L-9 -11L-13 -1M4 -15L10 -9L12 -1"/><path class="foot" d="M0 -1L-7 -13L-18 -10"/><circle cx="4.500" cy="-25" r="7"/><path class="face" d="M3 -26.500v.1M-.5 -26.500v.1M3.500 -22.800Q1 -20.600 -1 -23.400"/><use href="#blossom" x="4" y="-37" width="9" height="9"/></svg>
        </div>`}
        <article class="about"></article>
    </div>`);
    content.querySelector('.about').append(fragment);
}

// ---------- 換頁 ----------

// 瀏覽器的「複製醒目顯示文字的連結」會把 # 後面換掉，所以 ?p= 也記著是哪一頁：文章記分享頁的代號，其他頁記路徑
const shareId = item => item.share.replace(/^s\/|\.html$/g, '');
function readAddress() {
    const page = !location.hash && new URLSearchParams(location.search).get('p');
    if (!page) return readHash();
    const item = items.find(item => item.share && (shareId(item) === page || item.oldShares?.includes(`s/${page}.html`)));
    return item ? item.path : page.replace(/\/+$/, '');
}
function writeAddress(item) {
    if (!location.hash && location.search) return; // 從這種連結進來的，網址不動，瀏覽器才找得到那句
    const page = item?.share ? shareId(item) : encodePath(currentPath);
    history.replaceState(history.state, '', location.pathname + (page && `?p=${page}`) + (item ? itemLink(item) : location.hash));
}

function readHash() {
    try {
        return decodeURIComponent(location.hash.replace(/^#\/?/, '')).replace(/\/+$/, '');
    } catch (error) {
        return '';
    }
}

// 搬過家的檔案，舊連結轉到新位置
const MOVED = {
    '原創角色/楊廣/楊廣設定.md': '設定/地獄Co.,Ltd/楊廣設定.md'
};

// 改過名的資料夾與故事集，舊連結轉到新名稱
const RENAMED = { 我的詩詞: '一二三詩詞曲', 搞事曲兒: '一二三詩詞曲', 詩詞曲: '一二三詩詞曲', 楊杲: '如果大隨天子' };
const renamed = path => path.replace(/^(小說|故事集)\/(?:\d+-)?([^/]+)(?=\/|$)/, (all, root, name) => Object.hasOwn(RENAMED, name) ? `${root}/${RENAMED[name]}` : all);

async function route() {
    const id = ++renderId;
    window.CSS?.highlights?.delete('hit');
    currentPath = readAddress();
    if (MOVED[currentPath]) return location.replace('#/' + encodePath(MOVED[currentPath]));
    if (renamed(currentPath) !== currentPath) return location.replace('#/' + encodePath(renamed(currentPath)));
    // 網址不含編號，這裡換回實際路徑；帶編號的舊連結也能開
    const wanted = hideNumbers(currentPath);
    const target = items.find(i => i.path === currentPath) || items.find(i => hideNumbers(i.path) === wanted) || items.find(i => i.aliases?.includes(wanted));
    if (target) {
        currentPath = target.path;
    }
    // 故事集改名後，舊的故事集連結轉到文章現在所在的那個
    const [, oldStory] = currentPath.match(/^(?:故事集|小說)\/([^/]+)$/) || [];
    if (oldStory && !items.some(i => inCollection(i, oldStory) || hideNumbers(i.path).startsWith(`小說/${oldStory}/`))) {
        const settled = items.find(i => i.aliases?.some(old => old.startsWith(`小說/${oldStory}/`)));
        if (settled?.collections.length) return location.replace('#/' + encodePath(`故事集/${settled.collections[0]}`));
    }
    writeAddress(target);
    document.body.classList.toggle('at-home', !currentPath);
    closeMenu();
    renderSidebar();
    window.scrollTo(0, 0);

    const item = target;
    const folder = hideNumbers(currentPath + '/');
    const inFolder = visibleItems().filter(i => hideNumbers(i.path).startsWith(folder));
    if (!currentPath) renderHome();
    else if (currentPath.startsWith('搜尋/')) await renderSearch(currentPath.slice(3), id);
    else if (currentPath.startsWith('故事集/')) renderCollection(currentPath.slice(4));
    else if (currentPath === OMEN_PAGE) renderOmens();
    else if (currentPath === HIDDEN_PAGE) await renderHidden(id);
    else if (currentPath === '圖庫') renderListing('圖庫', ofType('image'), '還沒有圖片。');
    else if (currentPath === '小說') renderAllNovels();
    else if (currentPath === '尋他') location.replace('#/'); // 這一頁拿掉了，舊網址帶回首頁
    else if (currentPath === '自我介紹') await renderAbout(id).catch(error => {
        console.error(error);
        if (id === renderId) setPage('自我介紹', '<h1>自我介紹</h1><p>這頁暫時讀不到，請重新整理再試一次。</p>');
    });
    else if (currentPath === '設定' && isPeeking()) setPage('設定', `<h1>設定</h1>${settingsTree(ofType('document'))}`);
    else if (currentPath === PEOPLE_PAGE && isPeeking()) renderPeople();
    else if (currentPath === PEOPLE_PAGE || currentPath === '設定' && !isPeeking() || item && isHidden(item)) setPage('設定', `<h1>這裡藏著設定</h1><p>確定要看嗎？</p>${peekButton()}`);
    else if (item?.type === 'webpage') location.replace(encodePath(item.path));
    else if (item?.type === 'image') renderImage(item);
    else if (item && /\.(md|txt)$/i.test(item.path)) {
        try {
            await renderReader(item, id);
        } catch (error) {
            console.error(error);
            if (id === renderId) setPage(item.title, `<h1>${escapeHtml(item.title)}</h1><p>這篇暫時讀不到，請重新整理再試一次。</p>`);
        }
    }
    else if (item) renderOtherFile(item);
    else if (currentPath.startsWith('小說/') && inFolder.length) location.replace(contentsLink(inFolder[0]));
    else if (inFolder.length) renderListing(currentPath.split('/').pop(), inFolder, '');
    else setPage('找不到頁面', '<h1>找不到這一頁</h1><p>它可能搬家或改名了。可以<a href="#/">回首頁</a>，或按上面的「貞」隨機讀一篇。</p>');
}

// 只抽小說；有按「偷看」時才會連設定一起抽。圖庫不抽
// 貞：照甲骨占卜的做法。先看腹甲背面，線香灼在鑽出來的圓凹上；翻到正面，同一處裂出兆紋，「卜」的一聲
const PLATE = 'M100 14C128 14 150 30 158 58C160 70 162 80 172 88L174 150C166 158 160 168 158 184C156 212 146 240 128 257L116 270L108 255L100 236L92 255L84 270L72 257C54 240 44 212 42 184C40 168 34 158 26 150L28 88C38 80 40 70 42 58C50 30 72 14 100 14Z'; // 腹甲的輪廓
const SEAMS = 'M100 14L101 38L99 62L101 92L98 121L101 152L99 185L101 214L100 236M70 34L74 44L82 52L91 56L100 62L109 56L118 52L126 44L130 34M82 52L68 60L57 63L43 70M118 52L132 60L143 63L157 70M27 120L44 117L60 119L80 117L98 121L120 117L140 119L156 117L173 120M42 186L56 183L70 185L86 182L99 185L114 182L130 185L144 183L158 186M60 230L80 226L100 223L120 226L140 230'; // 甲片之間的接縫
// 骨頭的質感：深淺不均的色塊、順著長的細紋、小斑點，邊緣內側一圈亮（厚度）。只是幾十條淡淡的線，不用濾鏡，手機也不吃力
const BONE = (() => {
    let seed = 97;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const n = v => v.toFixed(1);
    let light = '', dark = '', dots = '';
    for (let i = 0; i < 64; i++) {
        const x = 26 + random() * 148, y = 14 + random() * 240, length = 8 + random() * 22, lean = (random() - .5) * 5;
        const line = `M${n(x)} ${n(y)}q${n(lean)} ${n(length / 2)} ${n(lean * .4)} ${n(length)}`;
        if (i % 3) dark += line; else light += line;
    }
    for (let i = 0; i < 14; i++) dots += `<circle cx="${n(24 + random() * 152)}" cy="${n(14 + random() * 244)}" r="${n(.5 + random() * .9)}"/>`;
    // 舊骨頭的斑駁：邊緣暈開、大小濃淡不一的色塊，互相疊著，看不出一圈一圈。[x, y, 橫半徑, 直半徑, 轉幾度, 濃淡]
    const stains = [[60, 72, 38, 24, 20, .16], [142, 118, 30, 44, -15, .13], [82, 198, 44, 26, 10, .15], [130, 236, 26, 18, -25, .1], [112, 40, 40, 16, 5, .1], [44, 140, 22, 36, 12, .09], [156, 186, 20, 30, 30, .1], [100, 120, 50, 30, -8, .06]]
        .map(([x, y, rx, ry, turn, alpha]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" transform="rotate(${turn} ${x} ${y})" fill="url(#bone-stain)" opacity="${alpha * 5}"/>`).join('');
    return `<g clip-path="url(#bone-clip)" class="oracle-bone">${stains}<rect width="200" height="280" fill="url(#bone-light)"/><path class="bone-dark" d="${dark}"/><path class="bone-light" d="${light}"/><g class="bone-dots">${dots}</g><path class="bone-rim" d="${PLATE}"/></g>`;
})();
const BONE_DEFS = `<defs><clipPath id="bone-clip"><path d="${PLATE}"/></clipPath><radialGradient id="bone-light" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#fff6dc" stop-opacity=".34"/><stop offset=".55" stop-color="#fff6dc" stop-opacity="0"/><stop offset="1" stop-color="#4a2c10" stop-opacity=".3"/></radialGradient><radialGradient id="bone-stain"><stop offset="0" stop-color="#784e22" stop-opacity=".2"/><stop offset=".5" stop-color="#784e22" stop-opacity=".1"/><stop offset="1" stop-color="#784e22" stop-opacity="0"/></radialGradient><radialGradient id="bone-pit" cx=".4" cy=".35" r=".75"><stop offset="0" stop-color="#6e4826"/><stop offset=".7" stop-color="#9a6c40"/><stop offset="1" stop-color="#c79a66"/></radialGradient></defs>`;
const SHELL = `<path class="oracle-plate" d="${PLATE}"/>${BONE}<path class="oracle-seams" d="${SEAMS}"/><path class="oracle-edge" d="${PLATE}"/>`;
// 背面十二組鑽鑿的位置（鑿槽的中心）；左右對稱，圓凹都在鑿槽靠中縫的那一側
const PITS = [[92, 121], [92, 150], [150, 121], [150, 150], [206, 120], [206, 144]].flatMap(([y, x]) => [{ x, y }, { x: 200 - x, y }]);
// 兆紋的十六種形狀。直的是主幹（照鑿槽裂），其他是兆枝（往圓凹那邊裂）；x 往中縫為正，放到另外半邊時左右相反
const TRUNK = [[0, -15], [0, 15]];
const WAVE = Array.from({ length: 11 }, (_, i) => [i * 1.5, i % 2 ? -1.1 : 1.1]);
const OMENS = [
    { trunks: [TRUNK], twigs: [[[0, 0], [15, 0]]] },
    { trunks: [TRUNK], twigs: [[[0, 0], [15, -6]]] },
    { trunks: [TRUNK], twigs: [[[0, -2], [15, 5]]] },
    { trunks: [TRUNK], twigs: [[[0, 0], [10, -3], [15, 2]]] },
    { trunks: [TRUNK], twigs: [[[0, 0], [11, 3], [15, -1]]] },
    { trunks: [TRUNK], twigs: [[[0, 0], [11, 0], [15, -3]], [[11, 0], [15, 3]]] },
    { trunks: [TRUNK], twigs: [[[0, -2], [15, 5]], [[8, 2], [12, -3]]] },
    { trunks: [TRUNK], twigs: [[[0, 2], [15, -2]], [[11, -1], [12, -9]], [[11.5, -5], [8, -8]]] },
    { trunks: [TRUNK], twigs: [[[-8, 1], [8, -1]]] },
    { trunks: [TRUNK], twigs: [[[0, -3], [-9, 2]], [[0, -3], [10, 0]]] },
    { trunks: [TRUNK], twigs: [WAVE], plain: true },
    { trunks: [TRUNK, [[10, -15], [10, 15]]], twigs: [[[0, 0], [10, 0]]] },
    { trunks: [TRUNK, [[9, -12], [9, 15]]], twigs: [[[0, 1], [9, 1]], [[9, 1], [17, -5]]] },
    { trunks: [[[0, -10], [0, 12]], [[7, -14], [7, 14]]], twigs: [], rare: true },
    { trunks: [TRUNK], twigs: [], rare: true },
    { trunks: [[[0, -15], [0, 11], [-2, 14], [-5, 14]]], twigs: [], rare: true }
];
// 把幾個點連成一條裂痕：每段中間稍微歪一下，才不會像尺畫的
function crackPath(points, at, side, plain) {
    const spot = ([x, y]) => `${(at.x + x * side * 1.35).toFixed(1)} ${(at.y + y * 1.35).toFixed(1)}`;
    const all = [points[0]];
    for (let i = 1; i < points.length; i++) {
        const [x0, y0] = points[i - 1];
        const [x1, y1] = points[i];
        const length = Math.hypot(x1 - x0, y1 - y0);
        if (!plain && length > 6) {
            const bend = (i % 2 ? 1 : -1) * .9;
            all.push([(x0 * 2 + x1) / 3 - (y1 - y0) / length * bend, (y0 * 2 + y1) / 3 + (x1 - x0) / length * bend]);
            all.push([(x0 + x1 * 2) / 3 + (y1 - y0) / length * bend, (y0 + y1 * 2) / 3 - (x1 - x0) / length * bend]);
        }
        all.push(points[i]);
    }
    return 'M' + all.map(spot).join('L');
}
// 卜兆圖鑑：每按一次「貞」，那次裂出的卜兆就記在讀者自己的瀏覽器裡
const OMEN_PAGE = '卜兆圖鑑';
const OMEN_NAMES = ['第一類', '第二類', '第三類', '第四類', '第五類', '第六類 I 型', '第六類 II 型', '第六類 III 型', '第七類 I 型', '第七類 II 型', '第八類', '第九類', '第十類', '第十一類', '第十二類 I 型', '第十二類 II 型'];
function collectedOmens() {
    try {
        const saved = JSON.parse(localStorage.getItem('omens') || '{}');
        return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
    } catch {
        return {};
    }
}
function collectOmen(omen) {
    const saved = collectedOmens();
    const isNew = !saved[omen];
    saved[omen] = (saved[omen] || 0) + 1;
    localStorage.setItem('omens', JSON.stringify(saved));
    // 剛好集到 4、8、16 種時說一聲（等動畫演完）
    const word = isNew && { 4: '兆貞吉！', 8: '舞桑林！', 16: '十六種卜兆集滿了！' }[Object.keys(saved).length];
    if (word) setTimeout(() => showToast(`${word}去卜兆圖鑑看看`), 2600);
}
function renderOmens() {
    const saved = collectedOmens();
    const have = OMENS.filter((_, i) => saved[i]).length;
    const at = { x: 0, y: 0 };
    setPage(OMEN_PAGE, `
        <h1>${OMEN_PAGE}</h1>
        <p class="omen-count">每種卜兆現在學界沒有定論，但是既然你來了，那通通是<button class="link-button" data-action="dice" title="隨機帶你去一篇">貞</button>吉！<br>你已獲得 ${have}/${OMENS.length} 種卜兆ㄌ，往大大大吉邁進吧！</p>
        <ul class="omen-grid">${OMENS.map(({ trunks, twigs, plain }, i) => `
            <li class="${saved[i] ? '' : 'missing'}">
                <svg viewBox="-30 -27 60 54" role="img" aria-label="${saved[i] ? OMEN_NAMES[i] : '還沒遇到'}">
                    ${saved[i] ? trunks.map(points => `<path class="trunk" d="${crackPath(points, at, 1)}"/>`).join('') + twigs.map(points => `<path d="${crackPath(points, at, 1, plain)}"/>`).join('') : '' /* 還沒遇到的不畫，免得先看到答案 */}
                </svg>
                <span>${saved[i] ? `${OMEN_NAMES[i]}<small>遇過 ${saved[i]} 次</small>` : '？？？'}</span>
            </li>`).join('')}</ul>
        <div class="omen-reward"></div>`);
    // 獎勵一（集到 4 種）「兆貞吉」：摘句圖卡多一款龜甲底，在做圖卡的視窗裡切換
    const reward = content.querySelector('.omen-reward');
    if (have >= 4) {
        reward.insertAdjacentHTML('beforeend', '<h2>兆貞吉</h2><p>摘句圖卡多了一款龜甲底，做圖卡時可以切換。</p>');
    } else reward.insertAdjacentHTML('beforeend', '<p class="omen-next">集到 4 種：？？？</p>');
    // 獎勵二（集到 8 種）「舞桑林」：可以切換的另一套外觀
    if (have >= 8) {
        const look = document.documentElement.dataset.look || '';
        reward.insertAdjacentHTML('beforeend', `<h2>舞桑林</h2><p>網站多了一套外觀：深色是飄金箔的洛陽城，淺色是雨裡的祭台。</p><p>${[['', '梅花'], ['sanglin', '舞桑林']].map(([key, name]) => `<button class="btn" data-action="siteLook" data-look="${key}" aria-pressed="${key === look}">${name}</button>`).join(' ')}</p>`);
    } else reward.insertAdjacentHTML('beforeend', '<p class="omen-next">集到 8 種：？？？</p>');
    // 獎勵三（集滿）：大貞人證書
    reward.insertAdjacentHTML('beforeend', have === OMENS.length ? '<p><button class="btn" data-action="certificate">領「大貞人」證書</button></p>' : '<p class="omen-next">集滿 16 種：？？？</p>');
    // 集滿了，而且作者有放隱藏咚咚，才出現入口
    if (have === OMENS.length) {
        fetch(HIDDEN_FILE, { method: 'HEAD' }).then(response => {
            if (response.ok && reward) reward.insertAdjacentHTML('beforeend', `<p><a class="btn" href="${pageLink(HIDDEN_PAGE)}">集滿了！打開隱藏咚咚</a></p>`);
        }).catch(() => {});
    }
}

// 隱藏咚咚：放在網站上的是亂碼（scripts/hide_article.py 做的），集滿十六種卜兆才解開
const HIDDEN_PAGE = `${OMEN_PAGE}/隱藏咚咚`;
const HIDDEN_FILE = encodeURIComponent('隱藏咚咚.txt');
const HIDDEN_KEY = '浮言亂語·大貞人';
async function unscramble(encoded) {
    const data = Uint8Array.from(atob(encoded.trim()), letter => letter.charCodeAt(0));
    const key = new TextEncoder().encode(HIDDEN_KEY);
    for (let block = 0; block * 32 < data.length; block++) {
        const seed = new Uint8Array(key.length + 4);
        seed.set(key);
        new DataView(seed.buffer).setUint32(key.length, block);
        const mask = new Uint8Array(await crypto.subtle.digest('SHA-256', seed));
        for (let i = 0; i < 32 && block * 32 + i < data.length; i++) data[block * 32 + i] ^= mask[i];
    }
    return new TextDecoder().decode(data);
}
async function renderHidden(id) {
    const saved = collectedOmens();
    const response = OMENS.every((_, i) => saved[i]) ? await fetch(HIDDEN_FILE, { cache: 'no-cache' }) : null;
    if (!response?.ok) {
        location.replace(pageLink(OMEN_PAGE)); // 還沒集滿，或還沒有隱藏咚咚
        return;
    }
    const plain = await unscramble(await response.text());
    const cut = plain.indexOf('\n');
    const body = plain.slice(cut + 1);
    await renderReader({ path: HIDDEN_PAGE, title: plain.slice(0, cut), type: 'novel', tags: [], collections: [], words: body.replace(/\s/g, '').length }, id, body);
    if (id !== renderId) return;
    // 它不屬於哪個故事集，「回目錄」和上面的位置都指回圖鑑
    const back = pageLink(OMEN_PAGE);
    content.querySelector('.breadcrumb').innerHTML = `<a href="#/">首頁</a> › <a href="${back}">${OMEN_PAGE}</a>`;
    content.querySelectorAll('.reader-tools a[href]').forEach(link => { link.href = back; });
}

let lastOmen = -1;
function oracleScene() {
    // 少見的幾種（看不出卜字的）出現機會小一點；不連續兩次一樣
    let omen;
    do omen = Math.floor(Math.random() * OMENS.length);
    while (omen === lastOmen || (OMENS[omen].rare && Math.random() < .6));
    lastOmen = omen;
    collectOmen(omen);
    const { trunks, twigs, plain } = OMENS[omen];
    const pit = PITS[Math.floor(Math.random() * PITS.length)];
    const inward = pit.x > 100 ? -1 : 1; // 背面：圓凹在鑿槽靠中縫的一側
    const burn = { x: pit.x + inward * 8.5, y: pit.y };
    const front = { x: 200 - pit.x, y: pit.y }; // 翻到正面，左右相反
    const side = front.x > 100 ? -1 : 1; // 兆枝朝中縫
    const pits = PITS.map(({ x, y }) => `<ellipse cx="${x}" cy="${y}" rx="3.2" ry="9.5"/><circle cx="${x + (x > 100 ? -1 : 1) * 8.5}" cy="${y}" r="5"/>`).join('');
    const { x, y } = burn;
    return `
    <svg viewBox="0 0 304 280" aria-hidden="true">
        ${BONE_DEFS}
        <g class="oracle-back">
            ${SHELL}
            <g class="oracle-pits">${pits}</g>
            <circle class="oracle-char" cx="${x}" cy="${y}" r="7"/>
            <circle class="oracle-glow" cx="${x}" cy="${y}" r="5.5"/>
            <path class="oracle-smoke" pathLength="1" d="M${x} ${y - 6}c-8 -14 8 -24 0 -38c-7 -12 7 -22 1 -36"/>
            <g class="oracle-incense"><path d="M${x + .5} ${y + 1}l82 111"/><circle cx="${x + .5}" cy="${y + 1}" r="4.6"/></g>
        </g>
        <g class="oracle-front">
            ${SHELL}
            <g class="oracle-spots"><circle cx="60" cy="100" r="2"/><circle cx="142" cy="78" r="1.5"/><circle cx="118" cy="200" r="2.2"/><circle cx="84" cy="168" r="1.4"/><circle cx="150" cy="140" r="1.8"/><circle cx="76" cy="226" r="1.6"/><circle cx="112" cy="36" r="1.5"/></g>
            ${trunks.map(points => `<path class="oracle-crack" pathLength="1" d="${crackPath(points, front, side)}"/>`).join('')}
            ${twigs.map(points => `<path class="oracle-crack late" pathLength="1" d="${crackPath(points, front, side, plain)}"/>`).join('')}
        </g>
        <g class="oracle-pop"><path d="M204 96L191 106L204 116"/><text x="252" y="106" text-anchor="middle">卜</text></g>
    </svg>`;
}
let rolling = null;
let drawn = null; // 「貞」抽到、已經先抓好的那一篇：{ path, text }
function rollDice() {
    if (rolling) return rolling(); // 再按一次就跳過動畫
    const target = pickRandom([...ofType('novel'), ...ofType('document')].filter(item => item.path !== currentPath));
    if (!target) return;
    const leave = () => { location.href = itemLink(target); };
    // 裝置設了「減少動態效果」的人看簡單版：不翻面、不抖，裂紋和「卜」淡淡浮出來
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // 動畫時先把那一篇抓起來，等一下直接用，不用再等網路
    const text = fetch(encodePath(target.path), { cache: 'no-cache' }).then(response => response.ok ? response.text() : undefined).catch(() => undefined);
    drawn = { path: target.path, text };
    const stage = document.createElement('div');
    stage.className = calm ? 'oracle calm' : 'oracle';
    stage.innerHTML = oracleScene();
    document.body.append(stage);
    // 「卜」抖完（約 1.95 秒）就換頁；龜甲留到新的一頁畫好才收，中間不會露出舊的那一頁
    const timer = setTimeout(() => rolling(), calm ? 1300 : 1950);
    rolling = () => {
        clearTimeout(timer);
        rolling = null;
        const done = () => {
            watcher.disconnect();
            clearTimeout(giveUp);
            stage.remove();
        };
        const watcher = new MutationObserver(done);
        watcher.observe(content, { childList: true });
        const giveUp = setTimeout(done, 2500);
        leave();
    };
    const shown = Date.now();
    stage.addEventListener('click', () => { if (Date.now() - shown > 400) rolling(); }); // 手機有時一次點擊會算成兩下，剛出現時不當成跳過
}

function closeMenu() {
    sidebar.classList.remove('open');
    topbar.classList.remove('searching');
    updateMenuButton();
}

function updateThemeButton() {
    themeButton.textContent = document.documentElement.dataset.theme === 'dark' ? '淺色' : '深色';
}

// ---------- 操作 ----------

// 手機的頂列只有一排：放得下幾顆就放幾顆，剩下的收進選單
const isNarrow = matchMedia('(max-width: 800px)');
const menuTools = document.getElementById('menu-tools');
const topActions = document.querySelector('.topbar-actions');
const topButtons = [...topActions.children];
function fitTopbar() {
    topActions.append(...topButtons);
    topbar.classList.remove('tight');
    if (isNarrow.matches) {
        const room = topbar.getBoundingClientRect().right - parseFloat(getComputedStyle(topbar).paddingRight) + 1;
        const waiting = topButtons.slice(1).concat(topButtons[0]); // 骰子最後才收
        while (topActions.getBoundingClientRect().right > room && waiting.length) menuTools.append(waiting.shift());
        topbar.classList.toggle('tight', !waiting.length);
    }
    document.documentElement.style.setProperty('--topbar-height', topbar.offsetHeight + 'px');
}
// 有些手機瀏覽器把字放大時，em 不會跟著變大，縮排兩字就不到兩字；量出一個字實際是幾 em
function measureText() {
    const probe = document.createElement('span');
    probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;font:20px var(--serif)';
    probe.textContent = '字'.repeat(10);
    document.body.append(probe);
    const text = probe.offsetWidth;
    probe.textContent = '';
    probe.style.width = '10em';
    const scale = text / probe.offsetWidth;
    probe.remove();
    document.documentElement.style.setProperty('--text-scale', scale > .8 && scale < 4 ? scale.toFixed(3) : 1);
}
function fitScreen() {
    measureText();
    fitTopbar();
}

const actions = {
    dice: rollDice,
    siteLook(button) {
        if (button.dataset.look) {
            localStorage.setItem('look', button.dataset.look);
            document.documentElement.dataset.look = button.dataset.look;
        } else {
            localStorage.removeItem('look');
            delete document.documentElement.dataset.look;
        }
        content.querySelectorAll('[data-action="siteLook"]').forEach(other => other.setAttribute('aria-pressed', other === button));
    },
    async certificate() {
        card = { certificate: true };
        cardDialog.showModal();
        await drawCard();
    },
    moreQuotes: () => { content.querySelector('.quotes').innerHTML = nextQuotes(allQuotes()); },
    peek: togglePeek,
    share: () => copyText(SITE + items.find(item => item.path === currentPath).share, '已複製連結'),
    async copyQuote(button) {
        if (!await copyText(quoteText(button.parentElement.firstElementChild.textContent, button.dataset.title), '抄好了')) return;
        button.classList.add('done');
        setTimeout(() => button.classList.remove('done'), 1500);
    },
    seen(button) {
        follow(button.dataset.series);
        content.querySelector('.resume').outerHTML = resumeBox();
    },
    forget(button) {
        saveProgress(loadProgress().filter(entry => entry.work !== button.dataset.work));
        content.querySelector('.resume').outerHTML = resumeBox();
    },
    direction() {
        keepPosition(() => {
            localStorage.setItem('writingMode', isVertical() ? 'horizontal' : 'vertical');
            applyReaderSettings();
        });
    },
    tones: () => keepPosition(() => {
        localStorage.setItem('tones', localStorage.getItem('tones') === 'on' ? 'off' : 'on');
        applyReaderSettings();
    }),
    notes: () => keepPosition(() => {
        localStorage.setItem('sideNotes', wantsMargin() ? 'off' : 'on');
        applyReaderSettings();
    }),
    more(button) {
        const open = content.querySelector('.reader-tools').classList.toggle('open');
        button.setAttribute('aria-expanded', String(open));
    },
    smaller: () => changeFontSize(-1),
    larger: () => changeFontSize(1),
    focus() {
        keepPosition(() => {
            sessionStorage.setItem('focus', isFocused() ? 'off' : 'on');
            updateFocus();
            applyReaderSettings();
        });
        (isFocused() ? content.querySelector('.page') : content.querySelector('[data-action="focus"]')).focus({ preventScroll: true });
    }
};

function closeTools() {
    content.querySelector('.reader-tools')?.classList.remove('open');
    content.querySelector('[data-action="more"]')?.setAttribute('aria-expanded', 'false');
}

// 直接輸入幾號字：按 Enter 或點別處套用，超出範圍用最接近的，亂打就還原
content.addEventListener('change', event => {
    if (!event.target.matches('.size-now')) return;
    const wanted = parseInt(event.target.value, 10);
    if (Number.isFinite(wanted)) changeFontSize(wanted - fontSize());
    else event.target.value = fontSize();
});
content.addEventListener('keydown', event => {
    if (event.key === 'Enter' && event.target.matches('.size-now')) event.target.blur();
});
content.addEventListener('focusin', event => { if (event.target.matches('.size-now')) event.target.select(); });

function changeFontSize(step) {
    keepPosition(() => {
        localStorage.setItem('fontSize', Math.min(MAX_SIZE, Math.max(MIN_SIZE, fontSize() + step)));
        applyReaderSettings();
    });
}

document.addEventListener('click', event => {
    const resume = event.target.closest('[data-resume]');
    const hit = event.target.closest('[data-find]');
    if (hit && !event.ctrlKey && !event.metaKey && !event.shiftKey) findAt = { path: decodeURIComponent(hit.hash.slice(2)), line: hit.dataset.find, words: hit.dataset.words.split(' ') };
    if (resume) resumeAt = loadProgress().find(entry => entry.path === resume.dataset.resume);
    const button = event.target.closest('[data-action]');
    if (button) actions[button.dataset.action](button);
    // 「更多」裡會離開目前畫面的，按完就收起來；點其他地方也收
    if (!event.target.closest('.reader-tools') || button?.matches('[data-action="focus"], [data-action="share"]')) closeTools();
});
// 手機沒有游標：第一下先看簡介，第二下才進去
let touched = false;
document.addEventListener('pointerdown', event => { touched = event.pointerType === 'touch'; });
document.addEventListener('click', event => {
    const volume = event.target.closest('.volume');
    const isPreview = touched && event.detail && volume?.querySelector('.volume-page') && !volume.classList.contains('open');
    document.querySelectorAll('.volume.open').forEach(other => other.classList.toggle('open', other === volume));
    if (!isPreview) return;
    event.preventDefault();
    volume.classList.add('open');
});
addEventListener('scroll', watchPosition, { passive: true });
document.addEventListener('selectionchange', placeQuoteButton);
quoteTools.addEventListener('pointerdown', event => {
    event.preventDefault(); // 按下時不要取消選取
    pressing = true;
});
for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, () => {
    if (!pressing) return;
    setTimeout(() => { pressing = false; placeQuoteButton(); }, 400);
});
const cardDialog = document.getElementById('card-dialog');
const cardImage = document.getElementById('card-image');
const cardShare = document.getElementById('card-share');
let cardFile = null;
let card = null; // 正在做的圖卡：句子、篇名、直排還是橫排
const cardTurn = document.getElementById('card-turn');
document.getElementById('card-button').addEventListener('click', async () => {
    const quote = picked;
    const item = items.find(other => other.path === currentPath);
    picked = '';
    pressing = false;
    quoteTools.hidden = true;
    if (!quote) return showToast('沒有抓到文字，再選一次看看');
    card = { quote, title: item.title, vertical: isVertical() }; // 先跟著現在的閱讀方向
    if (await drawCard()) {
        getSelection().removeAllRanges();
        cardDialog.showModal();
    }
});
// 「大貞人」證書：畫布直接放進視窗，左右移動（滑鼠或手指）時整張跟著轉、金字的反光跟著跑
const cardTilt = document.getElementById('card-tilt');
const cardName = document.getElementById('card-name');
const cardHint = document.getElementById('card-hint');
let tiltFrame = 0;
function showCertificate(canvas) {
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', '大貞人證書');
    cardTilt.replaceChildren(canvas);
    cardTurn.hidden = cardShell.hidden = cardShare.hidden = true;
    let touched = false;
    const tilt = t => {
        canvas.shine(t);
        canvas.style.transform = `rotateY(${(t * 16).toFixed(1)}deg)`;
    };
    cardTilt.onpointermove = event => {
        touched = true;
        const box = cardTilt.getBoundingClientRect();
        tilt(Math.max(-1, Math.min(1, (event.clientX - box.left) / box.width * 2 - 1)));
    };
    // 沒人動它的時候自己慢慢晃；設了減少動態效果就不晃
    cancelAnimationFrame(tiltFrame);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const sway = time => {
            if (touched || !canvas.isConnected || !cardDialog.open) return;
            tilt(Math.sin(time / 900) * .8);
            tiltFrame = requestAnimationFrame(sway);
        };
        tiltFrame = requestAnimationFrame(() => requestAnimationFrame(sway));
    }
    return true;
}
cardName.value = localStorage.getItem('omenName') || '';
cardName.addEventListener('input', () => {
    localStorage.setItem('omenName', cardName.value);
    if (card?.certificate) drawCard();
});
async function drawCard() {
    try {
        const { makeCard, makeCertificate } = await import('./card.js?v=10'); // 要做圖卡時才載
        const shell = { plate: PLATE, seams: SEAMS };
        cardImage.hidden = Boolean(card.certificate);
        cardTilt.hidden = cardName.parentElement.parentElement.hidden = !card.certificate;
        cardHint.textContent = card.certificate ? '左右移動看看金字。名字只留在你的瀏覽器。' : '手機可以長按圖片存下來。';
        if (card.certificate) return showCertificate(await makeCertificate({ shell, date: chineseDate(new Date().toLocaleDateString('sv')), name: cardName.value }));
        const canvas = await makeCard({ text: card.quote, title: card.title, chineseDate, vertical: card.vertical, shell: card.shell && shell });
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        cardFile = new File([blob], `浮言亂語-${card.title}.png`, { type: 'image/png' });
        URL.revokeObjectURL(cardImage.src);
        cardImage.src = URL.createObjectURL(blob);
        cardImage.alt = quoteText(card.quote, card.title);
        cardTurn.hidden = false;
        // 集到 4 種卜兆的人，圖卡可以換成龜甲底
        cardShell.hidden = Object.keys(collectedOmens()).length < 4;
        cardShell.textContent = card.shell ? '改為梅枝底' : '改為龜甲底';
        cardShare.hidden = !navigator.canShare?.({ files: [cardFile] });
        cardTurn.textContent = card.vertical ? '改為橫排' : '改為直排';
        return true;
    } catch (error) {
        console.error(error);
        showToast('圖卡做不出來，請再試一次');
        return false;
    }
}
const cardShell = document.getElementById('card-shell');
cardShell.addEventListener('click', () => {
    card.shell = !card.shell;
    drawCard();
});
cardTurn.addEventListener('click', () => {
    card.vertical = !card.vertical;
    drawCard();
});
document.getElementById('card-save').addEventListener('click', () => {
    if (card?.certificate) { // 證書存的是畫布現在的樣子
        cardTilt.querySelector('canvas')?.toBlob(blob => {
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = '浮言亂語-大貞人.png';
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 5000);
        }, 'image/png');
        return;
    }
    const link = document.createElement('a');
    link.href = cardImage.src;
    link.download = cardFile.name;
    link.click();
});
cardShare.addEventListener('click', () => navigator.share({ files: [cardFile] }).catch(() => {}));
document.getElementById('card-close').addEventListener('click', () => cardDialog.close());
cardDialog.addEventListener('click', event => { if (event.target === cardDialog) cardDialog.close(); });
quoteButton.addEventListener('click', () => {
    const quote = picked;
    // 馬上收走，連點兩下才不會再抄一次空白
    picked = '';
    pressing = false;
    quoteTools.hidden = true;
    if (!quote) return showToast('沒有抓到文字，再選一次看看');
    copyText(quoteText(quote, items.find(item => item.path === currentPath).title), '抄好了');
    getSelection().removeAllRanges();
});
// 文章和圖不能直接複製，要用筆的按鈕或「複製連結」分享。只是提醒，擋不住會看原始檔的人
const inWork = target => (target.nodeType === Node.TEXT_NODE ? target.parentElement : target)?.closest?.('#content');
function blockCopy(event) {
    if (event.target.closest?.('input, textarea') || !inWork(getSelection().anchorNode || event.target)) return;
    event.preventDefault();
    showToast(content.querySelector('.page') ? '想分享的話，選一句按筆的按鈕，或按「複製連結」' : '這裡不能直接複製');
}
document.addEventListener('copy', blockCopy);
document.addEventListener('cut', blockCopy);
document.addEventListener('contextmenu', event => {
    if (!inWork(event.target)) return;
    // 文字連結的選單照常。手機長按要留給選取文字，複製由上面擋
    if (event.target.closest('img') || event.pointerType !== 'touch' && !event.target.closest('a, button, input')) event.preventDefault();
});
document.addEventListener('dragstart', event => {
    const link = event.target.closest?.('a');
    if (inWork(event.target) && (!link || link.querySelector('img'))) event.preventDefault();
});
document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && content.querySelector('.reader-tools.open')) {
        closeTools();
        return content.querySelector('[data-action="more"]').focus();
    }
    if (event.key === 'Escape' && document.body.classList.contains('menu-open')) return closeMenu();
    if (event.key === 'Escape' && document.documentElement.classList.contains('focus')) actions.focus();
});
// details 的 toggle 事件不會往上傳，要在捕獲階段聽
document.addEventListener('toggle', event => {
    const key = event.target.dataset.section;
    if (!key) return;
    event.target.firstElementChild.title = foldTitle(event.target.open);
    const others = closedSections().filter(other => other !== key);
    localStorage.setItem('closedSections', JSON.stringify(event.target.open ? others : [...others, key]));
    // 同一區可能同時出現在左欄和頁面上
    document.querySelectorAll('details[data-section]').forEach(other => {
        if (other.dataset.section === key && other.open !== event.target.open) other.open = event.target.open;
    });
}, true);
document.getElementById('dice-button').addEventListener('click', rollDice);
// 手機的「選單」是暫時打開；電腦上左欄旁邊的圖示把左欄收起來，並記住
function updateMenuButton() {
    const root = document.documentElement;
    menuButton.setAttribute('aria-expanded', String(sidebar.classList.contains('open')));
    document.getElementById('search-toggle').setAttribute('aria-expanded', String(topbar.classList.contains('searching')));
    document.body.classList.toggle('menu-open', sidebar.classList.contains('open') || topbar.classList.contains('searching'));
    const open = !root.classList.contains('no-sidebar');
    sidebarToggle.setAttribute('aria-expanded', String(open));
    sidebarToggle.title = open ? '收起左欄' : '展開左欄';
    sidebarToggle.setAttribute('aria-label', sidebarToggle.title);
}
document.getElementById('search-toggle').addEventListener('click', () => {
    const open = !topbar.classList.contains('searching');
    closeMenu();
    topbar.classList.toggle('searching', open);
    updateMenuButton();
    if (open) searchInput.focus();
});
// 點其他地方就收起選單和搜尋列
document.addEventListener('pointerdown', event => {
    if (!event.target.closest('.topbar, .sidebar') && (sidebar.classList.contains('open') || topbar.classList.contains('searching'))) closeMenu();
});
menuButton.addEventListener('click', () => {
    topbar.classList.remove('searching');
    sidebar.classList.toggle('open');
    updateMenuButton();
});
sidebarToggle.addEventListener('click', () => {
    const toggle = () => {
        const closed = document.documentElement.classList.toggle('no-sidebar');
        localStorage.setItem('sidebar', closed ? 'closed' : 'open');
        applyReaderSettings();
    };
    if (content.querySelector('.reader')) keepPosition(toggle);
    else toggle();
    updateMenuButton();
});
updateMenuButton();
themeButton.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('theme', next);
    updateThemeButton();
    paintPlum();
});
document.getElementById('search-form').addEventListener('submit', event => {
    event.preventDefault();
    const query = searchInput.value.trim();
    if (query) closeMenu();
    if (query) location.hash = '#/' + encodeURIComponent('搜尋') + '/' + encodeURIComponent(query);
});

localStorage.removeItem('pinnedItems'); // 釘選功能已拿掉，清掉以前存的紀錄
updateThemeButton();
plantGarden();
fitScreen();
addEventListener('resize', fitScreen);
document.fonts.ready.then(fitScreen);
// 字型載入或按鈕換字後寬度會變，再排一次
const topbarParts = [topbar, ...topbar.children, ...topButtons];
const topbarWidths = () => topbarParts.map(element => element.offsetWidth).join();
let fittedWidths = '';
const topbarObserver = new ResizeObserver(() => {
    if (topbarWidths() === fittedWidths) return;
    fitScreen();
    fittedWidths = topbarWidths();
});
topbarParts.forEach(element => topbarObserver.observe(element));
document.fonts.addEventListener('loadingdone', fitScreen);
addEventListener('load', fitScreen);
try {
    // 先用上次存的資料把畫面排出來，同時在背後抓最新的；有變就換上新的，所以作者更新後重新整理一次就看得到
    const saved = savedSiteData();
    const fresh = Promise.all(SITE_FILES.map(async (file, i) => {
        const response = await early(file).catch(() => null);
        if (response?.ok) return response.text();
        if (i === 0 && !saved) throw new Error(`讀不到 ${file}`);
        return saved?.[i] ?? ''; // 清單檔讀不到就當作沒寫
    }));
    // 換頁出錯時不要默默停在舊畫面
    const go = () => route().catch(error => {
        console.error(error);
        setPage('', '<h1>這一頁沒有排出來</h1><p>請重新整理再試一次。</p>');
    });
    // 按瀏覽器的上一頁時，網址變了但瀏覽器不一定會通知「# 後面變了」，所以兩種通知都聽；同一個網址只排一次
    let shownAt = '';
    const arrive = () => {
        if (location.href === shownAt) return;
        go().then(() => { shownAt = location.href; });
    };
    window.addEventListener('hashchange', arrive);
    window.addEventListener('popstate', arrive);
    // 點的連結就是現在的網址時（例如已經在首頁又按站名），網址不會變，自己重排一次並回到最上面
    document.addEventListener('click', event => {
        const link = event.target.closest('a[href^="#/"]');
        if (!link || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || link.target) return;
        if (link.hash !== (location.hash || '#/') && !(link.hash === '#/' && !currentPath)) return;
        if (link.dataset.find || link.dataset.resume) return;
        event.preventDefault();
        if (location.hash !== link.hash) history.pushState(null, '', link.hash);
        go().then(() => { shownAt = location.href; });
    });
    if (saved) {
        useSiteData(saved);
        await route();
        callStickman();
        const texts = await fresh;
        if (texts.some((text, i) => text !== saved[i])) {
            saveSiteData(texts);
            useSiteData(texts);
            // 正在看文章就不打斷，只更新左邊的清單
            if (content.querySelector('.reader')) renderSidebar();
            else await route();
        }
    } else {
        const texts = await fresh;
        saveSiteData(texts);
        useSiteData(texts);
        await route();
        callStickman();
    }
} catch (error) {
    console.error(error);
    setPage('', '<h1>網站資料載入失敗</h1><p>請重新整理再試一次。</p>');
}
