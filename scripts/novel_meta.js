// 讀取小說 md 檔的資訊，供 generate_metadata.js 使用
const fs = require('fs');
const path = require('path');
// tunes：龍榆生《唐宋詞格律》字數目錄的順序、字數、分類與韻，同一詞牌的不同格體各佔一列
// more：目錄沒收、《欽定詞譜》有的詞牌
const CIPAI = require('./cipai.json');

// 讀取 md 開頭 --- 之間的設定（只支援「鍵: 值」、[a, b] 與「- 項目」三種寫法）
function parseFrontmatter(source) {
    const text = source.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
    const match = text.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
    if (!match) return { data: {}, body: text };

    const clean = value => value.trim().replace(/^(["'])(.*)\1$/, '$2');
    const data = {};
    let listKey = null;
    for (const line of match[1].split('\n')) {
        const listItem = line.match(/^\s*-\s+(.+)$/);
        if (listItem && listKey) {
            if (!Array.isArray(data[listKey])) data[listKey] = [];
            data[listKey].push(clean(listItem[1]));
            continue;
        }
        const pair = line.match(/^([^\s:][^:]*):\s*(.*)$/);
        if (!pair) continue;
        listKey = pair[1].trim();
        const value = pair[2].trim();
        data[listKey] = /^\[.*\]$/.test(value)
            ? value.slice(1, -1).split(/[,，]/).map(clean).filter(Boolean)
            : clean(value);
    }
    return { data, body: text.slice(match[0].length) };
}

function toList(value) {
    if (Array.isArray(value)) return value;
    return value ? value.split(/[,，]/).map(v => v.trim()).filter(Boolean) : [];
}

// 去掉 HTML 標籤與 md 符號，留下純文字
function toPlainText(md) {
    return md
        // 註解不算正文：[^1]: 內容、[^1]、^[行內註解]
        .replace(/^\[\^[^\]]+\]:.*(?:\n(?: {2,}|\t)\S.*)*$/gm, '')
        .replace(/\[\^[^\]]+\]|\^\[(?:[^[\]]|\[[^\]]*\])+\]/g, '')
        .replace(/<[^>]+>/g, '')
        .replace(/^\s*(?:-{3,}|\*{3,})\s*$/gm, '')
        .replace(/^#+\s*/gm, '')
        .replace(/[*_`]/g, '');
}

// 故事集名稱本身可能有逗號（例如 地獄Co.,Ltd），所以單一值不拆開
// 舊欄名「世界觀」也讀得到
function getCollections(data) {
    const value = data['故事集'] || data['世界觀'];
    return Array.isArray(value) ? value : (value ? [value] : []);
}

// 只有這個故事集會依詞牌、曲牌排序，免得同名的小說被當成詞
const POEMS = '一二三詩詞曲';

// 沒有手寫 quotes 時，從正文自動挑句子。規則固定，內文沒改結果就不會變
const QUOTE_COUNT = 6;
function pickQuotes(paragraphs) {
    const candidates = [];
    paragraphs.forEach((paragraph, index) => {
        // 跳過詩詞、對白與引文，只挑敘述句，單獨拿出來才看得懂
        if (/[\n「」『』]/.test(paragraph)) return;
        const sentences = paragraph.match(/[^。！？]+[。！？]+/g) || [];
        sentences.forEach((raw, i) => {
            const text = raw.trim();
            if (text.length < 10 || text.length > 36) return;
            let score = 0;
            if (i === sentences.length - 1) score += 2;             // 段落收尾常是重點
            if (sentences.length === 1) score += 1;                 // 獨立成段
            if (/？$/.test(text)) score += 2;                       // 反問
            if (/夢|魂|春|花|月|血|淚|命|死|生|情|愛|影|光/.test(text)) score += 2;
            if (/卻|只是|終|從未|早已|不過|仍|偏/.test(text)) score += 1; // 轉折
            if (/^(這時|接著|同時|之後|而後|於是|然後|所以|因為)/.test(text)) score -= 2; // 離開上下文會很突兀
            candidates.push({ text, index, score });
        });
    });
    // 每段最多一句，再依原文順序排好
    const best = new Map();
    for (const c of candidates) {
        if (!best.has(c.index) || c.score > best.get(c.index).score) best.set(c.index, c);
    }
    return [...best.values()]
        .sort((a, b) => b.score - a.score || a.index - b.index)
        .slice(0, QUOTE_COUNT)
        .sort((a, b) => a.index - b.index)
        .map(c => c.text);
}

const countChars = text => (text.match(/[\p{Script=Han}⊙○◎●□■◇◆]/gu) || []).length;
const isPattern = line => /^[平仄中上去入⊙○◎●□■◇◆疊、，。；？『』〖〗\s]+$/.test(line);
const hasPause = line => /[，。、！？]/.test(line);
const textLines = plain => plain.replace(/!\[.*?\]\]|!\[.*?\]\(.*?\)|\[\d+\]/g, '').split('\n').map(line => line.trim()).filter(Boolean);

// 檔案裡每段格律的字數。逐句夾在詞裡的格律只是片段，不算
function patternLengths(lines) {
    const runs = [];
    lines.forEach((line, i) => {
        if (!isPattern(line)) return;
        if (!i || !isPattern(lines[i - 1])) runs.push(0);
        runs[runs.length - 1] += countChars(line.replace(/疊/g, ''));
    });
    return runs.filter(length => length >= runs[0] / 2);
}

// 數檔案裡有幾首：連續幾行剛好湊滿一體的字數算一首；絕句看連續四行五言或七言
function countPoems(plain, tune) {
    const lines = textLines(plain);
    const patterns = patternLengths(lines);
    const targets = patterns.length || !tune ? patterns : [tune.length];
    // 題目與註記沒有標點，不當成詞句；絕句則不一定有標點
    const counts = lines.filter(line => !isPattern(line)).map(line => !tune || hasPause(line) && !/[「」]/.test(line) ? countChars(line) : 0); // 有引號的是解說
    let poems = 0;
    for (let i = 0; i < counts.length; i++) {
        if (!counts[i]) continue;
        let end = -1;
        if (!tune) {
            const four = counts.slice(i, i + 4);
            if (four.length === 4 && [5, 7].includes(four[0]) && four.every(n => n === four[0])) end = i + 3;
        } else {
            for (let j = i, sum = 0; j < counts.length && counts[j] && end < 0 && sum < Math.max(...targets); j++) {
                sum += counts[j];
                if (targets.includes(sum)) end = j;
            }
        }
        if (end >= 0) { poems++; i = end; }
    }
    return poems;
}

// 看格律判斷押平聲韻還是仄聲韻：有標韻腳符號就看符號，否則看每句句末
function patternRhyme(lines) {
    const pattern = lines.filter(isPattern).join('');
    const ends = pattern.match(/[□■◇◆]/g) || pattern.match(/[平仄](?=。)/g) || [];
    const flat = ends.some(end => '□◇平'.includes(end));
    const oblique = ends.some(end => '■◆仄'.includes(end));
    return flat && oblique ? '平仄' : flat ? '平韻' : oblique ? '仄韻' : '';
}

// 《唐宋詞格律》沒收的詞牌用《欽定詞譜》的字數與韻，依字數插進同類裡
const RHYMES = { P: '平韻格', Z: '仄韻格', X: '平仄韻通叶格', H: '平仄換韻' };
const groupOf = length => length <= 58 ? '小令' : length <= 90 ? '中調' : '長調';
function placeByLength(length, rhyme) {
    const group = groupOf(length);
    let order = -1;
    CIPAI.tunes.forEach(([, count, other], i) => { if (other === group && count <= length) order = i; });
    // 比同類都短時排在該類最前面
    if (order < 0) order = CIPAI.tunes.findIndex(([, , other]) => other === group) - 1;
    return { length, group, order: order + 0.5, rhyme };
}
function findForms(name) {
    const plainName = text => text.replace(/臺/g, '台');
    const lookUp = table => table[Object.keys(table).find(key => plainName(key) === plainName(name))];
    const tune = plainName(lookUp(CIPAI.aliases) || name);
    const forms = CIPAI.tunes.map(([title, length, group, rhyme], order) => ({ title, length, group, order, rhyme }))
        .filter(form => plainName(form.title) === tune);
    if (forms.length) return forms;
    return (lookUp(CIPAI.more) || '').split(' ').filter(Boolean)
        .map(form => placeByLength(parseInt(form, 10), RHYMES[form.slice(-1)]));
}

// 曲：篇名或 曲牌: 以宮調開頭，例如「南呂四塊玉」「仙呂宮•賺煞尾」。宮調照《中原音韻》的順序排
const MODES = ['黃鐘宮', '正宮', '大石調', '小石調', '仙呂宮', '中呂宮', '南呂宮', '雙調', '越調', '商調', '商角調', '般涉調'];
const withoutExtra = text => text.replace(/（[^）]*）/g, ''); // 襯字寫在（）裡，不算字數
const modeIndex = (data, title) => {
    const name = data['曲牌'] || title;
    return MODES.findIndex(mode => name.startsWith(mode) || mode.length === 3 && name.startsWith(mode.slice(0, 2)));
};
// 網頁上襯字不顯示括號（poem-tones.js 的 shrinkExtras），節錄和搜尋也一樣
const openExtra = text => text.split('\n')
    .map(line => isPattern(line) || !hasPause(line) || /[「」]/.test(line) ? line : line.replace(/（([^（）]+)）/g, '$1')).join('\n');
const titleOf = (data, filePath) => data.title || path.basename(filePath, path.extname(filePath));
function readSong(data, title, plain) {
    const index = modeIndex(data, title);
    if (index < 0) return undefined;
    const lines = textLines(withoutExtra(plain));
    const length = parseInt(data['字數'], 10) || patternLengths(lines)[0] || countChars(lines.filter(hasPause).join(''));
    return { group: '曲', order: 1000 + index, length, mode: MODES[index] };
}

// 開頭填了詞牌就用填的，否則看篇名是不是詞牌；字數與韻也可以自己填
// 同一詞牌有好幾體時，選字數最接近的，字數一樣再看格律押什麼韻
function readTune(data, title, plain) {
    const lines = textLines(plain);
    let forms = findForms(data['詞牌'] || title);
    const sheets = readSheets(lines, forms, data['韻']);
    let length = parseInt(data['字數'], 10) || patternLengths(lines)[0];
    if (!length) {
        // 沒有格律就數詞句；放了好幾首同一體時，總字數會是那一體的倍數
        length = countChars(lines.filter(hasPause).join(''));
        const repeated = forms.find(form => length > form.length && length % form.length === 0);
        if (repeated && !forms.some(form => form.length === length)) length = repeated.length;
    }
    if (!forms.length) {
        if (!data['詞牌']) return undefined;
        forms = [placeByLength(length, '')];
    }
    const nearest = Math.min(...forms.map(form => Math.abs(form.length - length)));
    forms = forms.filter(form => Math.abs(form.length - length) === nearest);
    const rhyme = patternRhyme(lines);
    const matching = forms.filter(form => rhyme && form.rhyme.startsWith(rhyme));
    if (matching.length) forms = matching;
    const rhymes = [...new Set(forms.map(form => form.rhyme.replace(/格$/, '')))].filter(Boolean);
    return { group: forms[0].group, order: forms[0].order, length: length || forms[0].length, rhyme: data['韻'] || rhymes.join('或') || undefined, sheets };
}
// 檔案裡每段格律對到目錄的哪一格，網頁標在每首詞下方。only 表示目錄裡這個詞牌只有一格
// 字數和目錄不同時，只有各格的韻都一樣才寫得出韻
function readSheets(lines, forms, given) {
    return [...new Set(patternLengths(lines))].map(length => {
        if (given) return { length, rhyme: given.replace(/格?$/, '格'), given: true };
        const same = forms.filter(form => form.length === length);
        const rhymes = [...new Set((same.length ? same : forms).map(form => form.rhyme))];
        return { length, rhyme: rhymes.length === 1 && rhymes[0] || undefined, only: forms.length === 1 || undefined };
    });
}

// 寫作日期：開頭的 date，2024/3/5 這類寫法統一成 2024-03-05；沒填就沒有
function readWritten(data) {
    const [, year, month, day] = String(data.date || data['寫作日期'] || '').match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/) || [];
    return year && `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

// 全文搜尋用的內文，一行一句或一段；圖片、連結網址與平仄譜不算
function readText(filePath) {
    const { data, body } = parseFrontmatter(fs.readFileSync(filePath, 'utf8'));
    const isSong = getCollections(data).includes(POEMS) && modeIndex(data, titleOf(data, filePath)) >= 0;
    // Obsidian 的分欄設定與空白公式網站不顯示，也不收
    const shown = body
        .replace(/^```start-multi-column\n[\s\S]*?^```[ \t]*$/gm, '')
        .replace(/^(?:---|===) *(?:start-multi-column.*|column-break|end-column|end-multi-column)(?: *(?:---|===))? *$/gm, '')
        .replace(/^\$\$[\s\S]*?\$\$[ \t]*$/gm, '')
        .replace(/~~|\[\d+\]/g, '');
    return toPlainText(shown)
        .replace(/!\[\[[^\]]*\]\]|!\[[^\]]*\]\([^)]*\)/g, '')
        .replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g, '$1')
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/&nbsp;/g, ' ')
        .split('\n')
        .map(line => line.replace(/^\s*(?:>\s*)*(?:[-+]\s+|\d+\.\s+)?/, '').trim())
        .filter(line => line && !isPattern(line))
        .map(line => isSong ? openExtra(line) : line)
        .join('\n');
}

// 作者說詞裡的楊花、飄絮、英仔基本上都是楊廣，推薦閱讀時和楊廣的故事配在一起。春天太常見，不自動判斷
function readNovel(filePath) {
    const { data, body } = parseFrontmatter(fs.readFileSync(filePath, 'utf8'));
    const plain = toPlainText(body);
    const paragraphs = plain.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
    // 節錄取第一段像樣的正文，跳過開場詩詞（段內有換行）與過短的句子
    // 詞牌格律（平平仄仄）與貼圖不算正文
    let readable = paragraphs.filter(p => !/[平仄中⊙○◎●]{3}|!\[/.test(p) && !/^[【〖]?(龍譜?)?定格|^別名|^- |^又名|領格字|前後片|平聲韻|可押|^格[一二三四五](（.+）)?$|^[欽龍]譜$|^欽譜?[．.・•].{1,5}格$|宮•/.test(p));
    const isPoem = getCollections(data).includes(POEMS);
    const title = titleOf(data, filePath);
    const song = isPoem ? readSong(data, title, plain) : undefined;
    if (song) readable = readable.map(openExtra);
    const opening = readable.find(p => p.length >= 30 && !p.includes('\n')) || readable.find(p => p.length >= 10) || readable[0] || '';
    const tune = song || (isPoem ? readTune(data, title, plain) : undefined);
    return {
        title,
        tags: [...new Set([...toList(data.tags), ...(isPoem && /楊花|飄絮|英仔/.test(plain) ? ['楊廣'] : [])])],
        description: data.summary || '',
        written: readWritten(data),
        excerpt: opening.length > 110 ? opening.slice(0, 110) + '……' : opening,
        // 手寫的優先；寫成 quotes: [] 代表這篇不要摘句
        quotes: data.quotes ? toList(data.quotes) : pickQuotes(readable),
        words: plain.replace(/\s/g, '').length,
        // 沒標記就不寫進 metadata.json
        tune,
        poems: isPoem ? countPoems(song ? withoutExtra(plain) : plain, tune) : undefined,
        finished: data['狀態'] === '完結' || undefined
    };
}

// 小說與設定類 md 都在開頭填故事集
function readCollections(filePath) {
    return getCollections(parseFrontmatter(fs.readFileSync(filePath, 'utf8')).data);
}

// 設定的子類（人物、組織……）；沒寫就直接放在世界觀底下
function readGroup(filePath) {
    return parseFrontmatter(fs.readFileSync(filePath, 'utf8')).data['類別'];
}

module.exports = { readNovel, readText, readCollections, readGroup };
