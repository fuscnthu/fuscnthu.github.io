// 註解：螢幕夠寬時做成邊注（橫排在書頁外側，直排在上方像眉批），不然點編號或滑鼠移上去，在旁邊浮出小框
// 支援 [^1] 加 [^1]: 內容、^[行內註解]，以及 [1] 加行首 [1] 內容

// 收合圖示 <｜，和左欄那顆同一個形狀，方向由 style.css 轉
export const FOLD_ICON = '<svg viewBox="0 0 16 20" aria-hidden="true"><use href="#fold"/></svg>';

// 從 md 取出註解，正文只留下編號的位置。parseInline 用來轉換註解裡的 md 語法
export function takeNotes(body, parseInline) {
    const definitions = new Map();
    const lines = body.split('\n');
    const kept = [];
    let open = null;
    lines.forEach((line, i) => {
        const caret = line.match(/^\[\^([^\]]+)\]:\s*(.*)$/);
        const plain = !caret && line.match(/^\[(\d+)\]\s*[:：]?\s*([^\s(].*)$/);
        const isPlainNote = plain && lines.some((other, j) => j !== i && other.search(`\\[${plain[1]}\\](?!\\()`) > 0);
        if (caret || isPlainNote) {
            open = (caret ? '^' : '') + (caret || plain)[1];
            definitions.set(open, (caret || plain)[2]);
        } else if (open && /^(?: {2,}|\t)\S/.test(line)) {
            definitions.set(open, definitions.get(open) + '\n' + line.trim()); // 註解換行續寫
        } else {
            open = null;
            kept.push(line);
        }
    });

    const notes = [];
    const numbers = new Map();
    const mark = number => `<sup class="note-ref" data-note="${number}"></sup>`;
    const text = kept.join('\n').replace(/\^\[((?:[^[\]]|\[[^\]]*\])+)\]|\[(\^[^\]]+|\d+)\](?![(:])/g, (all, inline, key) => {
        if (inline) return mark(notes.push(inline));
        if (!definitions.has(key)) return all;
        if (!numbers.has(key)) numbers.set(key, notes.push(definitions.get(key)));
        return mark(numbers.get(key));
    });
    return { text, notes: notes.map(note => parseInline(note)) };
}

export const wantsMargin = () => localStorage.getItem('sideNotes') === 'on';

// 註解的小框：浮在編號旁邊，不推開正文，也不超出畫面。整個網站共用一個
let pop = null;
let shownFor = null;
let pinned = false; // 點開的會留著，滑鼠移上去的移開就收
let leaving = 0;
function hidePop() {
    clearTimeout(leaving);
    if (!shownFor) return;
    shownFor.setAttribute('aria-expanded', 'false');
    shownFor = null;
    pinned = false;
    pop.hidden = true;
}
function showPop(button, html, vertical, pin) {
    if (!pop) {
        pop = document.createElement('div');
        pop.className = 'note-pop';
        pop.setAttribute('role', 'note');
        document.body.append(pop);
        pop.addEventListener('pointerenter', () => clearTimeout(leaving));
        pop.addEventListener('pointerleave', () => { if (!pinned) leaving = setTimeout(hidePop, 200); });
        document.addEventListener('pointerdown', event => { if (shownFor && !pop.contains(event.target) && !shownFor.contains(event.target)) hidePop(); });
        document.addEventListener('keydown', event => { if (event.key === 'Escape') hidePop(); });
        addEventListener('scroll', hidePop, { capture: true, passive: true });
        addEventListener('resize', hidePop);
        addEventListener('hashchange', hidePop);
    }
    hidePop();
    shownFor = button;
    pinned = pin;
    button.setAttribute('aria-expanded', 'true');
    pop.innerHTML = html;
    pop.classList.toggle('vertical-note', vertical);
    pop.hidden = false;
    pop.style.left = pop.style.top = '0';
    const spot = button.getBoundingClientRect();
    const gap = 6;
    const edge = 10;
    const fit = (wanted, size, room) => Math.max(edge, Math.min(wanted, room - size - edge));
    let left;
    let top;
    if (vertical) {
        // 直排：放在編號左邊那一行的位置，放不下就放右邊
        left = spot.left - gap - pop.offsetWidth;
        if (left < edge) left = spot.right + gap;
        left = fit(left, pop.offsetWidth, innerWidth);
        top = fit(spot.top, pop.offsetHeight, innerHeight);
    } else {
        // 橫排：放在編號下面，下面放不下就放上面
        top = spot.bottom + gap;
        if (top + pop.offsetHeight > innerHeight - edge && spot.top - gap - pop.offsetHeight >= edge) top = spot.top - gap - pop.offsetHeight;
        left = fit(spot.left - 16, pop.offsetWidth, innerWidth);
    }
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
}

export function createNotes(notes, page, isVertical) {
    hidePop();
    const refs = [...page.querySelectorAll('.note-ref')];
    const margin = document.createElement('div');
    margin.className = 'margin-notes';
    // 同一則註解被引用好幾次時，邊注放在第一次出現的地方
    const sideNotes = notes.map((html, i) => {
        const aside = document.createElement('aside');
        aside.innerHTML = `<span class="note-number">${i + 1}</span>${html}`;
        margin.append(aside);
        return aside;
    });
    refs.forEach(ref => {
        const number = Number(ref.dataset.note);
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = number;
        button.setAttribute('aria-label', `註解 ${number}`);
        const html = () => `<span class="note-number">${number}</span>${notes[number - 1]}`;
        button.addEventListener('click', () => {
            if (page.classList.contains('with-margin')) {
                sideNotes[number - 1].animate([{ background: 'var(--band)' }, { background: 'transparent' }], 1500);
                return;
            }
            // 再點一次收起
            if (shownFor === button && pinned) return hidePop();
            showPop(button, html(), isVertical(), true);
        });
        // 滑鼠移上去也浮出來，移開就收
        button.addEventListener('pointerenter', event => {
            if (event.pointerType !== 'mouse' || page.classList.contains('with-margin') || pinned) return;
            showPop(button, html(), isVertical(), false);
        });
        button.addEventListener('pointerleave', () => { if (!pinned) leaving = setTimeout(hidePop, 200); });
        ref.append(button);
    });
    const list = document.createElement('section');
    list.className = 'endnotes';
    list.innerHTML = `<h2>註解</h2>${notes.map((html, i) => `<div><span class="note-number">${i + 1}</span>${html}</div>`).join('')}`;
    page.append(list, margin);

    const hasRoom = () => isVertical() ? page.clientHeight >= 480 && page.clientWidth >= 600 : page.clientWidth >= 800;

    // 每則邊注對齊正文裡的編號；太近就往後推，不互相蓋住
    function refresh() {
        const show = wantsMargin() && hasRoom();
        page.classList.toggle('with-margin', show);
        if (!show) return;
        hidePop();
        const edge = page.getBoundingClientRect();
        let used = isVertical() ? Infinity : 0;
        sideNotes.forEach((aside, i) => {
            const spot = refs.find(ref => Number(ref.dataset.note) === i + 1).getBoundingClientRect();
            if (isVertical()) {
                const right = Math.min(spot.right - edge.left + page.scrollLeft, used);
                aside.style.left = right - aside.offsetWidth + 'px';
                aside.style.top = '';
                used = right - aside.offsetWidth - 10;
            } else {
                const top = Math.max(spot.top - edge.top, used);
                aside.style.top = top + 'px';
                aside.style.left = '';
                used = top + aside.offsetHeight + 10;
            }
        });
    }
    const observer = new ResizeObserver(refresh);
    observer.observe(page);
    return { refresh, hasRoom };
}
