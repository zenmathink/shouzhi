// Pure helpers shared by the store and the views (no DOM access).

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function rid(n = 6) {
    const a = crypto.getRandomValues(new Uint8Array(n));
    let s = '';
    for (const b of a) s += (b % 36).toString(36);
    return s;
}

export function money(c, sign = false) {
    const a = Math.abs(c);
    const int = String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+$)/g, ',');
    return (c < 0 ? '−' : sign && c > 0 ? '+' : '') + int + '.' + String(a % 100).padStart(2, '0');
}

export function short(c) {
    const y = Math.abs(c) / 100;
    const s = y >= 1e4 ? (y / 1e4).toFixed(y >= 1e5 ? 0 : 1).replace(/\.0$/, '') + '万' : String(Math.round(y));
    return (c < 0 ? '−' : '') + s;
}

export function evalExpr(e) {
    const terms = String(e).match(/[+-]?[^+-]+/g);
    if (!terms) return 0;
    let sum = 0;
    for (const t of terms) {
        const neg = t[0] === '-';
        const [i, f = ''] = t.replace(/^[+-]/, '').split('.');
        sum += (neg ? -1 : 1) * (Number(i || 0) * 100 + Number((f + '00').slice(0, 2)));
    }
    return sum;
}

export function exprOf(c) {
    if (!c) return '';
    const a = Math.abs(c);
    const f = a % 100;
    return (c < 0 ? '-' : '') + Math.floor(a / 100) + (f ? '.' + String(f).padStart(2, '0').replace(/0$/, '') : '');
}

const pad = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => iso(new Date());
export function parseDate(s) {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d);
}
export function addDays(s, n) {
    const d = parseDate(s);
    d.setDate(d.getDate() + n);
    return iso(d);
}
export const weekday = (s) => '周' + '日一二三四五六'[parseDate(s).getDay()];
export function dayLabel(s, forceYear = false) {
    const [y, m, d] = s.split('-').map(Number);
    return (forceYear || y !== new Date().getFullYear() ? `${y}年` : '') + `${m}月${d}日`;
}
export const monthRange = (y, m) => [`${y}-${pad(m)}-01`, iso(new Date(y, m, 0))];
export const yearRange = (y) => [`${y}-01-01`, `${y}-12-31`];

export function ago(t) {
    if (!t) return '从未';
    const s = (Date.now() - t) / 1000;
    if (s < 60) return '刚刚';
    if (s < 3600) return `${Math.floor(s / 60)} 分钟前`;
    if (s < 86400) return `${Math.floor(s / 3600)} 小时前`;
    if (s < 86400 * 30) return `${Math.floor(s / 86400)} 天前`;
    return dayLabel(iso(new Date(t)), true);
}

export function platform() {
    const ua = navigator.userAgent;
    if (/iPhone/.test(ua)) return 'iPhone';
    if (/iPad|Macintosh/.test(ua) && navigator.maxTouchPoints > 1) return 'iPad';
    if (/Android/.test(ua)) return /Mobile/.test(ua) ? 'Android' : '安卓平板';
    if (/Mac/.test(ua)) return 'Mac';
    if (/Windows/.test(ua)) return 'Windows';
    return '浏览器';
}

export const csvCell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
