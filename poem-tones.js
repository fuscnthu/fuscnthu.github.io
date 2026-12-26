// 逐字對照：讀出檔案裡的平仄譜，標在詞的每個字旁邊
const HAN = /[\p{Script=Han}⊙○◎●□■◇◆]/gu;
const PATTERN = /^[平仄中上去入⊙○◎●□■◇◆疊、，。；？『』〖〗（）韻\s]+$/;
const countChars = text => (text.replace(/\[\d+\]/g, '').match(HAN) || []).length;
const patternLength = rows => rows.reduce((sum, row) => sum + countChars(row.text.replace(/[疊韻]/g, '')), 0);
const hasPause = text => /[，。、！？]/.test(text);
// 解說會用引號引述詞句，字數碰巧湊滿也不是詞
const isRemark = text => /[「」]/.test(text);

// 曲的襯字寫在（）裡，不佔格律的字數
const countSung = text => countChars(text.replace(/（[^）]*）/g, ''));

// 襯字在頁面上沒有括號，數字數時補回來才分得出來
const readLine = node => node.nodeType !== Node.ELEMENT_NODE ? node.textContent
    : node.matches('.extra') ? `（${node.textContent}）` : [...node.childNodes].map(readLine).join('');

// 把段落依換行拆成一行一行；其他元素（清單、標題）自成一項
function readRows(element) {
    const paragraphs = element.matches('blockquote') ? [...element.children] : [element];
    if (!paragraphs.every(p => p.matches('p'))) return [{ element, text: '', isLine: false }];
    return paragraphs.flatMap(paragraph => {
        const lines = [[]];
        for (const node of paragraph.childNodes) {
            if (node.nodeName === 'BR') lines.push([]);
            else lines.at(-1).push(node);
        }
        return lines.map(nodes => {
            const text = nodes.map(readLine).join('').trim();
            return { element, nodes, text, isLine: true, isPattern: PATTERN.test(text) };
        }).filter(row => row.text);
    });
}

// 從第 start 行起，連續幾行剛好湊滿某個字數就是一首
function poemAt(rows, start, lengths) {
    const usable = row => row?.isLine && !row.isPattern && hasPause(row.text) && !isRemark(row.text);
    for (let i = start, sum = 0; usable(rows[i]) && sum < Math.max(...lengths); i++) {
        sum += countSung(rows[i].text);
        if (lengths.includes(sum)) return { length: sum, end: i };
    }
    const four = rows.slice(start, start + 4).map(row => usable(row) ? countSung(row.text) : 0);
    if (four.length === 4 && [5, 7].includes(four[0]) && four.every(n => n === four[0])) return { length: four[0] * 4, end: start + 3 };
    return null;
}

// 每一句幾個字，例如搗練子是 3,3,7,7,7
const shapeOf = (rows, count) => rows.flatMap(row => row.text.split(/[，。、；：？！,.;:?!]/)).map(count).filter(Boolean).join();
const countGlyphs = text => text.match(/[平仄中上去入⊙○◎●□■◇◆]/g)?.length || 0;

function findPoems(rows, sheets) {
    const lengths = sheets.map(sheet => sheet.length);
    const shapes = new Set(sheets.map(sheet => shapeOf(sheet.lines, countGlyphs)));
    const fits = (start, poem) => shapes.has(shapeOf(rows.slice(start, poem.end + 1), countSung));
    const poems = [];
    for (let i = 0; i < rows.length; i++) {
        let poem = poemAt(rows, i, lengths);
        if (!poem) continue;
        // 詞前面的小序可能湊巧也湊滿字數；後面幾行有句子長短完全相同的，就從那裡算起
        if (!fits(i, poem)) {
            for (let j = i + 1; j <= poem.end; j++) {
                const later = poemAt(rows, j, lengths);
                if (later && fits(j, later)) { poem = later; i = j; break; }
            }
        }
        poems.push({ rows: rows.slice(i, poem.end + 1), length: poem.length });
        i = poem.end;
    }
    return poems;
}

function putLines(parent, rows) {
    rows.forEach((row, i) => {
        if (i) parent.append(document.createElement('br'));
        parent.append(...row.nodes);
    });
}

// 欽定詞譜的符號，顯示時換成平仄；檔案裡的寫法不動
const SYMBOLS = { '○': '平', '●': '仄', '◎': '中', '⊙': '中', '□': '平', '■': '仄', '◇': '平', '◆': '仄' };
const HINTS = { '◎': '本仄可平', '⊙': '本平可仄', '◇': '協平韻', '◆': '協仄韻' };
function circle(char) {
    const span = document.createElement('span');
    span.className = /[平□◇]/.test(char) ? 'rhyme level' : 'rhyme oblique';
    if (/[◇◆]/.test(char)) span.classList.add('shared');
    span.textContent = SYMBOLS[char] || char;
    if (HINTS[char]) span.title = HINTS[char];
    return span;
}
function readSymbol(char) {
    if (/[□■◇◆]/.test(char)) return circle(char);
    if (!HINTS[char]) return SYMBOLS[char] || char;
    const span = document.createElement('span');
    span.textContent = SYMBOLS[char];
    span.title = HINTS[char];
    return span;
}
// 整行都是格律、而且同一段裡平仄兩種符號都有才算；內文拿 ○○ 當空格或遮字的不動
const isSymbolLine = node => PATTERN.test(node.data) && /[○●◎⊙□■◇◆]/.test(node.data);
function isSymbols(node, nodes) {
    const block = node.parentElement?.closest('p, li, blockquote');
    const text = nodes.filter(other => isSymbolLine(other) && other.parentElement?.closest('p, li, blockquote') === block).map(other => other.data).join('');
    return isSymbolLine(node) && /[○⊙□◇]/.test(text) && /[●◎■◆]/.test(text);
}
// 韻腳圈起來：平韻藍、仄韻紅。韻腳是作者標了底色或字色的平仄字、譜號 □■，或後面寫著「韻」的平仄字
// 底線標的是領格字，不是韻腳，保持原樣
export function markRhymes(fragment) {
    fragment.querySelectorAll('font[color], mark, span[style*="background"]').forEach(mark => {
        const char = mark.textContent.trim();
        if (/^[平仄上去入□■◇◆]$/.test(char)) mark.replaceWith(circle(char));
    });
    const walker = document.createTreeWalker(fragment, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    const symbols = new Set(nodes.filter(node => isSymbols(node, nodes)));
    for (const node of nodes) {
        if (symbols.has(node)) {
            const line = document.createElement('span');
            line.className = 'symbols';
            line.append(...[...node.data].map(readSymbol));
            node.replaceWith(line);
            continue;
        }
        const rhyme = /^[平仄中句讀韻疊（）\s]+$/.test(node.data) ? /([平仄](?=（?韻))/ : null;
        if (!rhyme?.test(node.data)) continue;
        node.replaceWith(...node.data.split(rhyme).map((part, i) => i % 2 ? circle(part) : part));
    }
}

// 曲的襯字（寫在（）裡）改用小字，不顯示括號；格律和解說裡的括號不動
export function shrinkExtras(fragment) {
    const walker = document.createTreeWalker(fragment, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
        if (!/（[^（）]+）/.test(node.data) || PATTERN.test(node.data) || !hasPause(node.data) || isRemark(node.data)) continue;
        node.replaceWith(...node.data.split(/（([^（）]+)）/).map((part, i) => {
            if (i % 2 === 0) return part;
            const span = document.createElement('span');
            span.className = 'extra';
            span.textContent = part;
            return span;
        }));
    }
}

// 詩詞的句子不縮首行、不把字距撐開；一行放不下時在標點後面換行，太長的句子才從中間斷
const CLAUSE_END = /[，。、；：？！…]/;
export function layOutPoems(fragment) {
    fragment.querySelectorAll('p').forEach(p => {
        const text = readLine(p).replace(/（[^）]*）/g, '');
        const clauses = text.split(/[，。、；：？！\s]/).map(countChars);
        if (p.matches('.tone-remark') || !hasPause(text) || Math.max(...clauses) > 14) return; // 小序、解說照一般段落排
        p.classList.add('poem');
        p.querySelectorAll('.tune-form').forEach(note => p.append(note));
        const parents = [p, ...p.querySelectorAll('span:not([class])')].filter(parent => [...parent.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.data.trim()) || parent.querySelector(':scope > .toned'));
        parents.filter(parent => !parent.closest('.tone, .tune-form, .clause') && !parents.some(other => other !== parent && other.contains(parent))).forEach(splitClauses);
    });
}
function splitClauses(parent) {
    const nodes = [...parent.childNodes].flatMap(node => {
        if (node.nodeType !== Node.TEXT_NODE) return [node];
        return node.data.split(/(?<=[，。、；：？！…][」』）]*)(?![」』），。、；：？！…])/).map(part => document.createTextNode(part));
    });
    parent.replaceChildren();
    let clause = null;
    for (const node of nodes) {
        if (node.nodeName === 'BR' || node.nodeType === Node.ELEMENT_NODE && node.matches('.tune-form, img, .note-ref') && !clause) {
            clause = null;
            parent.append(node);
            continue;
        }
        // 標點後面的引號跟著前一句
        if (clause && CLAUSE_END.test(clause.textContent.at(-1)) && !/^[」』），。、；：？！…]/.test(node.textContent) && !node.matches?.('.note-ref')) clause = null;
        if (!clause) {
            clause = document.createElement('span');
            clause.className = 'clause';
            parent.append(clause);
        }
        clause.append(node);
    }
}

// 標上平仄，並把格律從正文拿掉；格律和詞的字數對不上時，格律留在原位。回傳有沒有標到
export function applyTones(fragment, forms = []) {
    const sections = [[]];
    const rules = [];
    for (const element of fragment.children) {
        if (element.matches('hr')) { sections.push([]); rules.push(element); }
        else sections.at(-1).push(...readRows(element));
    }

    const sheets = [];
    const taken = new Set();
    let firstLength = 0;
    for (const rows of sections) {
        const before = sheets.length;
        for (let i = 0; i < rows.length; i++) {
            if (!rows[i].isPattern) continue;
            let end = i;
            while (rows[end + 1]?.isPattern) end++;
            const lines = rows.slice(i, end + 1);
            lines.forEach(row => taken.add(row));
            const length = patternLength(lines);
            firstLength ||= length;
            // 逐句夾在詞裡的格律和整段的重複，拿掉就好
            if (length >= firstLength / 2) {
                let first = i;
                while (rows[first - 1]?.isLine && !taken.has(rows[first - 1]) && (!hasPause(rows[first - 1].text) || /：$/.test(rows[first - 1].text))) first--;
                const label = rows.slice(first, i);
                label.forEach(row => taken.add(row));
                sheets.push({ label, lines, length, notes: [] });
            }
            i = end;
        }
        // 這一段只有格律沒有詞，剩下的就是格律的說明，標平仄時才顯示
        const rest = rows.filter(row => !taken.has(row));
        const hasPoem = findPoems(rest, sheets).length > 0;
        if (sheets.length > before && !hasPoem && rows !== sections.at(-1)) {
            sheets.at(-1).notes = rest;
            rest.forEach(row => taken.add(row));
        }
    }
    const left = sections.map(rows => rows.filter(row => !taken.has(row)));
    if (!sheets.length || !left.some(rows => rows.some(row => row.isLine))) return false;

    const poems = left.flatMap(rows => findPoems(rows, sheets));
    const sheetFor = poem => sheets.find(sheet => sheet.length === poem.length);
    const matched = poems.filter(sheetFor);
    matched.forEach(poem => {
        addTones(sheetFor(poem), poem);
        addFormName(sheetFor(poem), poem, forms);
    });
    if (!sheets.every(sheet => matched.some(poem => poem.length === sheet.length))) return matched.length > 0;

    // 格律的說明移到文末（格名已經標在詞的下方），標平仄時才顯示
    const remarks = sheets.flatMap(sheet => [...sheet.label.filter(row => forms.length ? !readFormName(row) : !isHeading(row)), ...sheet.notes]).filter(row => row.isLine);
    // 有拿掉東西的段落重新排一次，拿光的就移除
    const touched = new Set([...taken].map(row => row.element));
    for (const element of touched) {
        const kept = left.flat().filter(row => row.element === element);
        if (!kept.length) { element.remove(); continue; }
        const target = element.matches('blockquote') ? element.firstElementChild : element;
        target.replaceChildren();
        putLines(target, kept);
        element.classList.toggle('verse', kept.length > 1);
    }
    rules.forEach((rule, i) => { if (!left[i].length) rule.remove(); });
    if (remarks.length) {
        const box = document.createElement('p');
        box.className = 'tone-remark verse';
        putLines(box, remarks);
        fragment.append(box);
    }
    return true;
}

// 把格律拆成一個一個平仄字，保留韻腳的圈與作者標的底線
function readGlyphs(sheet) {
    const glyphs = [];
    const read = (node, wrap) => {
        if (node.nodeType === Node.TEXT_NODE) {
            for (const char of node.data) if (/[平仄中上去入⊙○◎●□■◇◆]/.test(char)) glyphs.push(wrap(document.createTextNode(char)));
            return;
        }
        const outer = inner => { const copy = node.cloneNode(false); copy.append(inner); return wrap(copy); };
        node.childNodes.forEach(child => read(child, outer));
    };
    sheet.lines.forEach(row => row.nodes.forEach(node => read(node, inner => inner)));
    return glyphs;
}

// 格律前面那行如果是格名就回傳整理過的寫法
function readFormName(row) {
    const text = row.text.replace(/[【】〖〗\s]|[：:]$/g, '').replace(/^龍定$/, '龍譜定格')
        .replace(/^欽譜?[．.・•]?(?=[^譜])/, '欽譜・').replace(/^欽$/, '欽譜');
    return /^(.{0,6}格[一二三四五六七八九十]?(（.+）)?|慢曲|[欽龍]譜)$/.test(text) && text;
}

// 這首詞用的是哪一格，寫在詞的下方，一直看得到。名稱以作者寫在格律前面的為準
function addFormName(sheet, poem, forms) {
    const nodes = sheet.lines.flatMap(row => row.nodes).filter(node => node.nodeType === Node.ELEMENT_NODE);
    const has = selector => nodes.some(node => node.matches(selector) || node.querySelector(selector));
    let name = sheet.label.map(readFormName).find(Boolean);
    const form = forms.find(form => form.length === sheet.length);
    if (!form) return addVerseName(sheet, poem);
    // 用符號寫的是欽定詞譜，作者另外寫了龍譜就照作者的
    if (has('.symbols') && !/^[欽龍]/.test(name)) name = ['欽譜', name].filter(Boolean).join('・');
    // 欽定詞譜的格不在目錄裡，韻只照格律上標的說，除非開頭填了 韻:
    const ends = (has('.level') ? '平' : '') + (has('.oblique') ? '仄' : '');
    const marked = ends && ends + '韻格';
    const rhyme = /^欽/.test(name) && !form.given ? marked : form.rhyme || marked;
    const note = document.createElement('span');
    note.className = 'tune-form';
    note.textContent = [name || form.only && '定格', rhyme, `${sheet.length} 字`].filter(Boolean).join('・');
    poem.rows.at(-1).nodes.at(-1).append(note);
}

// 詩不在詞譜裡，照作者寫在格律前的標題（以冒號結尾）標，例如「七言絕句・仄起式・正格」；標題裡的連結留著
const isHeading = row => /[：:]$/.test(row.text);
function addVerseName(sheet, poem) {
    const heading = sheet.label.find(isHeading);
    if (!heading) return;
    const note = document.createElement('span');
    note.className = 'tune-form';
    note.append(...heading.nodes.map(node => node.cloneNode(true)));
    const walker = document.createTreeWalker(note, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) walker.currentNode.data = walker.currentNode.data.replace(/[，、]/g, '・').replace(/[：:]\s*$/, '');
    poem.rows.at(-1).nodes.at(-1).append(note);
}

// 把平仄用小字標在詞的每個字旁邊，要不要顯示由 CSS 決定
function addTones(sheet, poem) {
    const glyphs = readGlyphs(sheet);
    let isExtra = false; // 在襯字的括號裡
    const label = node => {
        if (node.nodeType === Node.ELEMENT_NODE && node.matches('.extra')) return;
        if (node.nodeType !== Node.TEXT_NODE) return [...node.childNodes].forEach(label);
        node.replaceWith(...[...node.data].map(char => {
            if (/[（）]/.test(char)) isExtra = char === '（';
            if (isExtra || !/\p{Script=Han}/u.test(char) || !glyphs.length) return char;
            const word = document.createElement('span');
            word.className = 'toned';
            const tone = document.createElement('span');
            tone.className = 'tone';
            tone.setAttribute('aria-hidden', 'true');
            tone.append(glyphs.shift());
            word.append(char, tone);
            return word;
        }));
    };
    // 文字節點會被換掉，包一層再標，row.nodes 才還找得到
    poem.rows.forEach(row => {
        const holder = document.createElement('span');
        row.nodes[0].before(holder);
        holder.append(...row.nodes);
        label(holder);
        row.nodes = [holder];
    });
}
