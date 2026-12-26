const fs = require('fs');
const path = require('path'); // Node.js 內建的 path 模組
const { execFileSync } = require('child_process');
const { readNovel, readText, readCollections, readGroup } = require('./novel_meta');
const { writeSharePages, hideNumbers, SHARE_DIR } = require('./share_pages');

const IGNORE_DIRS = ['.git', 'node_modules', '.github', 'scripts', '.claude', 'Obsidian工具', 'textures', SHARE_DIR];
const IGNORE_FILES = ['.DS_Store', '.nojekyll', 'metadata.json', 'README.md', '自我介紹.md', '故事集簡介.md', '節日.md', '吟詩.md', '隱藏咚咚.txt', '精選推薦.md', 'LICENSE', 'index.html', 'style.css', 'script.js', 'icon.png', 'site.webmanifest', 'package.json', 'package-lock.json'];
// 網站/頁面自己的資源檔（樣式、程式、資料），不列入檔案瀏覽清單
const IGNORE_EXTS = ['.js', '.css', '.json', '.cmd', '.ps1'];

const OUTPUT_FILE = 'metadata.json'; // 輸出檔案名稱
const SEARCH_FILE = 'search.json'; // 全文搜尋的內文，搜尋時才下載
const TARGET_DIR = '.'; // 要掃描的目標目錄 (這裡表示儲存庫根目錄)

let existingMetadata = {}; // 用於儲存現有的 metadata，方便查詢

// 嘗試讀取現有的 metadata.json
try {
    if (fs.existsSync(OUTPUT_FILE)) {
        const rawData = fs.readFileSync(OUTPUT_FILE);
        const parsedData = JSON.parse(rawData);
        // 將現有 metadata 轉換成以 path 為鍵的物件，方便快速查詢
        parsedData.forEach(item => {
            existingMetadata[item.path] = item;
        });
        console.log(`Loaded ${Object.keys(existingMetadata).length} existing entries from ${OUTPUT_FILE}`);
    }
} catch (error) {
    console.error(`Error loading existing metadata.json: ${error.message}`);
    existingMetadata = {}; // 如果讀取失敗，則清空，避免影響後續操作
}


const metadata = [];

// 小說都放在這個資料夾；底下的子資料夾就是分類
const NOVEL_DIR = '小說/';
// 設定/世界觀名稱/ 與 圖庫/故事集名稱/ 底下的檔案，沒另外填就以資料夾名稱為故事集
const COLLECTION_DIRS = ['設定', '圖庫'];

// git 忽略的檔案代表不公開，網站也不列出
function getIgnoredFiles() {
    try {
        const out = execFileSync('git', ['ls-files', '--others', '--ignored', '--exclude-standard', '-z', '--', NOVEL_DIR], { encoding: 'utf8' });
        return new Set(out.split('\0').filter(Boolean));
    } catch (error) {
        console.error(`Cannot list git-ignored files: ${error.message}`);
        process.exit(1); // 寧可停下來，也不要把不公開的檔案列出去
    }
}
const ignoredFiles = getIgnoredFiles();

// 「第三回」這類章回名換成數字再排序，否則會排成一、三、二
const CHINESE_DIGITS = '〇一二三四五六七八九';
function sortKey(relativePath) {
    return relativePath.replace(/第([一二三四五六七八九十]+)(?=[回章話])/g, (all, number) => {
        const [tens, ones] = number.includes('十') ? number.split('十') : ['〇', number];
        const value = (tens ? CHINESE_DIGITS.indexOf(tens) : 1) * 10 + (ones ? CHINESE_DIGITS.indexOf(ones) : 0);
        return '第' + String(value).padStart(3, '0');
    });
}

// 檔案第一次加入儲存庫的日期；還沒提交過的檔案回傳空字串
function getAddedDate(relativePath) {
    try {
        const out = execFileSync('git', ['log', '--follow', '--diff-filter=A', '--format=%as', '--', relativePath], { encoding: 'utf8' });
        return out.trim().split('\n').pop();
    } catch (error) {
        return '';
    }
}

// 遞迴函數：掃描目錄並收集檔案資訊
function collectFiles(currentPath) {
    const files = fs.readdirSync(currentPath);

    for (const file of files) {
        const fullPath = path.join(currentPath, file);
        const stats = fs.statSync(fullPath);

        if (stats.isDirectory()) {
            const dirName = path.basename(fullPath);
            if (!IGNORE_DIRS.includes(dirName)) {
                collectFiles(fullPath); // 遞迴進入子資料夾
            }
        } else if (stats.isFile()) {
            const fileName = path.basename(fullPath);
            const fileExt = path.extname(fileName).toLowerCase();
            if (!IGNORE_FILES.includes(fileName) && !IGNORE_EXTS.includes(fileExt)) {
                const relativePath = path.relative(TARGET_DIR, fullPath).replace(/\\/g, '/'); // 確保路徑是 / 分隔

                if (ignoredFiles.has(relativePath)) continue;

                let type = 'document'; // 預設為 document
                const ext = fileExt;
                if (['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.svg'].includes(ext)) {
                    type = 'image';
                } else if (['.html', '.htm'].includes(ext)) {
                    type = 'webpage'; // 可以直接在檢視器裡互動的網頁
                }

                // --- Start: 自動生成標籤邏輯 ---
                let generatedTags = []; // 儲存腳本自動生成的標籤
                const pathParts = relativePath.split('/');
                if (pathParts.length > 1) {
                    const folderTag = pathParts[pathParts.length - 2];
                    // 圖片不從資料夾名稱猜標籤（委託的圖不要被自動標人物）
                    if (type !== 'image' && folderTag && !['assets', 'docs', 'images', 'test-folder'].includes(folderTag.toLowerCase())) {
                        generatedTags.push(folderTag);
                    }
                }
                if (fileName.toLowerCase().includes('report')) generatedTags.push('報告');
                if (fileName.toLowerCase().includes('plan')) generatedTags.push('規劃');
                if (fileName.toLowerCase().includes('design')) generatedTags.push('設計');
                if (fileName.toLowerCase().includes('overview') || fileName.toLowerCase().includes('summary')) generatedTags.push('概述');
                if (fileName.toLowerCase().includes('image') || type === 'image') generatedTags.push('圖片');
                if (fileName.toLowerCase().includes('document') || type === 'document') generatedTags.push('文件');
                if (type === 'webpage') generatedTags.push('互動', '小遊戲');
                if (fileName.toLowerCase().endsWith('.docx')) generatedTags.push('Word');

                // 去重
                generatedTags = [...new Set(generatedTags)];
                // --- End: 自動生成標籤邏輯 ---


                // 檢查是否已存在於現有 metadata 中，並保留描述和標籤
                let description = type === 'image' ? '' : `關於 ${fileName} 的簡要說明。`; // 預設描述；圖片的描述留給作者自己寫
                let finalTags = generatedTags; // 預設使用自動生成的標籤

                if (existingMetadata[relativePath]) {
                    // 如果存在，且描述不為空，且不是預設的簡要說明，則保留現有描述
                    if (existingMetadata[relativePath].description &&
                        existingMetadata[relativePath].description !== `關於 ${fileName} 的簡要說明。`) {
                        description = existingMetadata[relativePath].description;
                    }

                    // 如果現有 metadata 有 tags 且不為空，則保留現有的 tags
                    // 這就是新增的邏輯，用於防止覆寫
                    if (existingMetadata[relativePath].tags && existingMetadata[relativePath].tags.length > 0) {
                        finalTags = existingMetadata[relativePath].tags;
                    }
                }

                const entry = {
                    path: relativePath,
                    type: type,
                    tags: finalTags, // 使用最終決定的標籤 (可能是現有的，也可能是自動生成的)
                    description: description,
                    date: getAddedDate(relativePath)
                };
                // 圖片的繪師是作者用「加圖到圖庫」填的，照樣留著
                if (existingMetadata[relativePath]?.artist) entry.artist = existingMetadata[relativePath].artist;
                if (existingMetadata[relativePath]?.people?.length) entry.people = existingMetadata[relativePath].people;

                // 小說以 md 檔開頭的設定為準，不沿用 metadata.json 裡的舊值
                if (relativePath.startsWith(NOVEL_DIR) && ext === '.md' && !fileName.endsWith('設定.md')) {
                    Object.assign(entry, { type: 'novel' }, readNovel(fullPath));
                }

                if (entry.type === 'document' && ext === '.md') entry.group = readGroup(fullPath);

                // 故事集：md 開頭有填就用它，否則保留 metadata.json 裡手動填的
                const collections = ext === '.md' ? readCollections(fullPath) : [];
                const folderCollection = COLLECTION_DIRS.includes(pathParts[0]) && pathParts.length > 2 ? [pathParts[1]] : [];
                entry.collections = [collections, folderCollection, existingMetadata[relativePath]?.collections || []].find(list => list.length) || [];

                metadata.push(entry);
            }
        }
    }
}

// 執行掃描
collectFiles(TARGET_DIR);

metadata.sort((a, b) => {
    const [x, y] = [sortKey(a.path), sortKey(b.path)];
    return x < y ? -1 : x > y ? 1 : 0;
});

// 有好幾回的作品：同一個資料夾裡，檔名以「序」「第三回」「2 」或純數字開頭的檔案依序相連
function isChapter(entry) {
    const name = path.posix.basename(entry.path, '.md');
    return entry.type === 'novel' && /^(序|第[一二三四五六七八九十]+[回章話]|\d+)(\s|$)/.test(name);
}

function chineseNumber(n) {
    const ones = CHINESE_DIGITS[n % 10];
    if (n < 10) return ones;
    if (n > 99) return String(n);
    return (n < 20 ? '' : CHINESE_DIGITS[Math.floor(n / 10)]) + '十' + (n % 10 ? ones : '');
}

function markSeries() {
    const byFolder = new Map();
    const order = entry => {
        const name = path.posix.basename(sortKey(entry.path), '.md');
        return name.startsWith('序') ? -1 : Number(name.match(/\d+/)[0]);
    };
    metadata.filter(isChapter).forEach(entry => {
        const folder = path.posix.dirname(entry.path);
        byFolder.set(folder, [...(byFolder.get(folder) || []), entry]);
    });
    // 序放在外層、各回放在子資料夾時，接成同一部
    for (const [folder, list] of byFolder) {
        const inner = [...byFolder.keys()].filter(other => other.startsWith(folder + '/'));
        if (list.length === 1 && order(list[0]) === -1 && inner.length === 1) {
            byFolder.set(inner[0], [...list, ...byFolder.get(inner[0])]);
            byFolder.delete(folder);
        }
    }
    for (const [folder, list] of byFolder) {
        if (list.length < 2) continue;
        list.sort((a, b) => order(a) - order(b));
        // 檔名用數字編的，篇名顯示成「第幾回」，0 是序；已經另外有一篇序時，0 改當第一回，後面依序加一
        const startsAtZero = list.some(entry => /^0+(\s|$)/.test(path.posix.basename(entry.path, '.md')));
        const shift = startsAtZero && order(list[0]) === -1 ? 1 : 0;
        list.forEach((entry, i) => {
            entry.title = entry.title.replace(/^\d+(?=\s|$)/, number => {
                const count = Number(number) + shift;
                return count ? `第${chineseNumber(count)}回` : '序';
            });
            entry.series = folder;
            entry.chapter = i + 1;
        });
    }
}
markSeries();

// 有正劇的故事集裡，其他資料夾各是一本小書，書名就是資料夾名稱；沒有正劇的故事集一律列單篇。例外：
// 「番外」開頭的是番外；「正式」「正文」「正劇」是正劇
function markBooks() {
    const stories = new Map();
    metadata.filter(entry => entry.type === 'novel').forEach(entry => {
        const [, story, folder] = path.posix.dirname(entry.path).split('/');
        if (!story) return;
        if (!stories.has(story)) stories.set(story, { root: [], folders: new Map() });
        const { root, folders } = stories.get(story);
        if (!folder) root.push(entry);
        else if (!folder.startsWith('番外')) folders.set(folder, [...(folders.get(folder) || []), entry]);
    });
    for (const [story, { root, folders }] of stories) {
        const isNamedMain = folder => /^正[式文劇]/.test(folder);
        const ownMain = root.some(entry => entry.series === `小說/${story}`) || [...folders.keys()].some(isNamedMain);
        if (!ownMain) continue;
        for (const [folder, entries] of folders) {
            if (!isNamedMain(folder)) entries.forEach(entry => { entry.book = folder; });
        }
    }
}
markBooks();

// 搬過家的文章記著舊網址（scripts/moved.json：舊 → 新），舊連結才打得開。舊位置又有新文章時，以新文章為準
const MOVED_FILE = path.join(__dirname, 'moved.json');
const moved = fs.existsSync(MOVED_FILE) ? Object.entries(JSON.parse(fs.readFileSync(MOVED_FILE, 'utf8'))) : [];
const routes = new Set(metadata.map(entry => hideNumbers(entry.path)));
metadata.forEach(entry => {
    const aliases = moved.filter(([old, now]) => now === hideNumbers(entry.path) && !routes.has(old)).map(([old]) => old);
    if (aliases.length) entry.aliases = aliases;
});

writeSharePages(metadata);

// 只收列在網站上的 md，被 git 忽略的不會進來
const texts = metadata.filter(entry => entry.path.endsWith('.md')).map(entry => [entry.path, readText(entry.path)]);
fs.writeFileSync(SEARCH_FILE, JSON.stringify(Object.fromEntries(texts)));

// 寫入 metadata.json
fs.writeFileSync(OUTPUT_FILE, JSON.stringify(metadata, null, 4));

console.log(`Successfully generated ${metadata.length} entries into ${OUTPUT_FILE}`);