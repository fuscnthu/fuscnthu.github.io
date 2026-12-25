// 註解：螢幕夠寬時做成邊注（橫排在書頁外側，直排在上方像眉批），放不下時點編號就地展開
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

export function createNotes(notes, page, isVertical) {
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
    refs.forEach((ref, i) => {
        const number = Number(ref.dataset.note);
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = number;
        button.setAttribute('aria-label', `註解 ${number}`);
        button.addEventListener('click', () => {
            if (page.classList.contains('with-margin')) {
                sideNotes[number - 1].animate([{ background: 'var(--band)' }, { background: 'transparent' }], 1500);
                return;
            }
            const id = `inline-note-${i}`;
            const shown = document.getElementById(id);
            button.setAttribute('aria-expanded', String(!shown));
            if (shown) return shown.remove();
            const box = document.createElement('div');
            const close = document.createElement('button');
            close.type = 'button';
            close.className = 'fold-icon';
            close.innerHTML = FOLD_ICON;
            close.title = '收合註解';
            close.setAttribute('aria-label', `收合註解 ${number}`);
            close.addEventListener('click', () => { button.click(); button.focus(); });
            box.className = 'inline-note';
            box.id = id;
            box.innerHTML = `<div><span class="note-number">${number}</span>${notes[number - 1]}</div>`;
            box.append(close);
            [...page.children].find(child => child.contains(ref)).after(box);
        });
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
        page.querySelectorAll('.inline-note').forEach(box => box.remove());
        refs.forEach(ref => ref.firstChild.removeAttribute('aria-expanded'));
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
