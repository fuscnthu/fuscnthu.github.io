// 首頁的水墨梅樹。整張用程式畫在 canvas 上，光從月亮的方向照過來
// 畫布座標固定是 760 x 320，以兩倍解析度繪製

const WIDTH = 760;
const HEIGHT = 320;
const MOON = { x: 452, y: 112, r: 84 };

// 白天（淺色）開紅梅，晚上（深色）開白梅
const PALETTES = {
    light: {
        inkDark: [22, 28, 27], inkLight: [176, 184, 174], twig: [34, 38, 36],
        moon: 'rgba(255,253,238,1)', glow: 'rgba(255,250,222,',
        mountain: [96, 134, 112], ground: [74, 112, 88], shadow: 'rgba(30,54,42,',
        petals: [[250, 158, 158], [236, 88, 96], [212, 38, 56], [150, 14, 36]], accent: [104, 8, 26], pollen: [246, 204, 96]
    },
    dark: {
        inkDark: [7, 14, 12], inkLight: [198, 212, 198], twig: [122, 142, 128],
        moon: 'rgba(244,238,214,1)', glow: 'rgba(238,232,196,',
        mountain: [92, 138, 116], ground: [70, 116, 92], shadow: 'rgba(3,12,8,',
        petals: [[255, 255, 252], [238, 243, 240], [204, 217, 214], [150, 172, 170]], accent: [196, 152, 72], pollen: [232, 180, 84]
    }
};

// 主幹與大枝：[x, y, 粗細]，轉折故意做得硬一點，才有老樹的骨架
const LIMBS = [
    [[700, 136, 8], [726, 160, 5.5], [738, 194, 3.5], [728, 224, 1.5]],
    [[660, 166, 12], [634, 128, 8], [645, 94, 5.5], [622, 62, 2]],
    [[468, 166, 9], [444, 128, 6.5], [456, 98, 4.5], [430, 66, 1.5]],
    [[558, 146, 19], [534, 112, 14], [552, 80, 10], [528, 48, 6.5], [540, 18, 2]],
    [[612, 226, 21], [650, 198, 17], [660, 160, 14], [700, 138, 10], [714, 102, 7], [748, 80, 3]],
    [[590, 190, 22], [548, 176, 17], [508, 187, 14], [468, 164, 11.5], [428, 171, 8.5], [392, 146, 6], [356, 151, 3.5], [322, 132, 1.2]],
    [[608, 304, 42], [601, 264, 32], [620, 230, 29], [596, 196, 28], [564, 172, 24], [556, 140, 19]]
];

function seededRandom(seed) {
    return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const rgba = (color, alpha) => `rgba(${color[0]},${color[1]},${color[2]},${alpha})`;
const clamp = (v, low = 0, high = 1) => Math.min(high, Math.max(low, v));

// 把折點連成平滑曲線，沿路取樣
function sample(points, spacing = 1.6) {
    const out = [];
    for (let i = 0; i < points.length - 1; i++) {
        const [p0, p1, p2, p3] = [points[i - 1] || points[i], points[i], points[i + 1], points[i + 2] || points[i + 1]];
        const steps = Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / spacing);
        for (let s = 0; s < steps; s++) {
            const t = s / steps;
            const curve = k => {
                const m1 = (p2[k] - p0[k]) * .32;
                const m2 = (p3[k] - p1[k]) * .32;
                return (2 * t ** 3 - 3 * t ** 2 + 1) * p1[k] + (t ** 3 - 2 * t ** 2 + t) * m1 + (-2 * t ** 3 + 3 * t ** 2) * p2[k] + (t ** 3 - t ** 2) * m2;
            };
            out.push({ x: curve(0), y: curve(1), w: Math.max(.6, p1[2] + (p2[2] - p1[2]) * t) });
        }
    }
    return out;
}

// branch 有給的時候只畫那幾枝（摘句圖卡用）：{ limbs, light: 光從哪裡來 }，不畫月亮、山和地面
function paint(pen, palette, branch = null) {
    const random = seededRandom(41);
    const range = (a, b) => a + random() * (b - a);
    const light = branch?.light || MOON;
    const limbs = branch?.limbs || LIMBS;
    if (!branch) paintScene(pen, palette, random, range);
    paintTree(pen, palette, random, range, light, limbs, !branch);
}

const slope = x => 318 - 26 * Math.exp(-(((x - 630) / 190) ** 2));

function paintScene(pen, palette, random, range) {

    // ---------- 月亮與光暈 ----------
    const glow = pen.createRadialGradient(MOON.x, MOON.y, MOON.r * .6, MOON.x, MOON.y, MOON.r * 2.6);
    glow.addColorStop(0, palette.glow + '.55)');
    glow.addColorStop(.35, palette.glow + '.22)');
    glow.addColorStop(1, palette.glow + '0)');
    pen.fillStyle = glow;
    pen.fillRect(0, 0, WIDTH, HEIGHT);
    const disc = pen.createRadialGradient(MOON.x - 18, MOON.y - 20, 10, MOON.x, MOON.y, MOON.r);
    disc.addColorStop(0, palette.moon);
    disc.addColorStop(.86, palette.moon.replace(',1)', ',.92)'));
    disc.addColorStop(1, palette.moon.replace(',1)', ',0)'));
    pen.fillStyle = disc;
    pen.beginPath();
    pen.arc(MOON.x, MOON.y, MOON.r, 0, 7);
    pen.fill();

    // ---------- 遠山與地面：上緣清楚、往下暈開 ----------
    function hill(base, height, color, alpha, seed, fade) {
        const ridge = x => base - height * (.5 + .3 * Math.sin(x / 71 + seed) + .16 * Math.sin(x / 27 + seed * 2.3) + .05 * Math.sin(x / 9 + seed));
        const wash = pen.createLinearGradient(0, base - height, 0, base + fade);
        wash.addColorStop(0, rgba(color, alpha));
        wash.addColorStop(1, rgba(color, 0));
        pen.fillStyle = wash;
        pen.beginPath();
        pen.moveTo(0, HEIGHT);
        for (let x = 0; x <= WIDTH; x += 3) pen.lineTo(x, ridge(x));
        pen.lineTo(WIDTH, HEIGHT);
        pen.fill();
    }
    // 左側淡出，文字才看得清楚
    hill(236, 74, palette.mountain, .3, 1.2, 40);
    hill(262, 52, palette.mountain, .42, 4.1, 40);
    pen.save();
    pen.globalCompositeOperation = 'destination-out';
    const fadeLeft = pen.createLinearGradient(60, 0, 330, 0);
    fadeLeft.addColorStop(0, 'rgba(0,0,0,1)');
    fadeLeft.addColorStop(1, 'rgba(0,0,0,0)');
    pen.fillStyle = fadeLeft;
    pen.fillRect(0, 0, 330, HEIGHT);
    pen.restore();

    const soil = pen.createLinearGradient(0, 288, 0, HEIGHT);
    soil.addColorStop(0, rgba(palette.ground, .75));
    soil.addColorStop(1, rgba(palette.ground, .4));
    pen.fillStyle = soil;
    pen.beginPath();
    pen.moveTo(250, HEIGHT);
    for (let x = 250; x <= WIDTH; x += 5) pen.lineTo(x, slope(x) + 1.5 * Math.sin(x / 13));
    pen.lineTo(WIDTH, HEIGHT);
    pen.fill();

    // 樹影落在背光的右側，花葉間漏下斑駁的光
    for (let i = 0; i < 90; i++) {
        const t = random();
        const x = 604 + t * 156;
        const y = slope(x) + 6 + t * 5 + range(-4, 9);
        pen.fillStyle = palette.shadow + range(.08, .22).toFixed(2) + ')';
        pen.beginPath();
        pen.ellipse(x, y, range(5, 20), range(1.2, 3.4), .05, 0, 7);
        pen.fill();
    }

}

function paintTree(pen, palette, random, range, light, LIMBS, isRooted) {
    // ---------- 枝幹 ----------
    const towardMoon = (x, y) => {
        const dx = light.x - x;
        const dy = light.y - y;
        const far = Math.hypot(dx, dy) || 1;
        return [dx / far, dy / far, far];
    };

    // 一筆枝幹由許多根「筆毛」組成；每根依照圓柱受光算出濃淡，亮面偶爾飛白
    function inkLimb(points) {
        const path = sample(points);
        const thick = points[0][2];
        const phase = random() * 9;
        const knots = path.map((p, i) => 1 + .13 * Math.sin(i / 8 + phase) + .07 * Math.sin(i / 4.3 + phase * 2));
        const hairs = Math.max(5, Math.round(thick * 1.9));
        for (let h = 0; h < hairs; h++) {
            const across = hairs === 1 ? 0 : h / (hairs - 1) * 2 - 1;
            const tone = range(-.13, .13);
            const grain = random() * 40;
            for (let i = 1; i < path.length; i++) {
                const a = path[i - 1];
                const b = path[i];
                const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
                const nx = -(b.y - a.y) / length;
                const ny = (b.x - a.x) / length;
                const [lx, ly] = towardMoon(b.x, b.y);
                const lit = clamp((nx * lx + ny * ly) * across * .78 + Math.sqrt(1 - across * across) * .36);
                const bark = .2 * Math.sin(i / 9 + grain) * Math.sin(i / 23 + grain * .7);
                const light = clamp(lit * 1.12 + tone + bark - .06);
                // 飛白：亮面上筆墨乾掉的地方
                if (thick > 9 && light > .62 && Math.sin(i / 7 + grain * 3) > .72) continue;
                const oa = across * a.w * knots[i - 1] / 2;
                const ob = across * b.w * knots[i] / 2;
                pen.strokeStyle = rgba(mix(palette.inkDark, palette.inkLight, light ** 1.25), .82);
                pen.lineWidth = Math.max(.7, b.w / hairs * 1.7);
                pen.beginPath();
                pen.moveTo(a.x + nx * oa, a.y + ny * oa);
                pen.lineTo(b.x + nx * ob, b.y + ny * ob);
                pen.stroke();
            }
        }
        return path;
    }

    // 尖而硬的小枝，一節一節轉折；沿路記下可以開花的位置
    const spots = [];
    function twig(x, y, angle, length, width, forks) {
        const joints = 2 + Math.floor(random() * 2);
        for (let j = 0; j < joints; j++) {
            const step = length / joints * range(.8, 1.2);
            const endX = x + Math.cos(angle) * step;
            const endY = y + Math.sin(angle) * step;
            const next = Math.max(.5, width * .66);
            const nx = -Math.sin(angle) / 2;
            const ny = Math.cos(angle) / 2;
            pen.fillStyle = rgba(palette.twig, .92);
            pen.beginPath();
            pen.moveTo(x + nx * width, y + ny * width);
            pen.lineTo(endX + nx * next, endY + ny * next);
            pen.lineTo(endX - nx * next, endY - ny * next);
            pen.lineTo(x - nx * width, y - ny * width);
            pen.fill();
            for (const t of [.35, .7, 1]) spots.push({ x: x + (endX - x) * t, y: y + (endY - y) * t, tip: t === 1 && j === joints - 1, angle });
            if (forks > 0 && random() < .75) twig(endX, endY, angle + (random() < .5 ? -1 : 1) * range(.6, 1.05), length * range(.4, .62), next, forks - 1);
            x = endX;
            y = endY;
            width = next;
            angle += range(-.24, .24); // 梅枝瘦硬，轉折小、伸得直
        }
    }

    // ---------- 花 ----------
    function petalColor(x, y, facing, mood) {
        const [, , far] = towardMoon(x, y);
        // 離月亮越近、越面向光的花瓣越淺
        const depth = clamp(mood + far / 480 - facing * .26 + range(-.08, .1)) * 2.99;
        const i = Math.floor(depth);
        return mix(palette.petals[i], palette.petals[Math.min(3, i + 1)], depth - i);
    }

    function blossom(x, y, size, alpha = 1) {
        const [lx, ly] = towardMoon(x, y);
        const turn = random() * 6.28;
        const tilt = range(.62, 1);
        const lean = random() * 3.14;
        const mood = random() < .16 ? .55 : range(-.08, .2); // 淺色為主，偶爾一朵深色
        pen.save();
        pen.globalAlpha = alpha;
        pen.translate(x, y);
        // 花落在枝上的影子，偏向背光側
        pen.fillStyle = palette.shadow + '.1)';
        pen.beginPath();
        pen.ellipse(-lx * size * .3, -ly * size * .3 + 1, size * .8, size * .66, 0, 0, 7);
        pen.fill();
        pen.rotate(lean);
        pen.scale(1, tilt);
        pen.rotate(-lean);
        for (let i = 0; i < 5; i++) {
            const angle = turn + i * 1.2566 + range(-.1, .1);
            const reach = size * range(.9, 1.1);
            const color = petalColor(x, y, Math.cos(angle) * lx + Math.sin(angle) * ly, mood);
            pen.save();
            pen.rotate(angle);
            const wash = pen.createRadialGradient(reach * .1, 0, 0, reach * .45, 0, reach * .75);
            wash.addColorStop(0, rgba(mix(color, palette.petals[3], .5), .95));
            wash.addColorStop(.42, rgba(color, .9));
            wash.addColorStop(.85, rgba(mix(color, [255, 255, 255], .28), .92));
            wash.addColorStop(1, rgba(mix(color, palette.petals[2], .35), .9));
            pen.fillStyle = wash;
            pen.beginPath();
            pen.moveTo(0, 0);
            // 梅花瓣圓而寬，瓣尖沒有缺口
            pen.bezierCurveTo(reach * .1, -reach * .3, reach * .34, -reach * .56, reach * .64, -reach * .52);
            pen.bezierCurveTo(reach * 1.1, -reach * .42, reach * 1.1, reach * .42, reach * .64, reach * .52);
            pen.bezierCurveTo(reach * .34, reach * .56, reach * .1, reach * .3, 0, 0);
            pen.fill();
            pen.restore();
        }
        if (size > 5) {
            pen.strokeStyle = rgba(palette.accent, .75);
            pen.fillStyle = rgba(palette.pollen, .95);
            pen.lineWidth = .4;
            for (let i = 0; i < 13; i++) { // 花蕊長而多，向四面散開
                const angle = turn + i * .483 + range(-.12, .12);
                const reach = size * range(.42, .72);
                const px = Math.cos(angle) * reach;
                const py = Math.sin(angle) * reach;
                pen.beginPath();
                pen.moveTo(0, 0);
                pen.lineTo(px, py);
                pen.stroke();
                pen.beginPath();
                pen.arc(px, py, .7, 0, 7);
                pen.fill();
            }
        }
        pen.restore();
    }

    function bud(x, y, size, angle) {
        pen.save();
        pen.translate(x, y);
        pen.rotate(angle);
        const wash = pen.createLinearGradient(0, -size, 0, size);
        wash.addColorStop(0, rgba(palette.petals[1], .95));
        wash.addColorStop(1, rgba(random() < .4 ? palette.accent : palette.petals[3], .95));
        pen.fillStyle = wash;
        pen.beginPath();
        pen.arc(size * .8, 0, size, 0, 7); // 花苞圓圓一顆
        pen.fill();
        pen.fillStyle = rgba(palette.twig, .95);
        pen.beginPath();
        pen.ellipse(0, 0, size * .42, size * .5, 0, 0, 7);
        pen.fill();
        pen.restore();
    }

    // 先畫細枝與後層的淡花，再畫粗枝，最後才是前層的花，做出前後層次
    LIMBS.forEach((limb, index) => {
        const path = sample(limb);
        const isTrunk = index === LIMBS.length - 1;
        let side = 1;
        for (let i = isTrunk ? path.length - 16 : 18; i < path.length; i += Math.round(range(9, 16))) {
            const a = path[i - 1];
            const b = path[i];
            const along = Math.atan2(b.y - a.y, b.x - a.x);
            side = -side;
            let angle = along + side * range(.6, 1.15);
            if (Math.sin(angle) > .35) angle -= side * .9; // 多半往上長
            twig(b.x, b.y, angle, range(24, 46), clamp(b.w * .4, 1.2, 3), 1);
            // 往上直直抽出的長枝，是梅樹最好認的樣子
            if (random() < .3) twig(b.x, b.y, -1.57 + range(-.35, .35), range(48, 78), clamp(b.w * .3, 1.2, 2.2), 0);
        }
        const tip = path[path.length - 1];
        spots.push({ x: tip.x, y: tip.y, tip: true, angle: 0 });
    });
    spots.forEach(spot => {
        if (random() < .12) blossom(spot.x + range(-5, 5), spot.y + range(-5, 5), range(4.5, 7), .42);
    });
    LIMBS.forEach(inkLimb);

    // 樹根抓地
    if (isRooted) [[-1, 34], [1, 30], [-1, 18], [1, 44]].forEach(([direction, reach]) => {
        inkLimb([[608 + direction * 10, 292, 13], [608 + direction * (10 + reach * .5), 301, 7], [608 + direction * (12 + reach), 306 + random() * 4, 1.5]]);
    });

    spots.forEach(spot => {
        const dice = random();
        // 花直接貼著枝條開，一兩朵一處，疏疏落落
        if (dice < .2) {
            const count = random() < .3 ? 2 : 1;
            for (let i = 0; i < count; i++) blossom(spot.x + range(-3.5, 3.5), spot.y + range(-3.5, 3.5), range(5.5, 9.5));
        }
        if (spot.tip || dice > .66) bud(spot.x + range(-2, 2), spot.y + range(-2, 2), range(1.8, 3.2), spot.angle + range(-.6, .6));
    });

    // 落花
    for (let i = 0; isRooted && i < 46; i++) {
        const x = range(430, 756);
        const color = palette.petals[1 + Math.floor(random() * 3)];
        pen.fillStyle = rgba(color, .9);
        pen.beginPath();
        pen.ellipse(x, slope(x) + range(3, 18), range(2, 3.6), range(1, 1.7), range(-.5, .5), 0, 7);
        pen.fill();
    }
}

// 摘句圖卡的一枝梅，畫法和首頁的樹一樣。座標照 limbs 的寫法，scale 是放大幾倍
export function paintBranch(pen, limbs, light, scale) {
    const palette = PALETTES[document.documentElement.dataset.theme] || PALETTES.light;
    pen.save();
    pen.scale(scale, scale);
    pen.lineCap = 'round';
    paint(pen, palette, { limbs, light });
    pen.restore();
    return palette;
}

const painted = {}; // 每種配色只畫一次

export function showPlum(canvas) {
    const theme = document.documentElement.dataset.theme;
    if (!painted[theme]) {
        const work = document.createElement('canvas');
        work.width = WIDTH * 2;
        work.height = HEIGHT * 2;
        const pen = work.getContext('2d');
        pen.scale(2, 2);
        pen.lineCap = 'round';
        paint(pen, PALETTES[theme]);
        painted[theme] = work;
    }
    canvas.width = WIDTH * 2;
    canvas.height = HEIGHT * 2;
    canvas.getContext('2d').drawImage(painted[theme], 0, 0);
}
