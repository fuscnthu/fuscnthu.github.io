// 摘句圖卡：把選的句子畫成直排的圖，可以存下來分享。顏色跟著網站的深淺色
const WIDTH = 1080;
const HEIGHT = 1350;
const PETAL = 'M0 -5C-9 -8 -17 -17 -16 -28C-15 -39 -7 -44 0 -44C7 -44 15 -39 16 -28C17 -17 9 -8 0 -5Z';
const TURNED = /[「」『』（）《》〈〉【】—…～\-─]/; // 直排時要轉 90 度的符號
const CORNER = /[，。、]/; // 直排時靠右上的標點
const CLOSING = /[，。、；：？！」』）》〉】]/;
const FONT = '"Noto Serif TC", "Source Han Serif TC", "Songti TC", "PMingLiU", serif';

function blossom(ctx, x, y, size, turn, colors) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    ctx.scale(size / 100, size / 100);
    const petal = new Path2D(PETAL);
    for (let i = 0; i < 5; i++) {
        ctx.fillStyle = colors.petalLight;
        ctx.strokeStyle = colors.petal;
        ctx.lineWidth = 2;
        ctx.fill(petal);
        ctx.stroke(petal);
        ctx.rotate(Math.PI * 2 / 5);
    }
    ctx.fillStyle = colors.heart;
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 9; i++) {
        ctx.beginPath();
        ctx.arc(15 * Math.sin(i * Math.PI * 2 / 9), -15 * Math.cos(i * Math.PI * 2 / 9), 2, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
}

// 左下角伸出來的一枝梅
function branch(ctx, colors) {
    ctx.save();
    ctx.strokeStyle = colors.bark;
    ctx.lineCap = 'round';
    const twig = (width, path) => { ctx.lineWidth = width; ctx.stroke(new Path2D(path)); };
    twig(16, 'M-20 1290C120 1230 200 1130 250 1010');
    twig(10, 'M250 1010C275 940 330 900 400 880');
    twig(7, 'M190 1150C260 1130 320 1150 380 1120');
    twig(6, 'M250 1010C230 950 180 910 150 850');
    twig(4, 'M400 880C440 868 470 840 490 810');
    [[250, 1004, 92, .3], [398, 878, 78, 1.1], [150, 852, 70, 2], [382, 1118, 84, .7], [300, 938, 56, 2.6], [492, 806, 46, .2], [205, 1146, 50, 1.6], [96, 1232, 64, 2.2]]
        .forEach(([x, y, size, turn]) => blossom(ctx, x, y, size, turn, colors));
    ctx.fillStyle = colors.petalLight;
    [[560, 1040, .5], [640, 1190, 2.1], [470, 1250, 1.2], [760, 1110, 2.8]].forEach(([x, y, turn]) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(turn);
        ctx.globalAlpha = .8;
        ctx.beginPath();
        ctx.ellipse(0, 0, 15, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    });
    ctx.restore();
}

// 直排的一個字：括號、破折號轉 90 度，逗號句號靠右上，英數字側躺
function drawChar(ctx, char, x, y, size) {
    ctx.save();
    ctx.translate(x, y);
    if (TURNED.test(char) || /[\w&@#%]/.test(char)) ctx.rotate(Math.PI / 2);
    else if (CORNER.test(char)) ctx.translate(size * .56, -size * .56);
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

export async function makeCard({ text, title, collection }) {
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
    branch(ctx, colors);

    // 字的大小看句子長短：短句大字，長句小字，放得下為止
    const top = 150;
    const right = WIDTH - 150;
    let size = 84;
    let columns;
    for (; size >= 34; size -= 2) {
        const room = bottom => Math.floor((bottom - top) / (size * 1.12));
        columns = columnsOf(text, i => right - (i + 1) * size * 1.75 < 540 ? room(770) : room(HEIGHT - 150));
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
    void collection;
    return canvas;
}
