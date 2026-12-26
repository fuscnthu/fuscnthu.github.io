const fs = require('fs');
const path = require('path');
const { createHash } = require('crypto');

// LINE、Discord 讀不到「#」後面的網址，所以每篇咚咚和每張圖另外產生一個小頁面，放篇名、摘句和圖，打開就轉到文章
const SHARE_DIR = 's';
const SITE = 'https://fuscnthu.github.io/';
const IMAGE = `${SHARE_DIR}/plum.jpg`;

const escapeHtml = text => String(text).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
// 網址不含資料夾編號，和 script.js 的 hideNumbers 相同，改編號不會讓舊連結失效
const hideNumbers = file => file.replace(/(^|\/)\d+-(?=[^/]*\/)/g, '$1');

const shareFile = route => `${SHARE_DIR}/${createHash('sha1').update(route).digest('hex').slice(0, 8)}.html`;

// 只有網站會列出的咚咚和圖才有分享頁；設定、遊戲和不公開的檔案沒有
function writeSharePages(metadata) {
    fs.mkdirSync(SHARE_DIR, { recursive: true });
    fs.readdirSync(SHARE_DIR).filter(name => name.endsWith('.html')).forEach(name => fs.unlinkSync(path.join(SHARE_DIR, name)));
    metadata.filter(entry => entry.type === 'novel' || entry.type === 'image' && !entry.path.startsWith('互動遊戲/')).forEach(entry => {
        const route = hideNumbers(entry.path);
        entry.share = shareFile(route);
        if (entry.aliases) entry.oldShares = entry.aliases.map(shareFile);
        const target = '../#/' + route.split('/').map(encodeURIComponent).join('/');
        const isImage = entry.type === 'image';
        const isPlaceholder = /^關於 .+ 的簡要說明。$/.test(entry.description);
        // 圖不顯示檔名：有描述用描述的第一行，沒有就叫「圖片」
        const name = isImage ? (!isPlaceholder && entry.description.split('\n')[0]) || '圖片' : entry.title;
        const title = escapeHtml(name);
        const summary = escapeHtml(isImage ? (isPlaceholder ? entry.collections.join('、') : entry.description) : entry.description || entry.quotes[0] || entry.excerpt || '');
        const image = SITE + (isImage ? entry.path.split('/').map(encodeURIComponent).join('/') : IMAGE);
        const page = `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title}｜浮言亂語</title>
<meta name="description" content="${summary}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="浮言亂語">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${summary}">
<meta property="og:url" content="${SITE}${entry.share}">
<meta property="og:image" content="${image}">
${isImage ? '' : `<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
`}<meta name="twitter:card" content="summary_large_image">
<script>location.replace(${JSON.stringify(target).replace(/</g, '\\u003c')});</script>
</head>
<body><p><a href="${escapeHtml(target)}">打開${isImage ? '圖片' : `《${title}》`}</a></p></body>
</html>
`;
        fs.writeFileSync(entry.share, page);
        // 搬過家的文章，舊的分享頁也留著，轉到新位置
        (entry.aliases || []).forEach(old => fs.writeFileSync(shareFile(old), page));
    });
}

module.exports = { writeSharePages, hideNumbers, SHARE_DIR };
