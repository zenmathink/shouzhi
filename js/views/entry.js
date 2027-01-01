import { D, S, sums } from '../store.js';
import { money, today, addDays, dayLabel, weekday, monthRange, evalExpr } from '../lib.js';
import { icon, toast, go as nav, coarse } from '../ui.js';
import { rowHTML, draftView, stampRow } from '../rows.js';
import { openEditor, editing, go as editorGo, pendingDraft } from '../editor.js';
import { openSync } from './sync.js';

let root, ledger, cur = today(), day = cur;

const host = {
    name: 'entry',
    update: renderLedger,
    saved(rec) {
        render();
        stampRow(ledger, rec.id);
        if (rec.d !== cur) toast(`已记到 ${dayLabel(rec.d)}`, { action: '查看', onAction: () => setDay(rec.d) });
    },
    rowEl: () => ledger.querySelector('.row.editing'),
};

export function mount(el) {
    root = el;
    root.innerHTML = `
<header class="hd">
    <label class="date-title">
        <span class="dt-main"></span><span class="dt-sub"></span>
        <input type="date" aria-label="选择日期">
    </label>
    <button class="icon-btn" type="button" data-act="prev" aria-label="前一天">${icon('left')}</button>
    <button class="icon-btn" type="button" data-act="next" aria-label="后一天">${icon('right')}</button>
    <button class="icon-btn sync-btn" type="button" data-act="sync" aria-label="面对面同步">${icon('sync')}<b class="badge" hidden></b></button>
</header>
<div class="scroll">
    <button class="month-strip" type="button" data-act="report"></button>
    <div class="ledger" id="day-ledger"></div>
    <p class="foot-hint">点一行可修改 · 左右滑动切换日期</p>
</div>
<button class="fab" type="button" data-act="add">${icon('plus')}<span>记一笔</span></button>`;
    ledger = root.querySelector('#day-ledger');

    root.addEventListener('click', (e) => {
        const date = e.target.closest('.date-title input');
        if (date && !coarse) {
            try {
                date.showPicker();
            } catch {}
        }
        const a = e.target.closest('[data-act]');
        if (a) return act(a.dataset.act);
        const row = e.target.closest('.row');
        if (!row) return;
        const step = +(e.target.closest('[data-step]')?.dataset.step ?? 2);
        if (editing()) {
            if (row.classList.contains('editing')) editorGo(step);
            return;
        }
        const v = S.recs.get(row.dataset.id);
        if (v) openEditor({ v, host, step });
    });
    root.querySelector('.date-title input').addEventListener('change', (e) => e.target.value && setDay(e.target.value));
    swipe(root.querySelector('.scroll'));

    document.addEventListener('visibilitychange', () => document.hidden || render());

    const dr = pendingDraft();
    if (dr && dr.view === 'entry' && (dr.id || dr.s || dr.expr)) {
        const v = dr.id ? S.recs.get(dr.id) : null;
        if (!dr.id || (v && !v.x)) setTimeout(() => openEditor({ v, host, date: dr.d, draft: dr }), 300);
    }
}

function act(a) {
    if (a === 'prev') setDay(addDays(cur, -1), 1);
    else if (a === 'next') setDay(addDays(cur, 1), -1);
    else if (a === 'add') {
        render();
        openEditor({ host, date: cur });
    } else if (a === 'sync') openSync();
    else if (a === 'report') {
        const [y, m] = cur.split('-').map(Number);
        nav('report', { mode: 'm', y, m });
    }
}

export function setDay(d, dir = 0) {
    if (editing()) return;
    cur = d;
    day = today();
    render();
    if (dir) {
        ledger.classList.remove('slide-l', 'slide-r');
        ledger.offsetWidth;
        ledger.classList.add(dir > 0 ? 'slide-r' : 'slide-l');
    }
}

function swipe(el) {
    let x0 = 0, y0 = 0, on = false;
    el.addEventListener('touchstart', (e) => {
        on = e.touches.length === 1 && !editing();
        x0 = e.touches[0].clientX;
        y0 = e.touches[0].clientY;
    }, { passive: true });
    el.addEventListener('touchend', (e) => {
        if (!on) return;
        on = false;
        const dx = e.changedTouches[0].clientX - x0;
        const dy = e.changedTouches[0].clientY - y0;
        if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.8) act(dx > 0 ? 'prev' : 'next');
    }, { passive: true });
}

export function show() {
    render();
}

export function render() {
    if (!root) return;
    const t = today();
    const E = editing();
    // A phone keeps the page alive for days: on a new day go back to today, unless an entry is in progress.
    if (t !== day && !(E && (E.id || E.s || E.expr))) {
        cur = day = t;
        if (E) {
            E.d = t;
            editorGo(E.step);
        }
    }
    const [y, m, d] = cur.split('-').map(Number);
    root.querySelector('.dt-main').textContent = `${m}月${d}日`;
    root.querySelector('.dt-sub').textContent = `${y === +t.slice(0, 4) ? '' : `${y}年 · `}${weekday(cur)}${cur === t ? ' · 今天' : cur === addDays(t, -1) ? ' · 昨天' : ''}`;
    root.querySelector('.date-title input').value = cur;
    const badge = root.querySelector('.badge');
    const peers = Object.keys(S.st.peers).length;
    badge.hidden = !(peers && D.unsynced);
    badge.textContent = D.unsynced > 99 ? '99+' : D.unsynced;

    const ms = sums(...monthRange(y, m));
    root.querySelector('.month-strip').innerHTML =
        `<span>${m}月</span><span>支出 <b class="num">${money(ms.exp)}</b></span>${ms.inc ? `<span>收入 <b class="num inc">${money(ms.inc)}</b></span>` : ''}${icon('right', 'chev')}`;
    renderLedger();
}

function renderLedger() {
    if (!ledger) return;
    const E = editing();
    const mine = E && E.host === host;
    const list = D.byDate.get(cur) || [];
    let inc = 0, exp = 0;
    const add = (v) => {
        if (D.subById.get(v.s)?.ty === 'i') inc += v.m;
        else exp += v.m;
    };
    const rows = list.map((v) => {
        if (mine && E.id === v.id) {
            const dv = draftView(E);
            add(dv);
            return rowHTML(dv, { edit: true, step: E.step, expr: E.expr });
        }
        add(v);
        return rowHTML(v);
    });
    if (mine && E.mode === 'new') {
        const dv = draftView(E);
        if (dv.s) add(dv);
        else exp += evalExpr(E.expr);
        rows.push(rowHTML(dv, { edit: true, step: E.step, expr: E.expr }));
    }
    const tot = [
        inc ? `<span class="inc">收入 <b>${money(inc, true)}</b></span>` : '',
        exp || !inc ? `<span>支出 <b>${money(exp)}</b></span>` : '',
    ].join('');
    ledger.innerHTML = `
<div class="lg-head"><span>科目</span><span>辅助核算</span><span>金额</span></div>
${rows.join('') || `<div class="empty-lines"><i></i><i><span>${cur === today() ? '今天还没有记账' : '这一天没有记账'}</span></i><i></i></div>`}
<div class="lg-foot"><span>合计</span><span class="tot">${tot}</span></div>`;
}