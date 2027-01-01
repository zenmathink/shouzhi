import { D } from '../store.js';
import { esc, money, today, dayLabel, weekday, monthRange, yearRange, csvCell } from '../lib.js';
import { icon, sheet, shareFile, toast } from '../ui.js';
import { rowHTML, draftView, stampRow } from '../rows.js';
import { openEditor, editing, go as editorGo } from '../editor.js';

const PAGE = 150;
const PERIODS = [['m', '本月'], ['pm', '上月'], ['y', '今年'], ['all', '全部'], ['r', '自定义']];
const fresh = () => ({ p: 'm', from: '', to: '', q: '', subs: new Set(), devs: new Set(), ty: '', aux: null });
let F = fresh();
let root, groups, results = [], shown = PAGE, io, timer;

const host = {
    name: 'list',
    update() {
        const E = editing();
        if (!E) return renderGroups();
        const row = groups.querySelector(`.row[data-id="${CSS.escape(E.id)}"]`);
        if (row) row.outerHTML = rowHTML(draftView(E), { edit: true, step: E.step, showNo: true, expr: E.expr });
    },
    saved(rec) {
        render(true);
        stampRow(groups, rec.id);
    },
    rowEl: () => groups.querySelector('.row.editing'),
};

export function mount(el) {
    root = el;
    root.innerHTML = `
<header class="hd"><h1>凭证</h1>
    <button class="icon-btn" type="button" data-act="csv" aria-label="导出 CSV">${icon('table')}</button>
</header>
<div class="scroll">
    <div class="tools">
        <div class="period">${PERIODS.map(([k, t]) => `<button class="chip" type="button" data-p="${k}">${t}</button>`).join('')}</div>
        <div class="search-row">
            <label class="search">${icon('search')}<input type="search" placeholder="搜索科目、辅助核算、备注、编号" enterkeyhint="search" autocomplete="off"></label>
            <button class="icon-btn filter-btn" type="button" data-act="filter" aria-label="筛选">${icon('filter')}<b class="badge" hidden></b></button>
        </div>
        <div class="active-filters"></div>
    </div>
    <div class="sum-line"></div>
    <div class="groups"></div>
</div>`;
    groups = root.querySelector('.groups');
    io = new IntersectionObserver((es) => {
        if (es.some((e) => e.isIntersecting) && results.length > shown) {
            shown += PAGE;
            renderGroups();
        }
    }, { rootMargin: '600px' });

    root.addEventListener('click', (e) => {
        const t = e.target.closest('[data-p], [data-act], [data-rm]');
        if (t?.dataset.p) {
            if (t.dataset.p === 'r') return openFilter();
            F.p = t.dataset.p;
            return render();
        }
        if (t?.dataset.act === 'filter') return openFilter();
        if (t?.dataset.act === 'csv') return exportCSV();
        if (t?.dataset.rm) return removeFilter(t.dataset.rm);
        const row = e.target.closest('.row');
        if (!row) return;
        const step = +(e.target.closest('[data-step]')?.dataset.step ?? 2);
        if (editing()) {
            if (row.classList.contains('editing')) editorGo(step);
            return;
        }
        const v = D.vouchers.find((x) => x.id === row.dataset.id);
        if (v) openEditor({ v, host, step });
    });
    root.querySelector('.search input').addEventListener('input', (e) => {
        clearTimeout(timer);
        timer = setTimeout(() => {
            F.q = e.target.value;
            render();
        }, 160);
    });
}

export function show(arg) {
    if (arg) {
        F = { ...fresh(), ...arg, subs: new Set(arg.subs || []), devs: new Set(arg.devs || []) };
        root.querySelector('.search input').value = F.q;
        root.querySelector('.scroll').scrollTop = 0;
    }
    render();
}

function range() {
    const n = new Date();
    const y = n.getFullYear();
    const m = n.getMonth() + 1;
    if (F.p === 'm') return monthRange(y, m);
    if (F.p === 'pm') return m > 1 ? monthRange(y, m - 1) : monthRange(y - 1, 12);
    if (F.p === 'y') return yearRange(y);
    if (F.p === 'r') return [F.from || '0000-01-01', F.to || '9999-12-31'].sort();
    return ['0000-01-01', '9999-12-31'];
}

function query() {
    const [from, to] = range();
    const q = F.q.trim().toLowerCase();
    const no = /^([a-z]{0,3})-?(\d+)$/i.exec(q);
    const cents = /^\d+(\.\d{1,2})?$/.test(q) ? Math.round(parseFloat(q) * 100) : null;
    const code = (id) => D.devById.get(id)?.cd; // same code = same person, also after changing phones
    const who = new Set([...F.devs].map(code));
    return D.vouchers.filter((v) => {
        if (v.d < from || v.d > to) return false;
        if (F.subs.size && !F.subs.has(v.s)) return false;
        if (who.size && !who.has(code(v.u))) return false;
        if (F.ty && (D.subById.get(v.s)?.ty || 'o') !== F.ty) return false;
        if (F.aux !== null && v.a !== F.aux) return false;
        if (!q) return true;
        if (`${D.subById.get(v.s)?.nm || ''}\n${v.a}\n${v.r}`.toLowerCase().includes(q)) return true;
        if (Math.abs(v.m) === cents) return true;
        const vn = /^(.+)-(\d+)$/.exec(v.n || '');
        return !!(no && vn && +vn[2] === +no[2] && (!no[1] || vn[1].toLowerCase() === no[1]));
    });
}

export function render(keep = false) {
    if (!root) return;
    results = query();
    if (!keep) shown = PAGE;
    for (const b of root.querySelectorAll('.period .chip')) b.classList.toggle('on', b.dataset.p === F.p);
    const chips = [];
    if (F.p === 'r') chips.push(['r', rangeLabel(F.from, F.to)]);
    if (F.ty) chips.push(['ty', F.ty === 'i' ? '只看收入' : '只看支出']);
    for (const id of F.subs) chips.push([`s:${id}`, D.subById.get(id)?.nm || '科目']);
    if (F.aux !== null) chips.push(['aux', `辅助核算：${F.aux || '未填'}`]);
    for (const id of F.devs) chips.push([`d:${id}`, D.devById.get(id)?.nm || '记账人']);
    root.querySelector('.active-filters').innerHTML = chips
        .map(([k, t]) => `<button class="fchip" type="button" data-rm="${esc(k)}">${esc(t)}${icon('x')}</button>`).join('');
    const n = F.subs.size + F.devs.size + (F.ty ? 1 : 0) + (F.aux !== null ? 1 : 0);
    const badge = root.querySelector('.filter-btn .badge');
    badge.hidden = !n;
    badge.textContent = n;

    let inc = 0, exp = 0;
    for (const v of results) {
        if (D.subById.get(v.s)?.ty === 'i') inc += v.m;
        else exp += v.m;
    }
    root.querySelector('.sum-line').innerHTML = `<span>共 <b>${results.length}</b> 笔</span><span>支出 <b class="num">${money(exp)}</b></span>${inc ? `<span>收入 <b class="num inc">${money(inc, true)}</b></span>` : ''}`;
    renderGroups();
}

function renderGroups() {
    if (!groups) return;
    const E = editing();
    const days = new Map();
    for (const v of results) {
        const t = days.get(v.d) || { inc: 0, exp: 0 };
        t[D.subById.get(v.s)?.ty === 'i' ? 'inc' : 'exp'] += v.m;
        days.set(v.d, t);
    }
    let html = '';
    let day = '';
    let rows = [];
    const flush = () => {
        if (!day) return;
        const t = days.get(day);
        const sum = [t.exp ? `支出 ${money(t.exp)}` : '', t.inc ? `收入 ${money(t.inc, true)}` : ''].filter(Boolean).join(' · ');
        html += `<section class="day"><h4 class="day-head"><span>${dayLabel(day)} <small>${weekday(day)}</small></span><span class="num">${sum}</span></h4><div class="ledger">${rows.join('')}</div></section>`;
    };
    for (const v of results.slice(0, shown)) {
        if (v.d !== day) {
            flush();
            day = v.d;
            rows = [];
        }
        const own = E && E.host === host && E.id === v.id;
        rows.push(own ? rowHTML(draftView(E), { edit: true, step: E.step, showNo: true, expr: E.expr }) : rowHTML(v, { showNo: true }));
    }
    flush();
    if (results.length > shown) html += `<div class="more" data-more>还有 ${results.length - shown} 笔…</div>`;
    groups.innerHTML = html || `<div class="empty">${icon('receipt')}<p>${F.q || chipsActive() ? '没有符合条件的凭证' : '这段时间还没有凭证'}</p></div>`;
    io.disconnect();
    const more = groups.querySelector('[data-more]');
    if (more) io.observe(more);
}

function rangeLabel(from, to) {
    const [y, m] = (from || '').split('-').map(Number);
    if (y && `${from}|${to}` === yearRange(y).join('|')) return `${y}年`;
    if (y && `${from}|${to}` === monthRange(y, m).join('|')) return `${y}年${m}月`;
    return `${from ? dayLabel(from, true) : '最早'} 至 ${to ? dayLabel(to, true) : '最新'}`;
}

const chipsActive = () => F.subs.size || F.devs.size || F.ty || F.aux !== null || F.p === 'r';

function removeFilter(k) {
    if (k === 'r') Object.assign(F, { p: 'm', from: '', to: '' });
    else if (k === 'ty') F.ty = '';
    else if (k === 'aux') F.aux = null;
    else if (k.startsWith('s:')) F.subs.delete(k.slice(2));
    else if (k.startsWith('d:')) F.devs.delete(k.slice(2));
    render();
}

const toggle = (set, v) => (set.has(v) ? set.delete(v) : set.add(v));

function openFilter() {
    const el = sheet(
        `<div class="sheet-head"><h3>筛选</h3><button class="link" type="button" data-reset>重置</button></div>
        <div class="sheet-body scroll"></div>
        <div class="sheet-foot"><button class="btn primary block" type="button" data-close></button></div>`,
        { onClose: () => render() },
    );
    const body = el.querySelector('.sheet-body');
    const count = () => (el.querySelector('[data-close]').textContent = `查看 ${query().length} 笔`);
    const draw = () => {
        const subs = (ty) => D.subjects.filter((s) => s.ty === ty)
            .map((s) => `<button type="button" class="chip${F.subs.has(s.id) ? ' on' : ''}" data-fsub="${esc(s.id)}">${esc(s.nm)}</button>`).join('');
        body.innerHTML = `
<div class="f-sec"><h5>收支</h5><div class="seg">${[['', '全部'], ['o', '支出'], ['i', '收入']]
        .map(([k, t]) => `<button type="button" data-fty="${k}" class="${F.ty === k ? 'on' : ''}">${t}</button>`).join('')}</div></div>
<div class="f-sec"><h5>日期范围</h5><div class="range">
    <input type="date" class="input" data-from value="${F.p === 'r' ? F.from : ''}" aria-label="开始日期"><span>至</span>
    <input type="date" class="input" data-to value="${F.p === 'r' ? F.to : ''}" aria-label="结束日期"></div></div>
${D.devices.length > 1 ? `<div class="f-sec"><h5>记账人</h5><div class="chips">${D.devices
        .map((d) => `<button type="button" class="chip${F.devs.has(d.id) ? ' on' : ''}" data-fdev="${esc(d.id)}">${esc(d.nm)}</button>`).join('')}</div></div>` : ''}
<div class="f-sec"><h5>支出科目</h5><div class="chips">${subs('o')}</div></div>
<div class="f-sec"><h5>收入科目</h5><div class="chips">${subs('i')}</div></div>`;
        count();
    };
    draw();
    el.addEventListener('click', (e) => {
        const t = e.target.closest('[data-fty], [data-fdev], [data-fsub], [data-reset]');
        if (!t) return;
        const ds = t.dataset;
        if (ds.reset !== undefined) F = { ...fresh(), q: F.q };
        else if (ds.fty !== undefined) F.ty = ds.fty;
        else if (ds.fdev) toggle(F.devs, ds.fdev);
        else if (ds.fsub) toggle(F.subs, ds.fsub);
        draw();
    });
    el.addEventListener('change', (e) => {
        const t = e.target;
        if (!t.matches('[data-from], [data-to]')) return;
        if (F.p !== 'r') Object.assign(F, { p: 'r', from: '', to: '' });
        F[t.matches('[data-from]') ? 'from' : 'to'] = t.value;
        if (!F.from && !F.to) F.p = 'm';
        count();
    });
}

function exportCSV() {
    if (!results.length) return toast('没有可导出的凭证');
    const lines = [['编号', '日期', '收支', '科目', '辅助核算', '金额', '备注', '记账人']];
    for (const v of results) {
        const s = D.subById.get(v.s);
        lines.push([v.n, v.d, s?.ty === 'i' ? '收入' : '支出', s?.nm || '', v.a, (v.m / 100).toFixed(2), v.r, D.devById.get(v.u)?.nm || '']);
    }
    const text = '\uFEFF' + lines.map((l) => l.map(csvCell).join(',')).join('\r\n');
    shareFile(`收支凭证-${today()}.csv`, text, 'text/csv');
}
