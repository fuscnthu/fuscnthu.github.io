// 摘句圖卡：把選的句子畫成直排的圖，可以存下來分享。顏色跟著網站的深淺色
import { paintBranch } from './plum.js?v=3';

const WIDTH = 1080;
const HEIGHT = 1350;
const TURNED = /[「」『』（）《》〈〉【】—…～\-─]/; // 直排時要轉 90 度的符號
const CORNER = /[，。、]/; // 直排時靠右上的標點
const CLOSING = /[，。、；：？！」』）》〉】]/;
const FONT = '"Noto Serif TC", "Source Han Serif TC", "Songti TC", "PMingLiU", serif';

// 左下角伸出來的一枝水墨梅，和首頁那棵同一種畫法。[x, y, 粗細]，最後一條是主幹
const LIMBS = [
    [[105, 400, 13], [170, 385, 9], [215, 400, 6.5], [265, 370, 4], [300, 375, 1.5]],
    [[70, 490, 12], [30, 430, 8], [45, 380, 5], [20, 335, 2]],
    [[120, 330, 9], [185, 300, 6], [205, 260, 4], [250, 240, 1.5]],
    [[-12, 566, 27], [60, 500, 22], [110, 430, 18], [100, 360, 14], [150, 300, 10], [140, 240, 6], [175, 190, 2.5]]
];
const BRANCH_SCALE = 1.75;
function branch(ctx) {
    ctx.save();
    ctx.translate(0, HEIGHT - 560 * BRANCH_SCALE);
    const palette = paintBranch(ctx, LIMBS, { x: 520, y: 40 }, BRANCH_SCALE);
    ctx.restore();
    // 幾片落花
    [[590, 1090, .5, 2], [668, 1216, 2.1, 1], [452, 1262, 1.2, 2], [770, 1130, 2.8, 3], [540, 1196, 1.9, 1]].forEach(([x, y, turn, shade]) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(turn);
        ctx.fillStyle = `rgb(${palette.petals[shade].join()})`;
        ctx.globalAlpha = .85;
        ctx.beginPath();
        ctx.ellipse(0, 0, 13, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    });
}

// 直排的一個字：括號、破折號轉 90 度，逗號句號靠右上，英數字側躺
function drawChar(ctx, char, x, y, size) {
    ctx.save();
    ctx.translate(x, y);
    if (TURNED.test(char) || /[\w&@#%]/.test(char)) ctx.rotate(Math.PI / 2);
    else if (CORNER.test(char)) ctx.translate(size * .36, -size * .36);
    ctx.fillText(char, 0, 0);
    ctx.restore();
}

// 把句子排成一欄一欄；收尾的標點不放在欄首，掛在前一欄的最後
// roomAt(第幾欄) 是那一欄放得下幾個字：左邊幾欄下面有梅枝，比較短
function columnsOf(text, roomAt) {
    const columns = [];
    for (const line of text.split('\n').map(line => line.replace(/\s/g, '')).filter(Boolean)) {
        let column = [];
        for (const char of line) {
            if (column.length >= roomAt(columns.length) && !CLOSING.test(char)) {
                columns.push(column);
                column = [];
            }
            column.push(char);
        }
        columns.push(column);
    }
    return columns;
}

// vertical：字直排（預設）或橫排。兩種的梅枝一樣，字和落款的位置不同
// 龜的腹甲（卜兆圖鑑的獎勵）：shell 是 { plate, seams } 兩條路徑，原本畫在 200×280 的框裡
function plastron(ctx, shell, x, y, scale, alpha = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.globalAlpha = alpha;
    const plate = new Path2D(shell.plate);
    ctx.fillStyle = '#dcbb8a';
    ctx.fill(plate);
    // 骨頭的質感：色塊、細紋、斑點、邊緣內側一圈亮，和「貞」動畫裡那塊一樣的做法
    ctx.save();
    ctx.clip(plate);
    let seed = 97;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const [sx, sy, rx, ry, turn, a] of [[60, 72, 38, 24, 20, .16], [142, 118, 30, 44, -15, .13], [82, 198, 44, 26, 10, .15], [130, 236, 26, 18, -25, .1], [112, 40, 40, 16, 5, .1], [44, 140, 22, 36, 12, .09], [156, 186, 20, 30, 30, .1], [100, 120, 50, 30, -8, .06]]) {
        const stain = ctx.createRadialGradient(0, 0, 0, 0, 0, 1); // 邊緣暈開的斑
        stain.addColorStop(0, `rgba(120,78,34,${a})`);
        stain.addColorStop(.5, `rgba(120,78,34,${a / 2})`);
        stain.addColorStop(1, 'rgba(120,78,34,0)');
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(turn * Math.PI / 180);
        ctx.scale(rx, ry);
        ctx.fillStyle = stain;
        ctx.fillRect(-1, -1, 2, 2);
        ctx.restore();
    }
    const glow = ctx.createRadialGradient(76, 84, 0, 76, 84, 220);
    glow.addColorStop(0, 'rgba(255,246,220,.34)');
    glow.addColorStop(.55, 'rgba(255,246,220,0)');
    glow.addColorStop(1, 'rgba(74,44,16,.3)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 200, 280);
    ctx.lineCap = 'round';
    for (let i = 0; i < 64; i++) {
        const gx = 26 + random() * 148, gy = 14 + random() * 240, length = 8 + random() * 22, lean = (random() - .5) * 5;
        ctx.strokeStyle = i % 3 ? 'rgba(110,72,34,.2)' : 'rgba(255,246,222,.34)';
        ctx.lineWidth = i % 3 ? .7 : .9;
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.quadraticCurveTo(gx + lean, gy + length / 2, gx + lean * .4, gy + length);
        ctx.stroke();
    }
    ctx.fillStyle = 'rgba(104,66,30,.16)';
    for (let i = 0; i < 14; i++) {
        ctx.beginPath();
        ctx.arc(24 + random() * 152, 14 + random() * 244, .5 + random() * .9, 0, 6.3);
        ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,244,214,.42)';
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.stroke(plate);
    ctx.restore();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#6f5a3a';
    ctx.lineWidth = 2.2;
    ctx.stroke(new Path2D(shell.plate));
    ctx.strokeStyle = '#8b7650';
    ctx.lineWidth = 1.1;
    ctx.stroke(new Path2D(shell.seams));
    ctx.restore();
}

// 集滿十六種卜兆的「大貞人」證書。「大貞人」是燙金的：回傳的畫布有 shine(t)，t 從 -1 到 1，反光跟著移動
const CERT_WORDS = '一直卜卦算命一直爽，是時候唱點卜算子了（ㄟ？';
export async function makeCertificate({ shell, date, name = '' }) {
    const style = getComputedStyle(document.documentElement);
    const color = name => style.getPropertyValue(name).trim();
    await Promise.all([`900 60px ${FONT}`, `700 60px ${FONT}`, `400 60px ${FONT}`].map(font => document.fonts.load(font, '大貞人集滿十六種卜兆浮言亂語' + CERT_WORDS + date + name)).concat(document.fonts.ready)).catch(() => {});
    const base = document.createElement('canvas');
    base.width = WIDTH;
    base.height = HEIGHT;
    const ctx = base.getContext('2d');
    ctx.fillStyle = color('--paper');
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.strokeStyle = color('--line');
    ctx.lineWidth = 2;
    ctx.strokeRect(36, 36, WIDTH - 72, HEIGHT - 72);
    ctx.strokeRect(46, 46, WIDTH - 92, HEIGHT - 92);
    plastron(ctx, shell, 190, 400, 2.5);
    // 甲上一道卜兆
    ctx.strokeStyle = '#2b1a10';
    ctx.lineCap = 'round';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(360, 690); ctx.lineTo(367, 750); ctx.lineTo(357, 800); ctx.lineTo(364, 860);
    ctx.moveTo(362, 768); ctx.lineTo(402, 760); ctx.lineTo(440, 738);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const column = (pen, words, x, y, size, weight, fill) => {
        pen.font = `${weight} ${size}px ${FONT}`;
        pen.fillStyle = fill;
        [...words].forEach((char, j) => drawChar(pen, char, x, y + size / 2 + j * size * 1.14, size));
    };
    column(ctx, '集滿十六種卜兆', WIDTH - 330, 200, 46, 400, color('--muted'));
    column(ctx, date, WIDTH - 330, 640, 30, 400, color('--muted'));
    column(ctx, CERT_WORDS, 124, 140, 34, 400, color('--muted'));
    // 獲獎人的名字，在「大貞人」下面；長的名字字縮小
    const shown = [...name.trim()].slice(0, 12).join('');
    if (shown) {
        const size = Math.min(60, Math.floor(320 / ([...shown].length * 1.14)));
        column(ctx, shown, WIDTH - 190, 800, size, 700, color('--text'));
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `700 40px ${FONT}`;
    ctx.fillStyle = color('--text');
    ctx.fillText('浮言亂語', WIDTH - 80, HEIGHT - 126);
    ctx.font = `400 26px ${FONT}`;
    ctx.fillStyle = color('--muted');
    ctx.fillText('fuscnthu.github.io', WIDTH - 80, HEIGHT - 76);

    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const pen = canvas.getContext('2d');
    canvas.shine = (t = 0) => {
        pen.drawImage(base, 0, 0);
        pen.textAlign = 'center';
        pen.textBaseline = 'middle';
        // 金箔：斜斜的一道亮帶，位置跟著 t 移動
        const at = Math.min(.92, Math.max(.08, .5 + t * .42));
        const foil = pen.createLinearGradient(WIDTH - 300, 150, WIDTH - 80, 800);
        foil.addColorStop(0, '#a87420');
        foil.addColorStop(Math.max(0, at - .25), '#d4a236');
        foil.addColorStop(Math.max(.01, at - .06), '#f0cf6e');
        foil.addColorStop(at, '#fffbe0');
        foil.addColorStop(Math.min(.99, at + .06), '#f0cf6e');
        foil.addColorStop(Math.min(1, at + .25), '#d4a236');
        foil.addColorStop(1, '#a87420');
        const each = draw => [...'大貞人'].forEach((char, j) => draw(char, WIDTH - 190, 190 + 85 + j * 170 * 1.14));
        pen.font = `900 170px ${FONT}`;
        pen.lineJoin = 'round';
        // 先畫外緣的陰影和一圈亮邊，再用實心的金字蓋上去：字型的筆畫輪廓互相重疊，描邊畫在上面會露出裡面的線
        pen.save();
        pen.shadowColor = 'rgba(60,36,4,.45)'; // 壓下去的陰影
        pen.shadowOffsetX = 2 - t * 3;
        pen.shadowOffsetY = 3;
        pen.shadowBlur = 4;
        pen.strokeStyle = 'rgba(255,246,200,.75)';
        pen.lineWidth = 3;
        each((char, x, y) => pen.strokeText(char, x, y));
        pen.restore();
        pen.fillStyle = foil; // 不能用 column：它會移動座標，漸層就跟著跑掉
        each((char, x, y) => pen.fillText(char, x, y));
    };
    canvas.shine(0);
    return canvas;
}

export async function makeCard({ text: quote, title, chineseDate, vertical = true, shell = null }) {
    // 句子裡的日期直排時改成國字
    const text = !vertical ? quote : quote.replace(/(\d{4})\s*[·．.\/-]\s*(\d{1,2})\s*[·．.\/-]\s*(\d{1,2})/g, (all, ...parts) => chineseDate(parts.slice(0, 3).join('-')));
    const style = getComputedStyle(document.documentElement);
    const color = name => style.getPropertyValue(name).trim();
    const colors = { paper: color('--paper'), text: color('--text'), muted: color('--muted'), line: color('--line'), petal: color('--petal'), petalLight: color('--petal-light'), heart: color('--heart'), bark: color('--bark') };
    const credit = `《${title}》`;
    // 網路字型是分塊下載的，先把會用到的字載進來
    await Promise.all([`700 60px ${FONT}`, `400 60px ${FONT}`].map(font => document.fonts.load(font, text + credit + '浮言亂語')).concat(document.fonts.ready)).catch(() => {});

    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = colors.paper;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.strokeStyle = colors.line;
    ctx.lineWidth = 2;
    ctx.strokeRect(36, 36, WIDTH - 72, HEIGHT - 72);
    ctx.strokeRect(46, 46, WIDTH - 92, HEIGHT - 92);
    if (shell) plastron(ctx, shell, -60, HEIGHT - 820, 2.6, .5);
    else branch(ctx);

    if (!vertical) {
        // 橫排：字在上半、靠左對齊，落款在右下角
        const left = 130;
        const top = 150;
        let size = 84;
        let rows;
        for (; size >= 30; size -= 2) {
            rows = columnsOf(text, () => Math.floor((WIDTH - left * 2) / (size * 1.06)));
            if (rows.length * size * 1.7 <= 430) break;
        }
        ctx.fillStyle = colors.text;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = `700 ${size}px ${FONT}`;
        ctx.letterSpacing = `${size * .06}px`;
        rows.forEach((row, i) => ctx.fillText(row.join(''), left, top + size / 2 + i * size * 1.7));
        ctx.letterSpacing = '0px';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'alphabetic';
        const shown = [...credit].length > 14 ? [...credit].slice(0, 13).join('') + '…》' : credit;
        ctx.font = `400 34px ${FONT}`;
        ctx.fillStyle = colors.muted;
        ctx.fillText(shown, WIDTH - 80, HEIGHT - 190);
        ctx.font = `700 34px ${FONT}`;
        ctx.fillStyle = colors.text;
        ctx.fillText('浮言亂語', WIDTH - 80, HEIGHT - 136);
        ctx.font = `400 26px ${FONT}`;
        ctx.fillStyle = colors.muted;
        ctx.fillText('fuscnthu.github.io', WIDTH - 80, HEIGHT - 76);
        return canvas;
    }

    // 字的大小看句子長短：短句大字，長句小字，放得下為止
    const top = 150;
    const right = WIDTH - 150;
    let size = 84;
    let columns;
    for (; size >= 34; size -= 2) {
        const room = bottom => Math.floor((bottom - top) / (size * 1.12));
        columns = columnsOf(text, i => right - (i + 1) * size * 1.75 < 600 ? room(640) : room(HEIGHT - 150));
        if (columns.length * size * 1.75 <= WIDTH - 420) break;
    }
    ctx.fillStyle = colors.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${size}px ${FONT}`;
    columns.forEach((column, i) => column.forEach((char, j) => drawChar(ctx, char, right - size / 2 - i * size * 1.75, top + size / 2 + j * size * 1.12, size)));

    // 左邊：篇名和站名，直排落款
    const sign = (words, x, y, signSize, weight, fill) => {
        ctx.font = `${weight} ${signSize}px ${FONT}`;
        ctx.fillStyle = fill;
        [...words].forEach((char, j) => drawChar(ctx, char, x, y + signSize / 2 + j * signSize * 1.1, signSize));
        return y + [...words].length * signSize * 1.1;
    };
    const shown = [...credit].length > 16 ? [...credit].slice(0, 15).join('') + '…》' : credit;
    const end = sign(shown, 130, 130, 34, 400, colors.muted);
    sign('浮言亂語', 130, end + 30, 34, 700, colors.text);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `400 26px ${FONT}`;
    ctx.fillStyle = colors.muted;
    ctx.fillText('fuscnthu.github.io', WIDTH - 80, HEIGHT - 76);
    return canvas;
}
