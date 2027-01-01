import { D, sums } from '../store.js';
import { esc, money, short, today, monthRange, yearRange, dayLabel } from '../lib.js';
import { icon, sheet, back, go as nav, countUp } from '../ui.js';
import { setDay } from './entry.js';

let now = new Date();
const R = { mode: 'm', y: now.getFullYear(), m: now.getMonth() + 1, from: '', to: '', ty: 'o' };
let root, last = null;

export function mount(el) {
    root = el;
    root.innerHTML = `
<header class="hd"><h1>报表</h1>
    <div class="seg" role="tablist">${[['m', '月'], ['y', '年'], ['r', '区间']].map(([k, t]) => `<button type="button" data-mode="${k}">${t}</button>`).join('')}</div>
</header>
<div class="scroll">
    <div class="period-nav"></div>
    <section class="card ov"></section>
    <section class="card subj"></section>
</div>`;
    root.addEventListener('click', (e) => {
        const t = e.target.closest('[data-mode], [data-nav], [data-ty], [data-sid], [data-day], [data-month]');
        if (!t) return;
        const ds = t.dataset;
        if (ds.mode) {
            R.mode = ds.mode;
            if (R.mode === 'r' && !R.from) [R.from, R.to] = monthRange(R.y, R.m);
        } else if (ds.nav) step(+ds.nav);
        else if (ds.ty) R.ty = ds.ty;
        else if (ds.sid) return drill(ds.sid);
        else if (ds.day) {
            setDay(ds.day);
            return nav('entry');
        } else if (ds.month) Object.assign(R, { mode: 'm', m: +ds.month });
        render();
    });
    root.addEventListener('change', (e) => {
        if (!e.target.matches('.range input')) return;
        R[e.target.dataset.k] = e.target.value;
        render();
    });
}

export function show(arg) {
    const t = new Date();
    if (R.y === now.getFullYear() && R.m === now.getMonth() + 1) Object.assign(R, { y: t.getFullYear(), m: t.getMonth() + 1 });
    now = t;
    Object.assign(R, arg);
    render();
}

function step(dir) {
    if (R.mode === 'y') R.y += dir;
    else {
        R.m += dir;
        if (R.m < 1) [R.y, R.m] = [R.y - 1, 12];
        if (R.m > 12) [R.y, R.m] = [R.y + 1, 1];
    }
}

function period() {
    if (R.mode === 'm') return monthRange(R.y, R.m);
    if (R.mode === 'y') return yearRange(R.y);
    return [R.from || '0000-01-01', R.to || today()].sort();
}

function title() {
    if (R.mode === 'm') return `${R.y}年${R.m}月`;
    if (R.mode === 'y') return `${R.y}年`;
    return `${R.from ? dayLabel(R.from, true) : ''} 至 ${R.to ? dayLabel(R.to, true) : ''}`;
}

export function render() {
    if (!root) return;
    for (const b of root.querySelectorAll('[data-mode]')) b.classList.toggle('on', b.dataset.mode === R.mode);
    const box = root.querySelector('.period-nav');
    if (R.mode !== 'r') {
        box.innerHTML = `<button class="icon-btn" type="button" data-nav="-1" aria-label="上一期">${icon('left')}</button><b class="pt">${title()}</b><button class="icon-btn" type="button" data-nav="1" aria-label="下一期">${icon('right')}</button>`;
    } else if (!box.querySelector('.range')) {
        // Built once: replacing the inputs would close the iOS date picker while it is still in use.
        box.innerHTML = `<div class="range"><input type="date" class="input" data-k="from" value="${R.from}" aria-label="开始日期"><span>至</span><input type="date" class="input" data-k="to" value="${R.to}" aria-label="结束日期"></div>`;
    }
    const [from, to] = period();
    const s = sums(from, to);
    renderOverview(s, from, to);
    renderSubjects(s);
}

function renderOverview(s, from, to) {
    const bal = s.inc - s.exp;
    const ratio = s.inc ? Math.round((s.exp / s.inc) * 1000) / 10 : 0;
    const el = root.querySelector('.ov');
    el.innerHTML = `
<div class="ov-k">结余</div>
<div class="ov-big num"></div>
<div class="ov-cols">
    <div><span>收入</span><b class="num inc">${money(s.inc)}</b></div>
    <div><span>支出</span><b class="num">${money(s.exp)}</b></div>
    <div><span>笔数</span><b class="num">${s.n}</b></div>
</div>
${s.inc ? `<div class="ratio" title="支出占收入"><i style="width:${Math.min(100, ratio)}%"></i></div><p class="cap">支出占收入 ${ratio}%</p>` : ''}
${chart(s, from, to)}`;
    const big = el.querySelector('.ov-big');
    const key = `${from}|${to}|${bal}`;
    if (last !== key) countUp(big, bal, (v) => money(v, true));
    else big.textContent = money(bal, true);
    last = key;
}

function chart(s, from, to) {
    if (R.mode === 'y') {
        const months = Array.from({ length: 12 }, () => ({ inc: 0, exp: 0 }));
        for (const [d, v] of s.byDay) {
            const m = +d.slice(5, 7) - 1;
            months[m].inc += v.inc;
            months[m].exp += v.exp;
        }
        const max = Math.max(1, ...months.map((x) => Math.max(x.inc, x.exp)));
        const cur = now.getFullYear() === R.y ? now.getMonth() : -1;
        return `<div class="chart-k"><span>每月收支</span><span class="legend"><i class="inc"></i>收入<i></i>支出</span></div>
<div class="chart">${months.map((x, i) => `<button type="button" class="bar${i === cur ? ' now' : ''}" data-month="${i + 1}" aria-label="${i + 1}月 收入 ${money(x.inc)} 支出 ${money(x.exp)}"><i class="inc" style="--h:${x.inc / max}"></i><i style="--h:${x.exp / max}"></i></button>`).join('')}</div>
<div class="axis">${months.map((_, i) => `<span>${i + 1}</span>`).join('')}</div>`;
    }
    if (R.mode !== 'm') return '';
    const days = +to.slice(8, 10);
    const t = today();
    const vals = Array.from({ length: days }, (_, i) => s.byDay.get(`${from.slice(0, 8)}${String(i + 1).padStart(2, '0')}`)?.exp || 0);
    const max = Math.max(1, ...vals);
    const top = vals.indexOf(Math.max(...vals));
    return `<div class="chart-k"><span>每日支出</span>${vals[top] ? `<span>最多 ${dayLabel(`${from.slice(0, 8)}${String(top + 1).padStart(2, '0')}`)} · ${short(vals[top])}</span>` : ''}</div>
<div class="chart days">${vals.map((v, i) => {
        const d = `${from.slice(0, 8)}${String(i + 1).padStart(2, '0')}`;
        return `<button type="button" class="bar${d === t ? ' now' : ''}${v ? '' : ' zero'}" data-day="${d}" aria-label="${dayLabel(d)} 支出 ${money(v)}"><i style="--h:${v / max}"></i></button>`;
    }).join('')}</div>
<div class="axis">${vals.map((_, i) => `<span>${[0, 9, 19].includes(i) || i === days - 1 ? i + 1 : ''}</span>`).join('')}</div>`;
}

function renderSubjects(s) {
    const list = [...s.bySub].filter(([, x]) => x.ty === R.ty).sort((a, b) => b[1].sum - a[1].sum);
    const total = list.reduce((n, [, x]) => n + x.sum, 0);
    const max = Math.max(1, ...list.map(([, x]) => Math.abs(x.sum)));
    root.querySelector('.subj').className = `card subj${R.ty === 'i' ? ' inc' : ''}`;
    root.querySelector('.subj').style.setProperty('--aw', amtWidth(list));
    root.querySelector('.subj').innerHTML = `
<div class="card-head"><h3>科目汇总</h3>
    <div class="seg">${[['o', '支出'], ['i', '收入']].map(([k, t]) => `<button type="button" data-ty="${k}" class="${R.ty === k ? 'on' : ''}">${t}</button>`).join('')}</div>
</div>
${list.map(([sid, x]) => `
<button type="button" class="srow" data-sid="${esc(sid)}">
    <span class="s-name">${esc(D.subById.get(sid)?.nm || '（已删除科目）')}<small>${x.n} 笔</small></span>
    <span class="s-amt num">${money(x.sum)}</span>
    <span class="s-bar"><i style="width:${(Math.abs(x.sum) / max) * 100}%"></i></span>
    <span class="s-pct num">${total ? ((x.sum / total) * 100).toFixed(1) : '0.0'}%</span>
</button>`).join('') || `<p class="empty-note">这段时间没有${R.ty === 'i' ? '收入' : '支出'}</p>`}
${list.length ? `<div class="s-total"><span>合计</span><b class="num">${money(total)}</b></div>` : ''}`;
}

const amtWidth = (list) => `${Math.max(0, ...list.map(([, x]) => money(x.sum).length))}ch`;

function drill(sid) {
    const [from, to] = period();
    const sub = D.subById.get(sid);
    const map = new Map();
    let total = 0;
    let n = 0;
    for (const v of D.vouchers) {
        if (v.d < from) break;
        if (v.d > to || v.s !== sid) continue;
        const x = map.get(v.a) || { sum: 0, n: 0 };
        x.sum += v.m;
        x.n++;
        map.set(v.a, x);
        total += v.m;
        n++;
    }
    const list = [...map].sort((a, b) => b[1].sum - a[1].sum);
    const max = Math.max(1, ...list.map(([, x]) => Math.abs(x.sum)));
    const el = sheet(`
<div class="sheet-head col"><h3>${esc(sub?.nm || '科目')}</h3><p>${esc(title())} · ${money(total)} · ${n} 笔</p></div>
<div class="sheet-body scroll subj${sub?.ty === 'i' ? ' inc' : ''}" style="--aw:${amtWidth(list)}">
${list.map(([a, x]) => `
<button type="button" class="srow" data-aux="${esc(a)}">
    <span class="s-name">${a ? esc(a) : '<i>（未填辅助核算）</i>'}<small>${x.n} 笔</small></span>
    <span class="s-amt num">${money(x.sum)}</span>
    <span class="s-bar"><i style="width:${(Math.abs(x.sum) / max) * 100}%"></i></span>
    <span class="s-pct num">${total ? ((x.sum / total) * 100).toFixed(1) : '0.0'}%</span>
</button>`).join('')}
</div>
<div class="sheet-foot"><button class="btn block" type="button" data-all>查看全部 ${n} 笔凭证 ${icon('right')}</button></div>`);
    el.addEventListener('click', (e) => {
        const t = e.target.closest('[data-aux], [data-all]');
        if (!t) return;
        const filter = { p: 'r', from, to, subs: [sid], aux: t.dataset.aux ?? null };
        back();
        setTimeout(() => nav('list', filter), 60);
    });
}
