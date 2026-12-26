// 今天節日：照「節日.md」列的日子，看讀者今天是不是其中一天。日子以讀者自己的時間為準
// 一行一個：「- 日期 名稱：慶祝內容」，內容可以不寫
//   國曆      12-25
//   農曆      農曆8-15、農曆除夕
//   節氣      清明、冬至
//   第幾個星期幾  5月第2個星期日
// 另外「- 沒有生日：甲、乙」是不知道生日的人，沒有節日的日子抽一個出來

// 農曆對照表（2020 到 2050 年）。2025 到 2030 年的春節、端午、中秋等日期核對過，和公布的一致。
// 每年一個數：最低 4 位是閏幾月（0 是沒有），往上 12 位是一到十二月大（30 天）或小（29 天），最高位是閏月的大小
const LUNAR = [0x07954, 0x06aa0, 0x0ad50, 0x05b52, 0x04b60, 0x0a6e6, 0x0a4e0, 0x0d260, 0x0ea65, 0x0d530, 0x05aa0, 0x076a3, 0x096d0, 0x04afb, 0x04ad0, 0x0a4d0,
    0x1d0b6, 0x0d250, 0x0d520, 0x0dd45, 0x0b5a0, 0x056d0, 0x055b2, 0x049b0, 0x0a577, 0x0a4b0, 0x0aa50, 0x1b255, 0x06d20, 0x0ada0, 0x14b63];
const FIRST_YEAR = 2020;
const NEW_YEAR_2020 = Date.UTC(2020, 0, 25); // 2020 年春節
const DAY = 864e5;

// 國曆的某一天是農曆幾月幾日；last 是不是那個月的最後一天（十二月的最後一天就是除夕）
export function lunarDate(date) {
    let days = Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - NEW_YEAR_2020) / DAY);
    if (days < 0) return null;
    for (const info of LUNAR) {
        const leap = info & 15;
        for (let month = 1; month <= 12; month++) {
            for (const isLeap of month === leap ? [false, true] : [false]) {
                const length = (isLeap ? info & 0x10000 : info & (0x10000 >> month)) ? 30 : 29;
                if (days < length) return { month, day: days + 1, isLeap, last: days === length - 1 };
                days -= length;
            }
        }
    }
    return null; // 超出對照表的年份
}

// 清明和冬至是國曆幾號（二十一世紀的算法，以臺灣時間為準）
const termDay = (year, base) => Math.floor((year % 100) * 0.2422 + base) - Math.floor((year % 100) / 4);
const TERMS = { 清明: year => [4, termDay(year, 4.81)], 冬至: year => [12, termDay(year, 21.94) - (year === 2021 ? 1 : 0)] };
const WEEKDAYS = '日一二三四五六';

function isToday(when, date) {
    const month = date.getMonth() + 1;
    const day = date.getDate();
    let parts;
    if ((parts = when.match(/^(\d{1,2})[-/](\d{1,2})$/))) return month === Number(parts[1]) && day === Number(parts[2]);
    if (when === '農曆除夕') {
        const lunar = lunarDate(date);
        return Boolean(lunar) && lunar.month === 12 && !lunar.isLeap && lunar.last;
    }
    if ((parts = when.match(/^農曆(\d{1,2})[-/](\d{1,2})$/))) {
        const lunar = lunarDate(date);
        return Boolean(lunar) && !lunar.isLeap && lunar.month === Number(parts[1]) && lunar.day === Number(parts[2]);
    }
    if (TERMS[when]) {
        const [termMonth, termDate] = TERMS[when](date.getFullYear());
        return month === termMonth && day === termDate;
    }
    if ((parts = when.match(/^(\d{1,2})月第(\d)個星期([日一二三四五六])$/))) {
        return month === Number(parts[1]) && date.getDay() === WEEKDAYS.indexOf(parts[3]) && Math.ceil(day / 7) === Number(parts[2]);
    }
    return false;
}

// 「- 沒有生日：甲、乙、丙」列的是不知道生日的人。今天沒有節日時抽一個出來；同一天抽到同一個，隔天再換
export function noBirthdayToday(lines, date = new Date()) {
    const names = lines.flatMap(line => (line.match(/^沒有生日\s*[：:]\s*(.+)$/) || ['', ''])[1].split(/[、，,]/)).map(name => name.trim()).filter(Boolean);
    if (!names.length) return '';
    const days = Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY);
    return names[(days * 7919) % names.length]; // 乘一個大質數，才不會只是照順序輪
}

// lines 是節日.md 裡每一行「- 」後面的字。傳回今天的節日：[{ name, words }]
export function festivalsOn(lines, date = new Date()) {
    return lines.map(line => {
        if (/^沒有生日\s*[：:]/.test(line)) return null;
        const [, when, rest = ''] = line.match(/^(\S+)\s+(.+)$/) || [];
        if (!when || !isToday(when, date)) return null;
        const cut = rest.search(/[：:]/);
        return cut < 0 ? { name: rest.trim(), words: '' } : { name: rest.slice(0, cut).trim(), words: rest.slice(cut + 1).trim() };
    }).filter(festival => festival?.name);
}
