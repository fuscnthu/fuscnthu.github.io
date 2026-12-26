// 卜兆圖鑑的獎勵外觀「舞桑林」：首頁主視覺換一張畫。深色是月下的洛陽城門，淺色是雨裡熄了火的祭台和銅鼎
// 畫布座標和梅樹一樣是 760 x 320，兩倍解析度。整個檔案拿掉，網站就只剩原本的梅樹

const WIDTH = 760;
const HEIGHT = 320;
const rgba = (color, alpha = 1) => `rgba(${color[0]},${color[1]},${color[2]},${alpha})`;
function seededRandom(seed) {
    return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

// 左邊是歡迎的字，畫往左淡掉
function fadeLeft(pen, from, to) {
    const fade = pen.createLinearGradient(from, 0, to, 0);
    fade.addColorStop(0, 'rgba(0,0,0,1)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    pen.save();
    pen.globalCompositeOperation = 'destination-out';
    pen.fillStyle = fade;
    pen.fillRect(0, 0, to, HEIGHT);
    pen.restore();
}

// 一片霧
function mist(pen, x, y, w, h, color, alpha) {
    const haze = pen.createRadialGradient(x, y, 0, x, y, w);
    haze.addColorStop(0, rgba(color, alpha));
    haze.addColorStop(1, rgba(color, 0));
    pen.save();
    pen.translate(0, y);
    pen.scale(1, h / w);
    pen.translate(0, -y);
    pen.fillStyle = haze;
    pen.fillRect(x - w, y - w, w * 2, w * 2);
    pen.restore();
}

// ---------- 深色：洛陽城 ----------

const CITY = {
    roof: [16, 24, 26], roofEdge: [150, 172, 164], wood: [112, 44, 38], woodDark: [58, 22, 22],
    stone: [108, 122, 116], stoneDark: [56, 70, 66], stoneLight: [164, 180, 170], lamp: [246, 196, 92], gold: [226, 178, 82]
};

// 一層屋頂：簷角往上翹。x1~x2 是簷口，ridge 是屋脊兩端往內縮多少
function roof(pen, x1, x2, eave, top, inset) {
    const lift = 4;
    pen.beginPath();
    pen.moveTo(x1 - 3, eave - lift);
    pen.quadraticCurveTo(x1 + inset * .35, eave - 1, x1 + inset, top);
    pen.lineTo(x2 - inset, top);
    pen.quadraticCurveTo(x2 - inset * .35, eave - 1, x2 + 3, eave - lift);
    pen.quadraticCurveTo((x1 + x2) / 2, eave + 3.5, x1 - 3, eave - lift);
    pen.closePath();
    const shade = pen.createLinearGradient(0, top, 0, eave);
    shade.addColorStop(0, rgba([40, 54, 56]));
    shade.addColorStop(1, rgba(CITY.roof));
    pen.fillStyle = shade;
    pen.fill();
    // 月光照到的屋脊和簷口
    pen.strokeStyle = rgba(CITY.roofEdge, .55);
    pen.lineWidth = .9;
    pen.beginPath();
    pen.moveTo(x1 + inset, top);
    pen.lineTo(x2 - inset, top);
    pen.stroke();
    pen.strokeStyle = rgba(CITY.gold, .5);
    pen.lineWidth = .7;
    pen.beginPath();
    pen.moveTo(x1 - 3, eave - lift);
    pen.quadraticCurveTo((x1 + x2) / 2, eave + 3.5, x2 + 3, eave - lift);
    pen.stroke();
    // 瓦壟
    pen.strokeStyle = rgba(CITY.roofEdge, .12);
    pen.lineWidth = .5;
    for (let x = x1 + inset; x <= x2 - inset; x += 5) {
        const spread = (x - (x1 + x2) / 2) / ((x2 - x1) / 2 - inset || 1);
        pen.beginPath();
        pen.moveTo(x, top);
        pen.lineTo(x + spread * inset * .8, eave - 1);
        pen.stroke();
    }
}

// 一層木構：紅柱、亮著燈的窗
function storey(pen, x1, x2, y1, y2, bays) {
    pen.fillStyle = rgba(CITY.woodDark);
    pen.fillRect(x1, y1, x2 - x1, y2 - y1);
    const bay = (x2 - x1) / bays;
    for (let i = 0; i < bays; i++) {
        const glow = pen.createLinearGradient(0, y1, 0, y2);
        glow.addColorStop(0, rgba(CITY.lamp, .2));
        glow.addColorStop(1, rgba(CITY.lamp, .75));
        pen.fillStyle = glow;
        pen.fillRect(x1 + i * bay + bay * .22, y1 + 2, bay * .56, y2 - y1 - 4);
    }
    pen.fillStyle = rgba(CITY.wood);
    for (let i = 0; i <= bays; i++) pen.fillRect(x1 + i * bay - 1, y1, 2, y2 - y1);
    pen.fillRect(x1, y2 - 2, x2 - x1, 2); // 欄杆
}

// 斜收的城台
function platform(pen, x1, x2, top, bottom, batter) {
    pen.beginPath();
    pen.moveTo(x1 - batter, bottom);
    pen.lineTo(x1, top);
    pen.lineTo(x2, top);
    pen.lineTo(x2 + batter, bottom);
    pen.closePath();
    const shade = pen.createLinearGradient(0, top, 0, bottom);
    shade.addColorStop(0, rgba(CITY.stone));
    shade.addColorStop(1, rgba(CITY.stoneDark));
    pen.fillStyle = shade;
    pen.fill();
    pen.strokeStyle = rgba(CITY.stoneLight, .5);
    pen.lineWidth = .8;
    pen.beginPath();
    pen.moveTo(x1, top);
    pen.lineTo(x2, top);
    pen.stroke();
    // 屋簷和欄杆在牆頂落下的一條影子
    const under = pen.createLinearGradient(0, top, 0, top + 9);
    under.addColorStop(0, 'rgba(4,10,10,.2)');
    under.addColorStop(1, 'rgba(4,10,10,0)');
    pen.fillStyle = under;
    pen.fillRect(x1, top + .5, x2 - x1, 9);
    // 磚縫
    pen.strokeStyle = rgba(CITY.roof, .16);
    pen.lineWidth = .5;
    for (let y = top + 6; y < bottom; y += 6) {
        const t = (y - top) / (bottom - top);
        pen.beginPath();
        pen.moveTo(x1 - batter * t, y);
        pen.lineTo(x2 + batter * t, y);
        pen.stroke();
    }
}

function gate(pen, x, bottom, w, h) {
    pen.fillStyle = rgba([10, 14, 14]);
    pen.beginPath();
    pen.moveTo(x - w / 2, bottom);
    pen.lineTo(x - w / 2, bottom - h + w / 2);
    pen.quadraticCurveTo(x, bottom - h - w * .25, x + w / 2, bottom - h + w / 2);
    pen.lineTo(x + w / 2, bottom);
    pen.fill();
    const glow = pen.createLinearGradient(0, bottom - h, 0, bottom);
    glow.addColorStop(0, rgba(CITY.lamp, 0));
    glow.addColorStop(1, rgba(CITY.lamp, .55));
    pen.fillStyle = glow;
    pen.fillRect(x - w / 2 + 1.5, bottom - h * .6, w - 3, h * .6);
}

// 闕樓：城台上兩重簷的小樓，side 是 -1（左）或 1（右）
function tower(pen, x, base, size) {
    storey(pen, x - 22 * size, x + 22 * size, base - 13 * size, base, 4);
    roof(pen, x - 31 * size, x + 31 * size, base - 12 * size, base - 21 * size, 9 * size);
    storey(pen, x - 15 * size, x + 15 * size, base - 31 * size, base - 21 * size, 3);
    roof(pen, x - 25 * size, x + 25 * size, base - 30 * size, base - 43 * size, 10 * size);
}

function paintCity(pen) {
    const random = seededRandom(23);
    // 月亮和月暈，在正殿後面
    const moon = { x: 500, y: 92, r: 62 };
    const halo = pen.createRadialGradient(moon.x, moon.y, moon.r * .6, moon.x, moon.y, moon.r * 3.2);
    halo.addColorStop(0, 'rgba(238,226,176,.34)');
    halo.addColorStop(1, 'rgba(238,226,176,0)');
    pen.fillStyle = halo;
    pen.fillRect(0, 0, WIDTH, HEIGHT);
    pen.fillStyle = 'rgba(246,238,206,.94)';
    pen.beginPath();
    pen.arc(moon.x, moon.y, moon.r, 0, 6.3);
    pen.fill();
    mist(pen, 470, 120, 70, 14, [30, 56, 44], .5);

    // 遠處的城牆和角樓，淡淡的
    pen.fillStyle = rgba([70, 104, 92], .34);
    pen.fillRect(150, 226, 610, 60);
    for (const x of [196, 250, 716, 748]) {
        pen.beginPath();
        pen.moveTo(x - 20, 226);
        pen.quadraticCurveTo(x - 8, 222, x - 6, 212);
        pen.lineTo(x + 6, 212);
        pen.quadraticCurveTo(x + 8, 222, x + 20, 226);
        pen.fill();
    }
    mist(pen, 480, 250, 330, 26, [28, 56, 44], .55);

    // 中間凹進去的門樓：城台、三個門洞、兩重簷的正殿
    platform(pen, 300, 700, 214, 272, 0); // 連廊下面的城牆，把中間和兩邊的闕台接起來
    platform(pen, 404, 596, 214, 272, 0);
    for (const x of [470, 500, 530]) gate(pen, x, 272, 15, 26);
    storey(pen, 420, 580, 196, 214, 9);
    roof(pen, 404, 596, 198, 181, 14);
    storey(pen, 438, 562, 161, 181, 7);
    roof(pen, 416, 584, 163, 136, 26);
    // 屋脊兩端的鴟尾
    pen.fillStyle = rgba(CITY.gold, .9);
    for (const [x, turn] of [[442, 1], [558, -1]]) {
        pen.beginPath();
        pen.moveTo(x, 137);
        pen.quadraticCurveTo(x - 4 * turn, 131, x + 2 * turn, 127);
        pen.quadraticCurveTo(x + 1 * turn, 133, x + 5 * turn, 137);
        pen.fill();
    }

    // 兩邊往前伸的闕台和闕樓，中間用廊連起來
    for (const side of [-1, 1]) {
        const x = 500 + side * 150;
        storey(pen, Math.min(500 + side * 96, x), Math.max(500 + side * 96, x), 201, 214, 5);
        roof(pen, Math.min(500 + side * 92, x), Math.max(500 + side * 92, x), 203, 192, 6);
        // 這棟矮廊在闕樓後面：整棟暗一階，靠闕樓那一頭再落一道影子，兩個屋頂才分得開
        const inner = 500 + side * 98;
        pen.fillStyle = 'rgba(6,12,12,.34)';
        pen.fillRect(Math.min(inner, x), 194, Math.abs(x - inner), 20);
        const shade = pen.createLinearGradient(x - side * 30, 0, x - side * 54, 0);
        shade.addColorStop(0, 'rgba(3,8,8,.6)');
        shade.addColorStop(1, 'rgba(3,8,8,0)');
        pen.fillStyle = shade;
        pen.fillRect(Math.min(x - side * 54, x - side * 30), 194, 24, 20);
        platform(pen, x - 40, x + 40, 214, 292, 16);
        tower(pen, x, 214, 1);
        // 外側再低一階的小闕
        const outer = x + side * 62;
        platform(pen, outer - 24, outer + 24, 232, 292, 12);
        storey(pen, outer - 17, outer + 17, 221, 232, 3);
        roof(pen, outer - 25, outer + 25, 222, 209, 9);
    }

    // 最前面的一道城牆，中間開門
    platform(pen, 232, 768, 272, 320, 6);
    gate(pen, 500, 320, 24, 30);
    for (const x of [372, 628]) gate(pen, x, 320, 13, 20);
    // 牆頭的雉堞
    pen.fillStyle = rgba(CITY.stone);
    for (let x = 232; x < 768; x += 9) pen.fillRect(x, 268, 5, 4);

    // 燈火：廊下一排，城牆上幾盞
    for (let i = 0; i < 26; i++) {
        const high = random() < .5; // 一半掛在連廊的簷下，一半在前面那道城牆的牆頭
        const x = high ? 316 + random() * 368 : 300 + random() * 420;
        const y = high ? 212 - random() * 3 : 266;
        mist(pen, x, y, 7, 7, CITY.lamp, .5);
        pen.fillStyle = rgba([255, 232, 170]);
        pen.fillRect(x - .7, y - .7, 1.4, 1.4);
    }
    // 腳下的夜霧
    mist(pen, 500, 318, 360, 26, [22, 44, 36], .7);
    mist(pen, 330, 286, 120, 16, [150, 176, 160], .14);
    mist(pen, 660, 240, 110, 12, [150, 176, 160], .12);
    fadeLeft(pen, 215, 345);
}

// ---------- 淺色：雨裡的祭台 ----------

const ALTAR = {
    earth: [176, 144, 106], earthDark: [122, 96, 70], earthLight: [206, 180, 142], char: [44, 40, 38], ash: [120, 118, 112],
    bronze: [214, 160, 66], bronzeDark: [128, 82, 28], bronzeLight: [255, 232, 164], far: [128, 150, 140], rain: [86, 122, 122]
};

function bronzeFill(pen, x1, x2) {
    const metal = pen.createLinearGradient(x1, 0, x2, 0);
    metal.addColorStop(0, rgba(ALTAR.bronzeDark));
    metal.addColorStop(.28, rgba(ALTAR.bronze));
    metal.addColorStop(.42, rgba(ALTAR.bronzeLight));
    metal.addColorStop(.6, rgba(ALTAR.bronze));
    metal.addColorStop(1, rgba(ALTAR.bronzeDark));
    return metal;
}

// 亮點：十字的小星芒
function glint(pen, x, y, size) {
    pen.save();
    pen.strokeStyle = 'rgba(255,252,232,.95)';
    pen.lineCap = 'round';
    pen.lineWidth = size * .22;
    pen.beginPath();
    pen.moveTo(x - size, y);
    pen.lineTo(x + size, y);
    pen.moveTo(x, y - size * 1.3);
    pen.lineTo(x, y + size * 1.3);
    pen.stroke();
    mist(pen, x, y, size * 1.6, size * 1.6, [255, 246, 204], .7);
    pen.restore();
}

// 圓鼎：兩耳、圓腹、三足
function ding(pen, x, bottom, size) {
    const w = 21 * size, h = 17 * size, top = bottom - 12 * size - h;
    pen.fillStyle = bronzeFill(pen, x - w, x + w);
    for (const leg of [-.72, 0, .72]) { // 三足
        pen.beginPath();
        pen.moveTo(x + leg * w - 3.2 * size, top + h * .8);
        pen.lineTo(x + leg * w + 3.2 * size, top + h * .8);
        pen.lineTo(x + leg * w * 1.08 + 2 * size, bottom);
        pen.lineTo(x + leg * w * 1.08 - 2 * size, bottom);
        pen.fill();
    }
    for (const ear of [-1, 1]) { // 立耳
        pen.strokeStyle = rgba(ear < 0 ? ALTAR.bronzeDark : ALTAR.bronze);
        pen.lineWidth = 2.6 * size;
        pen.beginPath();
        pen.moveTo(x + ear * w * .78, top + 1);
        pen.lineTo(x + ear * w * .8, top - 9 * size);
        pen.lineTo(x + ear * w * .52, top - 9 * size);
        pen.lineTo(x + ear * w * .5, top + 1);
        pen.stroke();
    }
    pen.beginPath(); // 腹
    pen.moveTo(x - w, top);
    pen.bezierCurveTo(x - w * 1.08, top + h * 1.25, x + w * 1.08, top + h * 1.25, x + w, top);
    pen.closePath();
    pen.fill();
    pen.fillStyle = rgba(ALTAR.bronzeLight); // 口沿
    pen.fillRect(x - w - 1.5 * size, top - 2 * size, w * 2 + 3 * size, 3.4 * size);
    pen.strokeStyle = rgba(ALTAR.bronzeDark, .7); // 一圈紋飾
    pen.lineWidth = .9 * size;
    pen.beginPath();
    pen.moveTo(x - w * .98, top + h * .3);
    pen.quadraticCurveTo(x, top + h * .42, x + w * .98, top + h * .3);
    pen.moveTo(x - w * .92, top + h * .5);
    pen.quadraticCurveTo(x, top + h * .64, x + w * .92, top + h * .5);
    pen.stroke();
    for (let i = -3; i <= 3; i++) {
        pen.strokeRect(x + i * w * .25 - 1.6 * size, top + h * .36, 3.2 * size, 2.4 * size);
    }
    glint(pen, x - w * .34, top + h * .22, 3.4 * size);
}

// 方鼎：四足、方腹
function squareDing(pen, x, bottom, size) {
    const w = 17 * size, h = 19 * size, top = bottom - 11 * size - h;
    pen.fillStyle = bronzeFill(pen, x - w, x + w);
    for (const leg of [-.8, .8]) pen.fillRect(x + leg * w - 2.6 * size, top + h - 1, 5.2 * size, 12 * size);
    pen.fillStyle = rgba(ALTAR.bronzeDark);
    for (const leg of [-.3, .34]) pen.fillRect(x + leg * w - 2 * size, top + h - 1, 4 * size, 10 * size);
    for (const ear of [-1, 1]) {
        pen.strokeStyle = rgba(ear < 0 ? ALTAR.bronzeDark : ALTAR.bronze);
        pen.lineWidth = 2.4 * size;
        pen.strokeRect(x + ear * w * .62 - 3 * size, top - 8 * size, 6 * size, 9 * size);
    }
    pen.fillStyle = bronzeFill(pen, x - w, x + w);
    pen.beginPath();
    pen.moveTo(x - w, top);
    pen.lineTo(x + w, top);
    pen.lineTo(x + w * .9, top + h);
    pen.lineTo(x - w * .9, top + h);
    pen.fill();
    pen.fillStyle = rgba(ALTAR.bronzeLight);
    pen.fillRect(x - w - 1.5 * size, top - 2 * size, w * 2 + 3 * size, 3.2 * size);
    pen.strokeStyle = rgba(ALTAR.bronzeDark, .7);
    pen.lineWidth = .9 * size;
    pen.strokeRect(x - w * .72, top + h * .2, w * 1.44, h * .56);
    for (let i = -2; i <= 2; i++) { // 乳釘
        for (const row of [.34, .58]) {
            pen.beginPath();
            pen.arc(x + i * w * .28, top + h * row, 1.1 * size, 0, 6.3);
            pen.stroke();
        }
    }
    glint(pen, x - w * .42, top + h * .16, 3 * size);
}

// 燕子：黑色、剪刀尾，水墨的幾筆。頭朝右，turn 是抬頭或俯衝的角度
function swallow(pen, x, y, size, turn) {
    pen.save();
    pen.translate(x, y);
    pen.rotate(turn * Math.PI / 180);
    pen.scale(size, size);
    pen.fillStyle = 'rgba(22,28,30,.9)';
    pen.beginPath(); // 身體
    pen.ellipse(0, 0, 9, 3.2, 0, 0, 6.3);
    pen.fill();
    pen.beginPath(); // 頭
    pen.arc(8.5, -.8, 2.8, 0, 6.3);
    pen.fill();
    pen.beginPath(); // 上面那片翅膀，往後掠
    pen.moveTo(4, -1);
    pen.quadraticCurveTo(-2, -16, -16, -21);
    pen.quadraticCurveTo(-7, -10, -4, -1);
    pen.fill();
    pen.beginPath(); // 下面那片
    pen.moveTo(3, 1);
    pen.quadraticCurveTo(0, 12, -11, 17);
    pen.quadraticCurveTo(-5, 8, -4, 1);
    pen.fill();
    pen.beginPath(); // 剪刀尾
    pen.moveTo(-7, -1.6);
    pen.quadraticCurveTo(-15, -3, -24, -6.5);
    pen.lineTo(-13, 0);
    pen.lineTo(-24, 6);
    pen.quadraticCurveTo(-15, 3, -7, 1.6);
    pen.fill();
    pen.fillStyle = 'rgba(236,226,206,.9)'; // 白肚子
    pen.beginPath();
    pen.ellipse(1.5, 1.6, 5, 1.2, 0, 0, 6.3);
    pen.fill();
    pen.restore();
}

function paintAltar(pen) {
    const random = seededRandom(57);
    // 雨天的雲
    for (const [x, y, w, h, alpha] of [[430, 30, 210, 34, .3], [640, 56, 170, 30, .26], [300, 74, 150, 22, .18], [560, 100, 240, 26, .16]]) mist(pen, x, y, w, h, [96, 124, 122], alpha);

    // 遠處的夯土高台，插著被雨打濕垂下來的旗
    pen.fillStyle = rgba(ALTAR.far, .5);
    for (const [x1, x2, y] of [[560, 760, 214], [584, 760, 190], [612, 760, 168]]) {
        pen.beginPath();
        pen.moveTo(x1 - 10, 262);
        pen.lineTo(x1, y);
        pen.lineTo(x2, y);
        pen.lineTo(x2, 262);
        pen.fill();
    }
    pen.strokeStyle = rgba(ALTAR.far, .9);
    pen.lineWidth = 1.2;
    for (const x of [600, 706]) {
        pen.beginPath();
        pen.moveTo(x, 190);
        pen.lineTo(x, 128);
        pen.stroke();
        pen.fillStyle = rgba([150, 110, 96], .62);
        pen.beginPath();
        pen.moveTo(x - 6, 134);
        pen.lineTo(x + 6, 134);
        pen.lineTo(x + 5, 166);
        pen.lineTo(x + 1, 160);
        pen.lineTo(x - 3, 168);
        pen.fill();
    }
    mist(pen, 640, 262, 190, 18, [247, 247, 234], .8);

    // 地面
    const ground = pen.createLinearGradient(0, 276, 0, 320);
    ground.addColorStop(0, rgba(ALTAR.earthDark, .0));
    ground.addColorStop(.3, rgba(ALTAR.earthDark, .5));
    ground.addColorStop(1, rgba(ALTAR.earthDark, .78));
    pen.fillStyle = ground;
    pen.fillRect(0, 276, WIDTH, 44);

    // 夯土祭台：一塊厚土，上緣不平
    pen.beginPath();
    pen.moveTo(326, 300);
    pen.lineTo(334, 239);
    pen.lineTo(600, 239);
    pen.lineTo(608, 300);
    pen.closePath();
    const block = pen.createLinearGradient(0, 236, 0, 300);
    block.addColorStop(0, rgba(ALTAR.earth));
    block.addColorStop(1, rgba(ALTAR.earthDark));
    pen.fillStyle = block;
    pen.fill();
    // 夯土一層一層的痕跡和雨水流下來的深色，都裁在祭台正面裡面
    pen.save();
    pen.clip();
    pen.strokeStyle = rgba(ALTAR.earthDark, .45);
    pen.lineWidth = .7;
    for (let y = 250; y < 300; y += 10) {
        pen.beginPath();
        pen.moveTo(320, y);
        pen.lineTo(614, y + random() * 2);
        pen.stroke();
    }
    for (let i = 0; i < 16; i++) {
        const x = 344 + random() * 250;
        pen.strokeStyle = rgba([84, 62, 44], .22);
        pen.lineWidth = 1 + random() * 2.4;
        pen.beginPath();
        pen.moveTo(x, 240);
        pen.lineTo(x + random() * 3, 250 + random() * 38);
        pen.stroke();
    }
    pen.restore();
    pen.fillStyle = rgba(ALTAR.earthLight); // 台面
    pen.beginPath();
    pen.moveTo(334, 240);
    pen.lineTo(350, 226);
    pen.lineTo(584, 226);
    pen.lineTo(600, 240);
    pen.fill();

    // 台上的柴堆：澆熄了，只剩焦黑的木頭和一點灰
    pen.fillStyle = rgba(ALTAR.ash, .7);
    pen.beginPath();
    pen.ellipse(467, 229, 66, 5, 0, 0, 6.3);
    pen.fill();
    // 一層一層疊起來：每根都壓在下面那層上，最底下貼著台面；兩邊各斜靠一根。[x1, y1, x2, y2, 粗細]
    const logs = [ // 左右對稱，正中間是 x = 467
        [403, 225, 435, 209, 7], [499, 209, 531, 225, 7],
        [411, 221.5, 523, 221.5, 9],
        [425, 213, 509, 213, 8.5],
        [438, 205, 496, 205, 8],
        [450, 197.5, 484, 197.5, 7.5]
    ];
    for (const [x1, y1, x2, y2, thick] of logs) {
        const length = Math.hypot(x2 - x1, y2 - y1);
        pen.save();
        pen.translate(x1, y1);
        pen.rotate(Math.atan2(y2 - y1, x2 - x1));
        pen.fillStyle = 'rgba(12,10,10,.42)'; // 壓在下面那層上的陰影
        pen.beginPath();
        pen.roundRect(1, -thick / 2 + 2.4, length, thick, thick / 2.4);
        pen.fill();
        const bark = pen.createLinearGradient(0, -thick / 2, 0, thick / 2);
        bark.addColorStop(0, rgba([96, 84, 74]));
        bark.addColorStop(.5, rgba(ALTAR.char));
        bark.addColorStop(1, rgba([20, 18, 18]));
        pen.fillStyle = bark;
        pen.beginPath();
        pen.roundRect(0, -thick / 2, length, thick, thick / 2.4);
        pen.fill();
        pen.fillStyle = rgba([150, 132, 110]); // 木頭的斷面
        pen.beginPath();
        pen.ellipse(length - 1, 0, thick * .22, thick * .46, 0, 0, 6.3);
        pen.fill();
        pen.restore();
    }
    // 最後一縷快散掉的煙
    pen.strokeStyle = rgba([120, 132, 128], .22);
    pen.lineCap = 'round';
    for (const [shift, w] of [[0, 9], [5, 5]]) {
        pen.lineWidth = w;
        pen.beginPath();
        pen.moveTo(465 + shift, 196);
        pen.bezierCurveTo(456 + shift, 160, 496 + shift, 138, 474 + shift, 104);
        pen.bezierCurveTo(462 + shift, 84, 486 + shift, 66, 478 + shift, 44);
        pen.stroke();
    }
    mist(pen, 476, 78, 40, 46, [247, 247, 234], .55);

    // 台前的銅器：剛鑄好，金亮亮的
    for (const [x, w] of [[392, 34], [467, 22], [542, 30]]) { // 濕地上的倒影
        pen.fillStyle = rgba(ALTAR.bronze, .3);
        pen.beginPath();
        pen.ellipse(x, 311, w, 4, 0, 0, 6.3);
        pen.fill();
    }
    ding(pen, 467, 309, .92);
    squareDing(pen, 542, 310, 1.2);
    ding(pen, 392, 311, 1.42);

    // 天上幾隻燕子（玄鳥）
    swallow(pen, 586, 74, 1.25, -14);
    swallow(pen, 664, 116, .85, 10);
    swallow(pen, 396, 96, .7, -24);

    // 斜斜的雨絲（畫上去的，不會動）
    pen.lineCap = 'round';
    for (let i = 0; i < 110; i++) {
        const x = 250 + random() * 520;
        const y = random() * 300;
        const length = 9 + random() * 16;
        pen.strokeStyle = rgba(ALTAR.rain, .12 + random() * .2);
        pen.lineWidth = .6 + random() * .5;
        pen.beginPath();
        pen.moveTo(x, y);
        pen.lineTo(x - length * .22, y + length);
        pen.stroke();
    }
    fadeLeft(pen, 235, 360);
}

const painted = {};
export function showScene(canvas) {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
    if (!painted[theme]) {
        const work = document.createElement('canvas');
        work.width = WIDTH * 2;
        work.height = HEIGHT * 2;
        const pen = work.getContext('2d');
        pen.scale(2, 2);
        (theme === 'dark' ? paintCity : paintAltar)(pen);
        painted[theme] = work;
    }
    canvas.width = WIDTH * 2;
    canvas.height = HEIGHT * 2;
    canvas.getContext('2d').drawImage(painted[theme], 0, 0);
    canvas.setAttribute('aria-label', theme === 'dark' ? '月下的洛陽城門' : '雨裡熄了火的祭台和銅鼎');
}
