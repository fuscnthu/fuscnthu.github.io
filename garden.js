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

// 頁尾：岸、梅樹、水面。船由 stickman.js 放進 .river，前面的水蓋住船底
function riverside() {
    return `${plumBank()}${gardenBed()}<div class="river"><svg class="river-petals" viewBox="0 0 1600 60" preserveAspectRatio="xMidYMin slice" aria-hidden="true">${fallenPetals(0, 1600, 8, 34, 29)}</svg><div class="ripple"></div><div class="river-front"></div></div>`;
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
        size: 7 + Math.random() * 7,
        fall: 18 + Math.random() * 22,
        drift: 6 + Math.random() * 14,
        phase: Math.random() * 6.28,
        spin: (Math.random() - .5) * 1.2,
        turn: Math.random() * 6.28,
        shade: Math.random() < .5 ? '--petal' : '--petal-light'
    };
}

function resizePetals() {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = innerWidth * ratio;
    canvas.height = innerHeight * ratio;
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    const count = Math.round(Math.min(22, Math.max(9, innerWidth / 60)));
    petals = Array.from({ length: count }, (_, i) => petals[i] || newPetal(true));
}

function drawPetals(time) {
    const step = Math.min((time - lastTime) / 1000, .05); // 分頁切回來時不要一次跳很遠
    lastTime = time;
    const style = getComputedStyle(document.documentElement);
    const colors = { '--petal': style.getPropertyValue('--petal'), '--petal-light': style.getPropertyValue('--petal-light') };
    pen.clearRect(0, 0, innerWidth, innerHeight);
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
        pen.fillStyle = colors[petal.shade];
        pen.beginPath();
        pen.moveTo(0, 10);
        pen.bezierCurveTo(-6, 8, -10, 2, -9, -3);
        pen.bezierCurveTo(-8, -11, 8, -11, 9, -3);
        pen.bezierCurveTo(10, 2, 6, 8, 0, 10); // 梅花瓣是圓的，沒有缺口
        pen.fill();
        pen.restore();
    });
    frame = requestAnimationFrame(drawPetals);
}

function updatePetals(button) {
    cancelAnimationFrame(frame);
    canvas.hidden = !petalsOn();
    button.setAttribute('aria-pressed', petalsOn());
    button.title = petalsOn() ? '停止飄花瓣' : '開始飄花瓣';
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

    const button = document.getElementById('petals-button');
    button.addEventListener('click', () => {
        localStorage.setItem('petals', petalsOn() ? 'off' : 'on');
        updatePetals(button);
    });
    updatePetals(button);
}
