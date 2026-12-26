// 花園裝飾：頁尾的水岸與飄落的花瓣（首頁的梅樹在 plum.js）。只管外觀，拿掉也不影響網站功能

// 固定種子的亂數，草每次長得都一樣
function seededRandom(seed) {
    return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

// 草地上的落花
function fallenPetals(fromX, toX, y, count, seed) {
    const random = seededRandom(seed);
    return Array.from({ length: count }, () =>
        `<ellipse class="g-fallen" rx="4" ry="2" transform="translate(${Math.round(fromX + random() * (toX - fromX))} ${Math.round(y + random() * 12)}) rotate(${Math.round(random() * 60 - 30)})"/>`).join('');
}

// 岸邊的草地
function gardenBed() {
    const random = seededRandom(7);
    let blades = '';
    for (let x = 0; x < 1600; x += 7) {
        const height = 14 + random() * 30;
        const lean = (random() - .5) * 22;
        blades += `M${x} 60Q${x + lean * .2} ${60 - height * .6} ${(x + lean).toFixed(1)} ${(60 - height).toFixed(1)}Q${x + 3 + lean * .2} ${60 - height * .5} ${x + 4} 60Z`;
    }
    return `<svg class="garden-bed" viewBox="0 0 1600 60" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path class="g-grass" d="${blades}"/>${fallenPetals(0, 1600, 44, 60, 11)}</svg>`;
}

// 岸上的梅樹，枝條往水面伸
function plumBank() {
    const random = seededRandom(37);
    let wood = '', flowers = '';
    const grow = (x, y, angle, length, width, depth) => {
        const bend = angle + (random() - .5) * 24;
        const [midX, midY] = [x + Math.cos(angle * Math.PI / 180) * length * .5, y - Math.sin(angle * Math.PI / 180) * length * .5];
        const [endX, endY] = [midX + Math.cos(bend * Math.PI / 180) * length * .5, midY - Math.sin(bend * Math.PI / 180) * length * .5];
        wood += `<path d="M${x.toFixed(1)} ${y.toFixed(1)}Q${midX.toFixed(1)} ${midY.toFixed(1)} ${endX.toFixed(1)} ${endY.toFixed(1)}" stroke-width="${width.toFixed(1)}"/>`;
        if (depth < 3) {
            for (const [fx, fy] of [[midX, midY], [endX, endY]]) {
                if (random() < .25) continue;
                const size = 9 + random() * 7;
                flowers += `<use href="#blossom" x="${(fx - size / 2 + random() * 6 - 3).toFixed(1)}" y="${(fy - size / 2 + random() * 6 - 3).toFixed(1)}" width="${size.toFixed(1)}" height="${size.toFixed(1)}"/>`;
            }
        }
        if (!depth) return;
        grow(endX, endY, bend + 14 + random() * 22, length * .78, width * .66, depth - 1);
        grow(endX, endY, bend - 14 - random() * 26, length * .72, width * .6, depth - 1);
    };
    grow(140, 152, 106, 42, 9, 4);
    return `<svg class="plum-bank" viewBox="0 0 220 152" aria-hidden="true"><g class="bark">${wood}</g>${flowers}</svg>`;
}

// 「舞桑林」外觀（卜兆圖鑑的獎勵）時，岸上的梅樹換掉：深色是洛陽城門，淺色是祭台和銅鼎。用 CSS 決定顯示哪一個
const eave = (x1, x2, y, rise, inset) => `<path class="b-roof" d="M${x1 - 3} ${y - 3}Q${x1 + inset * .4} ${y - 1} ${x1 + inset} ${y - rise}H${x2 - inset}Q${x2 - inset * .4} ${y - 1} ${x2 + 3} ${y - 3}Q${(x1 + x2) / 2} ${y + 3} ${x1 - 3} ${y - 3}Z"/>`;
const hall = (x1, x2, y1, y2) => `<rect class="b-wood" x="${x1}" y="${y1}" width="${x2 - x1}" height="${y2 - y1}"/>` + Array.from({ length: Math.round((x2 - x1) / 9) }, (_, i) => `<rect class="b-lamp" x="${x1 + 2.5 + i * 9}" y="${y1 + 2}" width="4.5" height="${y2 - y1 - 3}"/>`).join('');
const CITY_BANK = `<svg class="city-bank" viewBox="0 0 300 152" aria-hidden="true">
    <path class="b-stone" d="M96 152V96h108v56ZM20 152 34 92h52l14 60ZM200 152l14-60h52l14 60Z"/>
    <path class="b-gate" d="M128 152v-20q5-7 10 0v20ZM145 152v-20q5-7 10 0v20ZM162 152v-20q5-7 10 0v20Z"/>
    ${hall(106, 194, 82, 96)}${eave(96, 204, 84, 12, 9)}${hall(116, 184, 58, 72)}${eave(102, 198, 60, 20, 18)}
    ${hall(40, 80, 80, 92)}${eave(32, 88, 82, 9, 6)}${hall(46, 74, 62, 73)}${eave(36, 84, 64, 13, 8)}
    ${hall(220, 260, 80, 92)}${eave(212, 268, 82, 9, 6)}${hall(226, 254, 62, 73)}${eave(216, 264, 64, 13, 8)}
</svg>`;
const leg = (x, lean) => `<path d="M${x - 3} 132h6l${lean + 1} 20h-4Z"/>`;
const ALTAR_BANK = `<svg class="altar-bank" viewBox="0 0 220 152" aria-hidden="true">
    <path class="b-earth" d="M96 152 100 104H214L218 152Z"/><path class="b-earth-top" d="M98 106 108 96H206L216 106Z"/>
    <g class="b-log"><rect x="126" y="86" width="62" height="7" rx="3" transform="rotate(-4 126 86)"/><rect x="134" y="78" width="50" height="6.5" rx="3" transform="rotate(6 134 78)"/><rect x="142" y="71" width="38" height="6" rx="3" transform="rotate(-9 142 71)"/><rect x="130" y="76" width="34" height="6" rx="3" transform="rotate(20 130 76)"/></g>
    <path class="b-smoke" d="M160 66C150 50 172 40 160 22C154 12 166 6 162 -6"/>
    <g class="b-bronze">${leg(34, -3)}${leg(52, 0)}${leg(70, 3)}<path d="M24 108Q22 138 52 138Q82 138 80 108Z"/><path d="M29 108V94h10v14M65 108V94h10v14" fill="none" stroke-width="4"/></g>
    <rect class="b-shine" x="21" y="105" width="62" height="4.5" rx="1"/><path class="b-shine" d="M40 112v6M37 115h6" fill="none" stroke-width="1.4"/>
</svg>`;

// 頁尾：岸、梅樹、水面。船由 stickman.js 放進 .river，前面的水蓋住船底
function riverside() {
    return `${plumBank()}${CITY_BANK}${ALTAR_BANK}${gardenBed()}<div class="river"><svg class="river-petals" viewBox="0 0 1600 60" preserveAspectRatio="xMidYMin slice" aria-hidden="true">${fallenPetals(0, 1600, 8, 34, 29)}</svg><div class="ripple"></div><div class="river-front"></div></div>`;
}

// ---------- 花瓣 ----------

const canvas = document.createElement('canvas');
canvas.className = 'petals';
canvas.setAttribute('aria-hidden', 'true');
const pen = canvas.getContext('2d');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let petals = [];
let frame = 0;
let lastTime = 0;

const petalsOn = () => {
    const saved = localStorage.getItem('petals');
    return saved ? saved === 'on' : !reducedMotion.matches;
};

function newPetal(anywhere) {
    return {
        x: Math.random() * innerWidth,
        y: anywhere ? Math.random() * innerHeight : -20,
        size: (7 + Math.random() * 7) * (small ? .7 : 1),
        fall: 18 + Math.random() * 22,
        drift: 6 + Math.random() * 14,
        phase: Math.random() * 6.28,
        spin: (Math.random() - .5) * 1.2,
        turn: Math.random() * 6.28,
        shade: Math.random() < .5 ? '--petal' : '--petal-light'
    };
}

// 飄什麼：平常是梅花瓣；「舞桑林」外觀時，深色飄金箔、淺色下雨
const kindNow = () => document.documentElement.dataset.look !== 'sanglin' ? 'petal' : document.documentElement.dataset.theme === 'dark' ? 'gold' : 'rain';
let kind = 'petal';
const countFor = () => kind === 'rain' ? (small ? 10 : 34) : small ? 6 : Math.round(Math.min(22, Math.max(9, innerWidth / 60)));
let small = false; // 手機：花瓣少一點、小一點、淡一點
let width = 0;
let height = 0;
function resizePetals() {
    // 手機捲動時網址列收起來會一直觸發 resize；只是高度變一點就不重做畫布（重做很吃力，還會閃）
    if (innerWidth === width && Math.abs(innerHeight - height) < 160) return;
    width = innerWidth;
    height = innerHeight;
    small = width <= 800;
    canvas.classList.toggle('small', small);
    const ratio = Math.min(devicePixelRatio || 1, small ? 1.5 : 2);
    const tall = height + (small ? 160 : 0); // 多留一截給收起來的網址列
    canvas.width = width * ratio;
    canvas.height = tall * ratio;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${tall}px`;
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    petals = Array.from({ length: countFor() }, (_, i) => petals[i] || newPetal(true));
}

function drawPetals(time) {
    const step = Math.min((time - lastTime) / 1000, .05); // 分頁切回來時不要一次跳很遠
    lastTime = time;
    const style = getComputedStyle(document.documentElement);
    const colors = { '--petal': style.getPropertyValue('--petal'), '--petal-light': style.getPropertyValue('--petal-light') };
    pen.clearRect(0, 0, width, height + 160);
    if (kind !== kindNow()) { // 換了外觀或深淺色：重新撒一批
        kind = kindNow();
        petals = Array.from({ length: countFor() }, () => newPetal(true));
    }
    if (kind === 'rain') { // 雨：細細斜斜的線，落得快
        pen.strokeStyle = 'rgb(70 112 112 / .5)';
        pen.lineCap = 'round';
        pen.lineWidth = small ? 1 : 1.2;
        pen.beginPath();
        petals.forEach((drop, i) => {
            const speed = drop.fall * 20;
            drop.y += speed * step;
            drop.x -= speed * .2 * step;
            if (drop.y > innerHeight + 30) {
                petals[i] = newPetal(false);
                petals[i].x = Math.random() * (innerWidth + innerHeight * .2);
                return;
            }
            pen.moveTo(drop.x, drop.y);
            pen.lineTo(drop.x - drop.size * .32, drop.y + drop.size * 1.6);
        });
        pen.stroke();
        frame = requestAnimationFrame(drawPetals);
        return;
    }
    petals.forEach((petal, i) => {
        petal.phase += step;
        petal.turn += petal.spin * step;
        petal.y += petal.fall * step;
        petal.x += (Math.sin(petal.phase) * petal.drift + 8) * step;
        if (petal.y > innerHeight + 20 || petal.x > innerWidth + 20) petals[i] = newPetal(false);
        pen.save();
        pen.translate(petal.x, petal.y);
        pen.rotate(petal.turn);
        pen.scale(petal.size / 10, petal.size / 10 * (.55 + .45 * Math.abs(Math.sin(petal.phase * .8)))); // 翻面時看起來變扁
        pen.beginPath();
        if (kind === 'gold') { // 金箔：不規則的小方片
            pen.fillStyle = petal.shade === '--petal' ? '#d6ad3c' : '#f2d98a';
            pen.moveTo(-9, -6);
            pen.lineTo(7, -9);
            pen.lineTo(10, 5);
            pen.lineTo(-4, 9);
            pen.closePath();
        } else {
            pen.fillStyle = colors[petal.shade];
            pen.moveTo(0, 10);
            pen.bezierCurveTo(-6, 8, -10, 2, -9, -3);
            pen.bezierCurveTo(-8, -11, 8, -11, 9, -3);
            pen.bezierCurveTo(10, 2, 6, 8, 0, 10); // 梅花瓣是圓的，沒有缺口
        }
        pen.fill();
        pen.restore();
    });
    frame = requestAnimationFrame(drawPetals);
}

function updatePetals(button) {
    cancelAnimationFrame(frame);
    canvas.hidden = !petalsOn();
    button.setAttribute('aria-pressed', petalsOn());
    button.title = petalsOn() ? '停止飄落' : '開始飄落';
    if (petalsOn()) {
        lastTime = performance.now();
        drawPetals(lastTime);
    }
}

export function plantGarden() {
    document.querySelector('.footer').insertAdjacentHTML('afterbegin', riverside());
    document.body.append(canvas);
    resizePetals();
    addEventListener('resize', resizePetals);
    // 手機捲動時花瓣先收起來、也不畫，停下來再淡淡出現
    let settle = 0;
    addEventListener('scroll', () => {
        if (!small || !petalsOn()) return;
        if (!settle) {
            canvas.classList.add('scrolling');
            cancelAnimationFrame(frame);
        }
        clearTimeout(settle);
        settle = setTimeout(() => {
            settle = 0;
            canvas.classList.remove('scrolling');
            if (petalsOn()) {
                cancelAnimationFrame(frame);
                lastTime = performance.now();
                drawPetals(lastTime);
            }
        }, 250);
    }, { passive: true });

    const button = document.getElementById('petals-button');
    button.addEventListener('click', () => {
        localStorage.setItem('petals', petalsOn() ? 'off' : 'on');
        updatePetals(button);
    });
    updatePetals(button);
}
