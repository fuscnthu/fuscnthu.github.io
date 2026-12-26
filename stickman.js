// 頁尾坐船賞花的火柴人：在船上蹦蹦跳跳，偶爾下水游泳，點他會說話，第三次就帶人去自我介紹
import { LINES } from './stickman-lines.js?v=4';

const ABOUT = '#/' + encodeURIComponent('自我介紹');
const LEG = 9.7;        // 每節腿的長度
const FLOOR = 8;        // 船艙底的高度（往下是正的），站著時腳踩在這裡
const SEAT = -9.5;      // 坐在座位上時屁股的高度
const WATER = 6;        // 游泳時水面的高度
const BOW = [64, -15.5];  // 船頭尖端，爬上船時抓這裡
const HOP = .55;        // 跳一下幾秒
const LAST_WAIT = 5500; // 第三句留多久給人讀，再跳到自我介紹
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const pick = list => list[Math.floor(Math.random() * list.length)];
const isOut = () => localStorage.getItem('stickman') !== 'off';
// 在自我介紹頁時他跑去右上角翹腳坐著（畫在 script.js 的 renderAbout），船是空的
const isAboard = () => isOut() && location.hash !== ABOUT;

// 先畫船艙和座位，再畫人，最後畫船身：船舷會遮住小腿和腳，人才像在船裡面。
// 下水時人改放到 .overboard，畫在船的前面；水面以下的部分另外用淡淡的影子畫
export const YANG_HEAD = `<g class="yang-head"><circle class="y-skin" r="8.500"/><g class="y-turn"><path class="y-face" d="M-5.300 -.8q1.500 2.800 3 0M2.300 -.8q1.500 2.800 3 0M-1.300 3.400q1.300 1.900 2.600 0"/><circle class="y-mole" cx="5.500" cy="1.800" r=".6"/></g><path class="y-ear" d="M-8.300 2v3.500M8.300 2v3.500"/><path class="y-hat" d="M-5.500 -6.500L-6.500 -20.500H7L6 -6.500Z"/><path class="y-brim" d="M-7 -7H7.500"/><path class="y-dots" d="M-3.500 -18.500V-10M-1 -18.500V-10M1.500 -18.500V-10M4 -18.500V-10"/><path class="y-pin" d="M-9.500 -16H10"/><ellipse class="y-gold" cx=".25" cy="-7.300" rx="1.700" ry=".9"/><path class="y-cord" d="M-9 -16Q-11.500 -2 -8.500 8M9.500 -16Q12 -2 9 8"/></g>`;
// 洛陽城那邊他是側面：一隻彎彎的眼睛和小嘴，後腦露出頭髮，冠貼著頭。面向左邊時看得到左臉的痣
const YANG_SIDE = `<g class="yang-side"><path class="y-hair" d="M-4 -6Q-10.800 -5 -9.800 4Q-9.300 8.500 -6.500 10L-5 5Z"/><circle class="y-skin" r="8"/><path class="y-hair" d="M-4 -6.900Q-8.600 -4 -8 1.500Q-7.800 5 -6.300 7.500Q-5.500 2 -5.200 -1.500Q-4.800 -4.500 -4 -6.900Z"/><path class="y-burn" d="M-.8 -6.500Q-.2 -3.500 -1.200 -1"/><path class="y-lobe" d="M-5 -.2q3.600 -2.200 3.900 1.500q-.2 3.300 -3.500 2.200"/><path class="y-ear" d="M-3.500 4.200v3"/><path class="y-face" d="M3 -1.200q1.700 2.800 3.400 0M5 3.600q.9 1.400 1.800 0"/><circle class="y-mole" cx="2.700" cy="1.700" r=".6"/><path class="y-hat" d="M-7.200 -2.800Q-8 -16 -5.500 -21.500Q0 -24 5.500 -21.500L6.300 -5.200Q0 -7 -7.200 -2.800Z"/><path class="y-dots" d="M-3.600 -19.500V-9.500M-1.200 -19.500V-9.500M1.200 -19.500V-9.500M3.600 -19.500V-9.500"/><circle class="y-gold" cx="-1.500" cy="-14" r="1.200"/><ellipse class="y-gold" cx="5" cy="-6.800" rx="1.400" ry=".8"/><path class="y-cord" d="M-1.500 -14Q1.500 -2 .3 11"/></g>`;
const boat = document.createElement('div');
boat.className = 'boat';
boat.innerHTML = `
    <button class="boat-body" aria-label="坐船的火柴人，點他說話">
        <svg viewBox="-66 -78 132 100" aria-hidden="true">
            <path class="boat-inside" d="M-50 -7Q0 -15 50 -7Q30 6 0 6Q-30 6 -50 -7Z"/>
            <path class="boat-seat" d="M-12 -7H12V0H-12Z"/><path class="boat-seat top" d="M-9 -10.5H9L12 -7H-12Z"/>
            <g class="aboard"><g class="man" id="stickman"><circle class="touch" cy="-12" r="24"/><path class="limbs"/><g class="yang-body"><path class="y-robe y-arm1"/><path class="y-robe y-skirt"/><path class="y-dark y-hem"/><path class="y-robe y-torso" d="M-5.500 -16Q.5 -18 6.500 -16L5.500 -6H-4.500Z"/><path class="y-collar" d="M-2.500 -17L.5 -11.500L3.500 -17"/><path class="y-sash"/><path class="y-belt" d="M-4.900 -7H5.400"/><path class="y-studs" d="M-3.500 -7H5"/></g><g class="head"><circle r="7"/><path class="face" d="M1 -1.5v.1M4.5 -1.5v.1M.5 2.2Q3 4.4 5 1.6"/><use href="#blossom" x="-9" y="-12" width="9" height="9"/>${YANG_HEAD}${YANG_SIDE}</g><g class="yang-front"><path class="y-robe y-arm2"/><path class="y-dark y-cuffs"/><path class="y-hands"/></g></g></g>
            <path class="boat-hull" d="M-65 -17Q-50 -4 -30 -3H30Q50 -4 65 -17Q60 9 42 18H-42Q-60 9 -65 -17Z"/>
            <path class="boat-line" d="M-59 -3Q-46 5 -30 6H30Q46 5 59 -3"/>
            <clipPath id="above-water"><path d="M-900 -900H900V${WATER}H-900Z"/></clipPath>
            <clipPath id="under-water"><path d="M-900 ${WATER}H900V900H-900Z"/></clipPath>
            <g clip-path="url(#under-water)"><use class="shadow" href="#stickman"/></g>
            <g class="overboard" clip-path="url(#above-water)"></g>
            <path class="swim-ripple"/><path class="splash"/>
        </svg>
    </button>
    <div class="stickman-talk" hidden><p role="status"></p><button class="link-button">叫他回家</button></div>`;
const body = boat.querySelector('.boat-body');
const man = boat.querySelector('.man');
const aboard = boat.querySelector('.aboard');
const overboard = boat.querySelector('.overboard');
const shadow = boat.querySelector('.shadow');
const ripple = boat.querySelector('.swim-ripple');
const drops = boat.querySelector('.splash');
const limbs = boat.querySelector('.limbs');
const head = boat.querySelector('.head');
const talk = boat.querySelector('.stickman-talk');
const words = talk.querySelector('p');

let act = null;               // 正在做的事：{ name, time, length }
let shape = null;             // 現在的四肢角度，換動作時慢慢轉過去
let seated = 0;               // 0 是站著，1 是坐在座位上
let hipY = 0, turn = 0;       // 屁股的高度、整個人往前傾幾度
let splash = null;            // 水花：{ x, time, size }
let nextSwim = 12 + Math.random() * 15; // 船上過多久才想下水（秒）
let spot = 0, facing = 1;     // 站在船上的位置、面向哪邊
let drift = 0, clock = 0;     // 船漂了多久、水面起伏的時間
let dip = 0, dipSpeed = 0;    // 跳上跳下時船往下沉的量
let tilt = 0, tiltSpeed = 0;  // 船身傾斜
let frame = 0, last = 0, talkTimer = 0, pokes = 0, inView = false;

// ---------- 動作 ----------

// 四肢的角度（度，0 是垂直向下，正的往前）。依序是兩隻手、兩隻腳，每隻兩節
function poseAngles(name, t) {
    const swing = Math.sin(t * 9);
    return {
        stand: [-14, -8, 14, 18, -9, -5, 9, 5],
        walk: [-26 * swing, -20 * swing, 26 * swing, 34 * swing, 24 * swing, 24 * swing - 10, -24 * swing, -24 * swing - 10],
        wave: [-14, -8, 140, 165 + 28 * swing, -9, -5, 9, 5],
        jump: [-140, -160, 140, 160, -30, -50, 34, -10],
        dance: [-90 + 40 * swing, -150, 90 + 40 * swing, 150, -18 - 14 * swing, -6, 18 - 14 * swing, 6],
        look: [-14, -8, 125, 100, -9, -5, 9, 5],
        dive: [150, 158, 134, 146, 4, -2, -4, 2],
        crawl: [-240 * t, -240 * t - 15, -240 * t - 180, -240 * t - 195, 12 * Math.sin(t * 14), 16 * Math.sin(t * 14), -12 * Math.sin(t * 14), -16 * Math.sin(t * 14)],
        tread: [-75 + 20 * swing, -95, 75 - 20 * swing, 95, -20 - 14 * swing, 10, 20 - 14 * swing, -10],
        hail: [-75 + 20 * swing, -95, 145, 165 + 28 * swing, -20 - 14 * swing, 10, 20 - 14 * swing, -10],
        climb: [150, 150, 140, 140, 45 + 22 * swing, -25, 45 - 22 * swing, -25],
        crouch: [60, 40, 40, 20, 60, -30, 55, -35],
        sit: [-38, -22, 40, 55, 84, 4, 78, -4],
        // 楊廣（舞桑林外觀）的幾個姿勢：端坐、托腮、攤開手心看螢火蟲、站著伸手摸柳條、慢慢走
        ...(isNight() ? {
            // 側面（洛陽城）：兩隻手都從同一個肩膀的位置出來，遠的那隻放在腿上
            rest: [-8, 70, 12, 62, 84, 4, 78, -4],
            chin: [-8, 70, 43, 178, 84, 4, 78, -4],
            palm: [-8, 70, 34, 100 + 2 * Math.sin(t * 1.5), 84, 4, 78, -4],
            willow: [-8, -5, 120 + 3 * Math.sin(t * 2.2), 137 + 8 * Math.sin(t * 2.2), -5, -3, 5, 3],
            attend: [-8, -5, 8, 5, -5, -3, 5, 3],
            stroll: [-8 - 10 * swing, -5 - 10 * swing, 8 + 10 * swing, 5 + 10 * swing, 13 * swing, 13 * swing - 5, -13 * swing, -13 * swing - 5]
        } : {
            rest: [20, 70, 10, 55, 84, 4, 78, -4],
            attend: [-12, -6, 12, 6, -7, -4, 7, 4],
            stroll: [-12 - 8 * swing, -6 - 8 * swing, 12 + 8 * swing, 6 + 8 * swing, 13 * swing, 13 * swing - 5, -13 * swing, -13 * swing - 5]
        })
    }[name];
}

const cos = angle => Math.cos(angle * Math.PI / 180);
const sin = angle => Math.sin(angle * Math.PI / 180);
const smooth = t => t * t * (3 - 2 * t);
const mix = (from, to, t) => from + (to - from) * t;

// step 是距離上一格的秒數；不給就直接擺成那個姿勢。角度走最近的方向轉過去
function bend(target, step = Infinity) {
    const blend = Math.min(1, step * 16);
    shape = shape ? shape.map((angle, i) => angle + (((target[i] - angle) % 360 + 540) % 360 - 180) * blend) : target;
    return blend;
}

const SEATED = ['sit', 'rest', 'chin', 'palm'];
// 楊廣的頭在某些姿勢會靠過去一點：往前、往下、歪幾度
const NODS = { none: [0, 0, 0], chin: [1.5, 1.5, 10], palm: [.8, .8, 9], willow: [0, 0, -6] };
let headAt = [0, 0, 0];
// 在船上的姿勢
function drawPose(name, t, lift = 0, step = Infinity) {
    const blend = bend(poseAngles(name, t), step);
    seated += ((SEATED.includes(name) ? 1 : 0) - seated) * blend;
    const nod = NODS[name] || NODS.none;
    headAt = headAt.map((value, i) => value + (nod[i] - value) * blend);
    // 站著：最低的那隻腳踩在艙底。坐著：屁股貼著座位
    const reach = Math.max(cos(shape[4]) + cos(shape[5]), cos(shape[6]) + cos(shape[7])) * LEG;
    hipY = mix(FLOOR - 1.3 - reach * size() - lift, SEAT, seated);
    turn = 0;
    placeMan();
}

// 舞桑林外觀時船上是楊廣：Q 版、穿大袖紅袍，比火柴人大一點。四肢的角度一樣，只是畫成袖子和裙襬
const YANG_SIZE = 1.2;
const size = () => isCalm() ? YANG_SIZE : 1;
const yang = Object.fromEntries(['arm1', 'arm2', 'skirt', 'hem', 'sash', 'cuffs', 'hands'].map(name => [name, boat.querySelector('.y-' + name)]));
const faceTurn = boat.querySelector('.y-turn');
const torso = boat.querySelector('.y-torso'), collar = boat.querySelector('.yang-body .y-collar'), mole = boat.querySelector('.yang-side .y-mole');
function placeYang() {
    const f = point => point[0].toFixed(1) + ' ' + point[1].toFixed(1);
    const joints = (x, y, i, length) => {
        const mid = [x + sin(shape[i]) * length, y + cos(shape[i]) * length];
        return [mid, [mid[0] + sin(shape[i + 1]) * length, mid[1] + cos(shape[i + 1]) * length]];
    };
    let cuffs = '', hands = '';
    // 骨架：肩膀在身體兩側，上臂、前臂等長；袖子沿著手臂畫，前臂下面垂著大袖口
    const side = isNight();
    for (const [name, i, shoulder] of side ? [['arm1', 0, [0, -15]], ['arm2', 2, [.5, -15]]] : [['arm1', 0, [-4.5, -14.5]], ['arm2', 2, [5.5, -14.5]]]) {
        const [elbow, hand] = joints(...shoulder, i, side ? 9.5 : 8);
        const hang = Math.abs(sin(shape[i + 1])) * (side ? 8 : 6) + (side ? 2.5 : 1.5); // 前臂越平，袖口垂得越多
        const drop = [hand[0], hand[1] + hang];
        yang[name].setAttribute('d', `M${f(shoulder)}L${f(elbow)}L${f(hand)}M${f(elbow)}L${f(hand)}L${f(drop)}L${((elbow[0] + hand[0]) / 2).toFixed(1)} ${((elbow[1] + hand[1]) / 2 + hang * .8).toFixed(1)}Z`);
        cuffs += `M${f(hand)}L${f(drop)}`;
        hands += `M${(hand[0] + sin(shape[i + 1]) * 1.8).toFixed(1)} ${(hand[1] + cos(shape[i + 1]) * 1.8).toFixed(1)}v.1`;
    }
    const legA = joints(0, -1, 4, LEG), legB = joints(0, -1, 6, LEG);
    yang.skirt.setAttribute('d', `M0 -5L${f(legA[0])}L${f(legA[1])}M0 -5L${f(legB[0])}L${f(legB[1])}`);
    const tip = leg => `M${f([mix(leg[0][0], leg[1][0], .78), mix(leg[0][1], leg[1][1], .78)])}L${f(leg[1])}`;
    yang.hem.setAttribute('d', tip(legA) + tip(legB));
    const knee = [(legA[0][0] + legB[0][0]) / 2, (legA[0][1] + legB[0][1]) / 2];
    const foot = [mix(knee[0], (legA[1][0] + legB[1][0]) / 2, .6), mix(knee[1], (legA[1][1] + legB[1][1]) / 2, .6)];
    yang.sash.setAttribute('d', [-1.4, 1.6].map(off => `M${off} -6L${f([knee[0] + off, knee[1] - 1])}L${f([foot[0] + off, foot[1]])}`).join(''));
    yang.cuffs.setAttribute('d', cuffs);
    yang.hands.setAttribute('d', hands);
    torso.setAttribute('d', side ? 'M-4.5 -17.5Q0 -20 4.5 -17.5L6.3 -5H-6Z' : 'M-5.5 -16Q.5 -18 6.5 -16L5.5 -6H-4.5Z');
    collar.setAttribute('d', side ? 'M3.8 -17.5L.5 -11' : 'M-2.5 -17L.5 -11.5L3.5 -17');
    mole.style.display = facing < 0 ? '' : 'none'; // 面向右邊時看到的是右臉，沒有痣
    head.setAttribute('transform', `translate(${(.5 + headAt[0]).toFixed(1)} ${(-25.5 + headAt[1]).toFixed(1)}) rotate(${headAt[2].toFixed(1)})`);
}

// 照現在的角度、位置和傾斜畫出來，屁股是人的原點
function placeMan() {
    const limb = (x, y, i, size) => {
        const joint = [x + sin(shape[i]) * size, y + cos(shape[i]) * size];
        return `M${x} ${y}L${joint}L${joint[0] + sin(shape[i + 1]) * size} ${joint[1] + cos(shape[i + 1]) * size}`;
    };
    limbs.setAttribute('d', `M1 -17L0 0${limb(1, -14, 0, 8)}${limb(1, -14, 2, 8)}${limb(0, 0, 4, LEG)}${limb(0, 0, 6, LEG)}`);
    head.setAttribute('transform', 'translate(1.5 -24)');
    if (isCalm()) {
        placeYang();
        faceTurn.setAttribute('transform', `scale(${facing} 1)`); // 人左右翻的時候臉不跟著翻，痣才會一直在他的左臉
    }
    man.setAttribute('transform', `translate(${spot.toFixed(1)} ${hipY.toFixed(1)}) scale(${facing * size()} ${size()}) rotate(${turn.toFixed(1)})`);
}

// 舞桑林外觀（卜兆圖鑑的獎勵）時他斯文一點：不跳、不下水，只散步、坐著托腮、摸柳枝、看手心
const isCalm = () => document.documentElement.dataset.look === 'sanglin';
const isNight = () => document.documentElement.dataset.theme === 'dark';
function calmAct() {
    // 祭台那邊他只端坐著，不換姿勢
    if (!isNight()) return act = Math.abs(spot - seatSpot()) < 1 ? { name: 'rest', time: 0, length: 3600 } : { name: 'walk', time: 0, to: seatSpot(), next: () => { facing = treeSide(); return { name: 'rest', time: 0, length: 3600 }; } };
    const dice = Math.random();
    const tree = dice < .45 && !reciting && willowInReach(); // 吟詩的時候不站起來摸柳條
    const seat = name => ({ name: 'walk', time: 0, to: seatSpot(), next: () => { facing = treeSide(); return { name, time: 0, length: 6 + Math.random() * 4 }; } });
    if (tree) act = { name: 'walk', time: 0, hold: true, to: tree.to, next: () => { facing = tree.side; return { name: 'willow', time: 0, hold: true, tree: tree.tree, length: 5 + Math.random() * 3 }; } };
    else if (dice < .7) act = seat('chin');
    else { act = seat('palm'); const next = act.next; act.next = () => ({ ...next(), hold: true, length: 11 + Math.random() * 3 }); act.hold = true; }
}
// 岸邊哪棵柳樹垂下來的長柳條，站在船上伸手摸得到：回傳要站的位置和面向哪邊；摸不到就沒有
const HAND = [19.5, -49]; // 伸手時手的位置（船的座標，相對於站的地方）
function willowInReach() {
    const trees = [...document.querySelectorAll('.willows svg')];
    if (!trees.length) return null;
    const scale = boat.offsetWidth / 132;
    const frame = body.querySelector('svg').getBoundingClientRect();
    const center = frame.left + frame.width / 2;
    const handY = frame.top + (HAND[1] + 78) * scale;
    const row = trees[0].getBoundingClientRect().top;
    let best = null;
    for (const tree of trees) {
        const box = tree.getBoundingClientRect();
        if (!box.width || Math.abs(box.top - row) > 2 || box.top + 160 < handY) continue; // 換到下一列的樹看不到；柳條垂不到手的高度也不算
        for (const side of [1, -1]) {
            const to = (box.left + Number(tree.dataset.reach) - center) / scale - side * HAND[0];
            if (Math.abs(to) <= 28 && (!best || Math.abs(to - spot) < Math.abs(best.to - spot))) best = { to, side, tree };
        }
    }
    return best;
}
let touched = null; // 正被他撥著的那棵柳樹
function touch(tree) {
    if (tree === touched) return;
    if (touched) {
        const released = touched;
        released.classList.replace('touched', 'settling');
        setTimeout(() => released.classList.remove('settling'), 2600);
    }
    tree?.classList.remove('settling');
    tree?.classList.add('touched');
    touched = tree;
}
// 看螢火蟲：岸邊飄著的其中一隻飛到他攤開的手心，停一會兒再飛回去。不多一隻也不少一隻
let guest = null;
function guide(isWanted) {
    if (isWanted === Boolean(guest)) return;
    if (!isWanted) {
        const fly = guest;
        guest = null;
        fly.style.transform = 'translate(-16px, 7px)'; // 飄的動畫是從這裡開始的，回到這裡再接回去才不會跳一下
        return setTimeout(() => { if (fly !== guest) { fly.classList.remove('guest'); fly.style.transform = ''; fly.style.animationDelay = '0s, 0s'; } }, 2700);
    }
    const frame = body.querySelector('svg').getBoundingClientRect();
    const scale = boat.offsetWidth / 132;
    const palm = [frame.left + (spot + facing * 20.4 + 66) * scale, frame.top + (hipY - 13.8 + 78) * scale];
    const far = fly => { const box = fly.getBoundingClientRect(); return Math.hypot(box.left - palm[0], box.top - palm[1]); };
    const flies = [...document.querySelectorAll('.fireflies i')].filter(fly => fly.offsetWidth);
    if (!flies.length) return;
    guest = flies.reduce((near, fly) => far(fly) < far(near) ? fly : near);
    // 先停在牠現在飄到的地方，再慢慢飛到手心
    const now = getComputedStyle(guest).transform;
    const home = guest.getBoundingClientRect();
    const drifted = new DOMMatrix(now === 'none' ? '' : now);
    guest.classList.add('guest');
    guest.style.transform = `translate(${drifted.e}px, ${drifted.f}px)`;
    guest.offsetWidth;
    guest.style.transform = `translate(${(palm[0] - 2 - home.left + drifted.e).toFixed(1)}px, ${(palm[1] - 2 - home.top + drifted.f).toFixed(1)}px)`;
}
// 手上的東西：晚上摸的是柳枝、手心是螢火蟲；白天攤開手是在接雨，沒有東西

function nextAct() {
    if (isCalm()) return calmAct();
    if (clock > nextSwim) {
        const side = swimSide();
        act = { name: 'walk', time: 0, to: side * 34, next: () => ({ name: 'swim', phase: 'dive', time: 0, side }) };
        return;
    }
    const dice = Math.random();
    if (dice < .45) {
        const hops = 2 + Math.floor(Math.random() * 4);
        act = { name: 'hop', time: 0, length: hops * HOP, done: 0, from: spot, to: newSpot() };
    }
    else if (dice < .7) act = { name: 'walk', time: 0, to: seatSpot(), next: sitDown }; // 走到座位再坐下
    else act = { name: pick(['look', 'wave', 'dance', 'stand']), time: 0, length: 2.2 };
    if (act.name === 'look') facing = treeSide(); // 賞花時面向岸上的梅樹
}
// 坐下時膝蓋剛好在座位邊緣
const seatSpot = () => treeSide() * 2;
function sitDown() {
    facing = treeSide();
    return { name: 'sit', time: 0, length: 4 + Math.random() * 3 };
}
function walk(step) {
    const left = act.to - spot;
    const stride = (isCalm() ? 13 : 26) * step;
    if (Math.abs(left) > stride) {
        facing = Math.sign(left);
        spot += facing * stride;
        return drawPose(isCalm() ? 'stroll' : 'walk', act.time, 0, step);
    }
    spot = act.to;
    act = act.next();
    drawPose(isCalm() ? 'attend' : 'stand', 0, 0, step);
}
const newSpot = () => Math.random() * 52 - 26;
function treeSide() {
    const tree = document.querySelector('.plum-bank').getBoundingClientRect();
    const here = boat.getBoundingClientRect();
    return tree.left + tree.width / 2 < here.left + here.width / 2 ? -1 : 1;
}

// 每跳一下換個位置；離開和落下時船都會晃
function hop(step) {
    const count = Math.floor(act.time / HOP);
    if (count > act.done) {
        act.done = count;
        act.from = spot = act.to;
        act.to = newSpot();
        dipSpeed += 34;
        tiltSpeed += spot * .9;
    }
    if (act.time >= act.length) return nextAct();
    const t = act.time / HOP - count;
    spot = act.from + (act.to - act.from) * t;
    facing = act.to < act.from ? -1 : 1;
    const lift = Math.sin(t * Math.PI) * 24;
    drawPose(lift > 6 ? 'jump' : 'stand', 0, lift, step);
}

// ---------- 游泳 ----------

// 往水面比較寬的那一邊跳
const boatCenter = () => boat.getBoundingClientRect().left + boat.offsetWidth / 2;
const swimSide = () => boatCenter() < document.documentElement.clientWidth / 2 ? 1 : -1;
function swimReach(side) {
    const width = document.documentElement.clientWidth;
    return Math.min(side > 0 ? width - boatCenter() : boatCenter(), 210) - 30;
}
const isSwimming = () => act?.name === 'swim';
// 真的泡在水裡的時候；跳出去和爬上船的途中不算
const isInWater = () => isSwimming() && ['out', 'turn', 'back', 'reach'].includes(act.phase);

function goOverboard(isOver) {
    (isOver ? overboard : aboard).append(man);
    shadow.style.display = isOver ? '' : 'none';
}
function makeSplash(x, size) {
    splash = { x, size, time: 0 };
}

// 跳水、游出去、轉身、游回來、抓住船頭、撐上去、跳回船艙
function swim(step, isBusy) {
    act.time += step;
    const { side, phase, time } = act;
    const go = next => { act.phase = next; act.time = 0; act.from = [spot, hipY]; };
    // 慢慢靠近想要的高度和傾斜
    const settle = (height, lean) => {
        const blend = Math.min(1, step * 5);
        hipY = mix(hipY, height, blend);
        turn = mix(turn, lean, blend);
    };
    seated = 0;
    if (phase === 'dive') {
        const t = Math.min(1, time / .9);
        act.from ||= [spot, hipY];
        spot = act.from[0] + side * 60 * t;
        hipY = mix(act.from[1], WATER + 14, t) - 160 * t * (1 - t);
        turn = 130 * smooth(t);
        facing = side;
        bend(poseAngles('dive', time), step);
        if (t > .15 && man.parentNode !== overboard) {
            goOverboard(true);
            dipSpeed += 40;
            tiltSpeed -= side * 40;
        }
        if (t > .8 && !act.hasSplashed) {
            act.hasSplashed = true;
            makeSplash(spot + side * 16, 1);
        }
        if (t === 1) go('out');
    } else if (phase === 'out' || phase === 'back') {
        if (isBusy) {
            settle(WATER + 10, 0);
            bend(poseAngles(talk.hidden ? 'tread' : 'hail', clock), step);
        } else {
            settle(WATER + 3 + Math.sin(clock * 3), 65);
            spot += facing * 24 * step;
            bend(poseAngles('crawl', clock), step);
            if (phase === 'out' && Math.abs(spot) >= Math.max(swimReach(side), 108)) go('turn');
            if (phase === 'back' && Math.abs(spot) <= 100) go('reach');
        }
    } else if (phase === 'turn') {
        settle(WATER + 10, 0);
        bend(poseAngles('tread', clock), step);
        if (time > .7) { facing = -side; go('back'); }
    } else if (phase === 'reach') {
        facing = -side;
        settle(WATER + 5, 0);
        spot = mix(act.from[0], side * 71, smooth(Math.min(1, time / .9)));
        bend(gripBow(poseAngles(time > .5 ? 'climb' : 'tread', clock), time > .5), step);
        if (time > 1.1) go('heave');
    } else if (phase === 'heave') {
        const t = Math.min(1, time / 1.1);
        spot = mix(act.from[0], side * 67, smooth(t)); // 腳剛好踩在船頭
        hipY = mix(act.from[1], BOW[1] - 1.3 - (cos(60) + cos(30)) * LEG, smooth(t));
        turn = 0;
        bend(gripBow(poseAngles(t < .65 ? 'climb' : 'crouch', clock), t < .75), step);
        if (time > 1.4) { goOverboard(false); go('hopin'); }
    } else {
        const t = Math.min(1, time / .5);
        spot = side * mix(67, 38, t);
        hipY = mix(act.from[1], FLOOR - 1.3 - 19.2, t) - 32 * t * (1 - t);
        bend(poseAngles(t < .4 ? 'jump' : 'stand', 0), step);
        if (t === 1) {
            dipSpeed += 34;
            nextSwim = clock + 45 + Math.random() * 40;
            act = { name: 'walk', time: 0, to: seatSpot(), next: sitDown };
        }
    }
    placeMan();
}

// 兩隻手抓著船頭：從肩膀往船頭尖端彎手肘
function gripBow(angles, isHolding) {
    if (!isHolding) return angles;
    const dx = (act.side * BOW[0] - spot) * facing - 1;
    const dy = BOW[1] - (hipY - 14);
    const aim = Math.atan2(dx, dy) * 180 / Math.PI;
    const elbow = Math.acos(Math.min(1, Math.hypot(dx, dy) / 16)) * 180 / Math.PI;
    return [aim - elbow, aim + elbow, aim - elbow + 6, aim + elbow - 6, ...angles.slice(4)];
}

// 身旁的水紋與落水的水花
function drawWater(step) {
    const ring = (x, size) => `M${x - size} ${WATER}a${size} ${size * .22} 0 1 0 ${size * 2} 0a${size} ${size * .22} 0 1 0 ${-size * 2} 0`;
    const center = spot + facing * 7 * sin(turn);
    ripple.setAttribute('d', isInWater() ? ring(center, 13 + Math.sin(clock * 4) * 1.5) + ring(center, 14 + clock * 9 % 9) : '');
    if (splash) splash.time += step;
    if (splash?.time > .8) splash = null;
    if (!splash) return drops.setAttribute('d', '');
    const { x, time, size } = splash;
    const drop = (_, i) => {
        const across = (i - 4) * 13 * size * time;
        const up = (120 - Math.abs(i - 4) * 14) * size * time - 200 * time * time;
        return up > 0 ? `M${(x + (i - 4) * 1.5 + across).toFixed(1)} ${(WATER - up).toFixed(1)}v.1` : '';
    };
    drops.setAttribute('d', Array.from({ length: 9 }, drop).join('') + ring(x, 6 + time * 26));
}

function floatBoat(step, isBusy) {
    clock += step;
    if (!isBusy && !isSwimming() && !act?.hold) drift += step; // 有人在跟他說話，或他下水時，船先停住
    dipSpeed += (-90 * dip - 5 * dipSpeed) * step;
    dip += dipSpeed * step;
    tiltSpeed += (-60 * (tilt - (isInWater() ? 0 : Math.max(-62, Math.min(62, spot)) * .06)) - 4 * tiltSpeed) * step;
    tilt += tiltSpeed * step;
    drawWater(step);
    placeBoat();
}
function placeBoat() {
    const room = Math.max(0, boat.parentElement.clientWidth - boat.offsetWidth - 24);
    const x = 12 + room * (.5 + .5 * Math.sin(drift * .05 - .6));
    boat.style.transform = `translateX(${x.toFixed(1)}px)`;
    body.style.transform = `translateY(${(dip + Math.sin(clock * 1.5) * 1.5).toFixed(2)}px) rotate(${(tilt + Math.sin(clock * 1.1)).toFixed(2)}deg)`;
}

function tick(time) {
    const step = Math.max(0, Math.min((time - last) / 1000, .05));
    last = time;
    const isBusy = (!talk.hidden && !reciting) || body.matches(':hover, :focus-visible');
    const isHopping = act.name === 'hop';
    if (isCalm() && isSwimming()) { goOverboard(false); splash = null; nextAct(); } // 楊廣不下水
    if (isSwimming()) swim(step, isBusy);
    // 有人在看他、跟他說話時先站好；跳到一半就先落地
    else if (isBusy && !(isHopping && act.time % HOP > step)) {
        if (isHopping) nextAct();
        drawPose(isCalm() ? (SEATED.includes(act.name) ? 'rest' : 'attend') : talk.hidden ? 'stand' : 'wave', time / 1000, 0, step);
    } else {
        act.time += step;
        if (isHopping) hop(step);
        else if (act.name === 'walk') walk(step);
        else {
            drawPose(act.name, act.time, 0, step);
            if (act.time >= act.length) nextAct();
        }
    }
    guide(!isSwimming() && act.name === 'palm' && act.time > .7 && act.time < act.length - 3);
    touch(!isBusy && act.name === 'willow' && act.time > .4 ? act.tree.querySelector('.t-long') : null);
    floatBoat(step, isBusy);
    if (!talk.hidden) placeTalk();
    frame = requestAnimationFrame(tick);
}

// ---------- 說話 ----------

function say(text, wait) {
    stopRecite();
    clearTimeout(reciteTimer);
    words.textContent = text;
    talk.hidden = false;
    placeTalk();
    clearTimeout(talkTimer);
    talkTimer = setTimeout(hush, wait);
}
// 對話框跟著人走；靠近螢幕邊緣時往內移
function placeTalk() {
    const middle = boat.offsetWidth / 2 + spot;
    const left = boat.getBoundingClientRect().left + middle - talk.offsetWidth / 2;
    const limit = document.documentElement.clientWidth - 8 - talk.offsetWidth;
    talk.style.left = `${middle + Math.max(8, Math.min(limit, left)) - left}px`;
    talk.style.bottom = isInWater() ? '66px' : '';
}
function hush() {
    clearTimeout(talkTimer);
    talk.hidden = true;
    planRecite();
}

// ---------- 吟詩 ----------

// 洛陽城外觀時，沒人理他一陣子就自己吟一首（吟詩.md，一行一首），一次一句，念完隔久一點再念別首
let poems = null, lastPoem = -1, reciteTimer = 0, reciting = false;
async function loadPoems() {
    if (poems) return poems;
    try {
        const text = await (await fetch(encodeURI('吟詩.md'), { cache: 'no-cache' })).text();
        poems = [...text.matchAll(/^- (.+?)\s*$/gm)].map(([, poem]) => poem.match(/[^。！？]+[。！？]?/g) || []).filter(lines => lines.length);
    } catch { poems = []; }
    return poems;
}
function planRecite(wait = 25000 + Math.random() * 20000) {
    stopRecite();
    clearTimeout(reciteTimer);
    if (isCalm() && isNight() && inView && isAboard()) reciteTimer = setTimeout(recite, wait);
}
async function recite() {
    const list = await loadPoems();
    if (!list.length || !talk.hidden || !isCalm() || !isNight() || !inView || !isAboard()) return;
    let which = Math.floor(Math.random() * list.length);
    if (which === lastPoem) which = (which + 1) % list.length; // 不連著念同一首
    lastPoem = which;
    reciting = true;
    talk.classList.add('reciting');
    words.removeAttribute('role'); // 自己念的詩不要一直打斷報讀軟體
    let line = 0;
    const next = () => {
        if (!reciting) return;
        if (line >= list[which].length) return planRecite(70000 + Math.random() * 50000);
        words.classList.add('fading');
        reciteTimer = setTimeout(() => {
            words.textContent = list[which][line++];
            talk.hidden = false;
            placeTalk();
            words.classList.remove('fading');
            reciteTimer = setTimeout(next, 6000);
        }, line && !reducedMotion.matches ? 500 : 0);
    };
    next();
}
function stopRecite() {
    if (!reciting) return;
    reciting = false;
    clearTimeout(reciteTimer);
    talk.classList.remove('reciting');
    words.classList.remove('fading');
    words.setAttribute('role', 'status');
    talk.hidden = true;
}

// 洛陽城外觀（卜兆圖鑑的獎勵，深色）時，船上換成穿紅衣戴冠的古裝火柴人，說的話也不一樣；用 CSS 換衣服
const COURT_LINES = ['你點我幹嘛', '大逆不道', '這是我家，當然有我老婆。'];
// 祭台外觀（淺色）時的台詞
const ALTAR_LINES = ['殷鑑不遠？', '你找誰？', '這裡的東西是我家的孩子寫的'];
const linesNow = () => !isCalm() ? LINES : isNight() ? COURT_LINES : ALTAR_LINES;
function poke() {
    // 第三句還在說的時候再點一下，就不用等
    const LINES = linesNow();
    if (pokes >= LINES.length) return goToAbout();
    const line = LINES[pokes++];
    say(isInWater() ? `oOoOoO（${line}）` : line, 4500);
    if (pokes < LINES.length) return;
    clearTimeout(talkTimer);
    talkTimer = setTimeout(goToAbout, LAST_WAIT);
}
function goToAbout() {
    location.hash = ABOUT;
}

// ---------- 出場與回家 ----------

function start() {
    cancelAnimationFrame(frame);
    man.style.display = isAboard() ? '' : 'none'; // 不在時留下空船
    body.disabled = !isAboard();
    document.documentElement.classList.toggle('stickman-home', !isOut());
    document.querySelectorAll('[data-stickman]').forEach(button => { button.textContent = isOut() ? '叫火柴人回家' : '叫火柴人出來'; });
    document.querySelector('[data-about]').hidden = isOut(); // 他不在的時候，改由頁尾連到自我介紹
    if (!isAboard()) hush();
    placeBoat();
    goOverboard(false);
    act = splash = null;
    touch(null);
    guide(false);
    planRecite();
    drawWater(0);
    if (!isAboard() || reducedMotion.matches || !inView) {
        facing = treeSide();
        spot = seatSpot();
        return drawPose(isCalm() ? (isNight() ? 'chin' : 'rest') : 'sit', 0);
    }
    last = performance.now();
    spot = Math.max(-34, Math.min(34, spot));
    nextAct();
    frame = requestAnimationFrame(tick);
}

export function callStickman() {
    document.querySelector('.river').append(boat);
    const toggle = () => {
        localStorage.setItem('stickman', isOut() ? 'off' : 'on');
        start();
    };
    body.addEventListener('click', poke);
    talk.querySelector('button').addEventListener('click', toggle);
    document.querySelector('[data-stickman]').addEventListener('click', toggle);
    boat.addEventListener('keydown', event => { if (event.key === 'Escape') { hush(); pokes = 0; } });
    reducedMotion.addEventListener('change', start);
    addEventListener('resize', placeBoat);
    // 換頁後從第一句重新開始
    addEventListener('hashchange', () => { hush(); pokes = 0; start(); });
    // 捲到頁尾才開始動，看不到時不耗電
    new IntersectionObserver(([entry]) => {
        inView = entry.isIntersecting;
        start();
    }).observe(boat.parentElement);
    start();
}
