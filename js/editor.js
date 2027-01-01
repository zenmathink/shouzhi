import { D, saveVoucher, setDeleted, auxSuggest, memoSuggest, recentAmounts } from './store.js';
import { esc, money, evalExpr, exprOf, dayLabel, today } from './lib.js';
import { icon, layer, back, toast, buzz, coarse, drag } from './ui.js';

const DRAFT = 'shouzhi.draft';
const dock = document.getElementById('dock');
const KEYS = ['1', '2', '3', 'back', '4', '5', '6', '+', '7', '8', '9', '-', '.', '0']
    .map((k) => `<button type="button" class="key${'+-'.includes(k) ? ' op' : ''}" data-key="${k}"${k === 'back' ? ' aria-label="退格"' : ''}>${k === 'back' ? icon('del') : k === '-' ? '−' : k}</button>`)
    .join('');

let E = null;
let busy = false;
let hold = 0;

export const editing = () => E;

export function pendingDraft() {
    try {
        return JSON.parse(localStorage.getItem(DRAFT) || 'null');
    } catch {
        return null;
    }
}

export function openEditor({ v = null, date, host, step, draft = {} }) {
    if (E) return;
    E = {
        mode: v ? 'edit' : 'new',
        id: v?.id || null,
        orig: v,
        d: draft.d || v?.d || date,
        s: draft.s ?? v?.s ?? '',
        a: draft.a ?? v?.a ?? '',
        expr: draft.expr ?? (v ? exprOf(v.m) : ''),
        r: draft.r ?? v?.r ?? '',
        ty: D.subById.get(draft.s ?? v?.s)?.ty || draft.ty || 'o',
        step: step ?? draft.step ?? (v ? 2 : 0),
        host,
    };
    build();
    document.body.classList.add('editing');
    dock.hidden = false;
    dock.offsetHeight;
    dock.classList.add('open');
    layer(onPop);
    changed();
    reveal();
}

function finish() {
    const snap = E;
    E = null;
    dock.classList.remove('open', 'memo');
    document.body.classList.remove('editing');
    document.activeElement?.blur?.();
    localStorage.removeItem(DRAFT);
    setTimeout(() => {
        if (E) return;
        dock.hidden = true;
        dock.innerHTML = '';
    }, 460);
    return snap;
}

function onPop() {
    if (!E) return;
    const snap = finish();
    snap.host.update();
    const o = snap.orig;
    const m = evalExpr(snap.expr);
    const lost = o ? m !== o.m || ['d', 's', 'a', 'r'].some((k) => snap[k] !== o[k]) : snap.s && m;
    if (lost) {
        toast(o ? '修改没有保存' : '未保存的一笔已放弃', {
            action: '恢复',
            onAction: () => openEditor({ v: o, host: snap.host, date: snap.d, draft: snap }),
        });
    }
}

function changed() {
    if (!E) return;
    E.host.update();
    localStorage.setItem(DRAFT, JSON.stringify({
        id: E.id, d: E.d, s: E.s, a: E.a, expr: E.expr, r: E.r, ty: E.ty, step: E.step, view: E.host.name,
    }));
}

function build() {
    const edit = E.mode === 'edit';
    dock.innerHTML = `
<div class="dock-head drag">
    <div class="grip" aria-hidden="true"></div>
    <nav class="steps" role="tablist">${['科目', '辅助核算', '金额'].map((t, i) => `<button type="button" role="tab" data-go="${i}">${t}</button>`).join('')}</nav>
    <label class="date-chip">${icon('cal')}<span></span><input type="date" aria-label="凭证日期"></label>
    ${edit ? `<button class="icon-btn" type="button" data-act="del" aria-label="删除这笔">${icon('trash')}</button>` : ''}
    <button class="icon-btn" type="button" data-act="close" aria-label="关闭">${icon('x')}</button>
</div>
<div class="dock-body"><div class="panes">
    <section class="pane p0" aria-label="科目">
        <div class="seg">${[['o', '支出'], ['i', '收入']].map(([k, t]) => `<button type="button" data-ty="${k}">${t}</button>`).join('')}</div>
        <div class="sgrid"></div>
    </section>
    <section class="pane p1" aria-label="辅助核算">
        <input class="input" id="ed-aux" maxlength="30" placeholder="输入或选择辅助核算" autocomplete="off" enterkeyhint="next">
        <div class="chips sugg"></div>
        <button class="btn ghost next-btn" type="button" data-go="2"></button>
    </section>
    <section class="pane p2" aria-label="金额">
        <label class="memo-line">${icon('note')}<input id="ed-memo" maxlength="60" placeholder="备注（可选）" autocomplete="off" enterkeyhint="done"></label>
        <div class="chips sugg memo-sugg"></div>
        <div class="amount"><div class="chips recent"></div><div class="amt-box"><div class="amt-expr"></div><div class="amt-val"></div></div></div>
        <div class="keypad">${KEYS}${edit
        ? '<button type="button" class="key go wide" data-act="save">保存</button>'
        : '<button type="button" class="key alt" data-act="again">再记</button><button type="button" class="key go" data-act="save">完成</button>'}</div>
    </section>
</div></div>`;
    dock.querySelector('#ed-aux').value = E.a;
    dock.querySelector('#ed-memo').value = E.r;
    renderHead();
    renderSubjects();
    renderAux();
    renderAmount();
}

function renderHead() {
    dock.querySelectorAll('.steps button').forEach((b, i) => {
        b.classList.toggle('on', i === E.step);
        b.setAttribute('aria-selected', i === E.step);
    });
    const chip = dock.querySelector('.date-chip');
    chip.querySelector('span').textContent = E.d === today() ? '今天' : dayLabel(E.d);
    chip.querySelector('input').value = E.d;
    dock.querySelector('.panes').style.setProperty('--step', E.step);
}

function renderSubjects() {
    dock.querySelectorAll('.p0 .seg button').forEach((b) => b.classList.toggle('on', b.dataset.ty === E.ty));
    const list = D.subjects.filter((s) => s.ty === E.ty && !s.off);
    dock.querySelector('.sgrid').innerHTML =
        list.map((s) => `<button type="button" class="sbtn${s.id === E.s ? ' on' : ''}" data-sid="${esc(s.id)}">${esc(s.nm)}</button>`).join('') ||
        '<p class="note">没有可用的科目，请到「账本 › 科目管理」中添加。</p>';
}

function renderAux() {
    const q = E.a.toLowerCase();
    const all = E.s ? auxSuggest(E.s) : [];
    const list = (q ? all.filter((x) => x !== E.a && x.toLowerCase().includes(q)) : all).slice(0, 40);
    dock.querySelector('.p1 .sugg').innerHTML =
        list.map((x) => `<button type="button" class="chip" data-aux="${esc(x)}">${esc(x)}</button>`).join('') ||
        `<p class="note">${!E.s ? '先选一个科目' : E.a ? `点「下一步」使用「${esc(E.a)}」` : '这个科目还没有用过的辅助核算，直接输入即可'}</p>`;
    dock.querySelector('.next-btn').textContent = E.a ? '下一步' : '不填，下一步';
}

function renderAmount() {
    const m = evalExpr(E.expr);
    const hasOp = /.[+-]/.test(E.expr);
    dock.querySelector('.amt-expr').textContent = hasOp ? `${E.expr.replace(/(?!^)[+-]/g, (o) => ` ${o === '-' ? '−' : '+'} `)} =` : '';
    const val = dock.querySelector('.amt-val');
    val.textContent = money(m);
    val.classList.toggle('zero', !m);
    val.classList.toggle('inc', D.subById.get(E.s)?.ty === 'i' && m > 0);
    const recent = E.s ? recentAmounts(E.s, E.a).filter((x) => x !== m) : [];
    dock.querySelector('.recent').innerHTML = recent.map((x) => `<button type="button" class="chip" data-amt="${x}">${money(x)}</button>`).join('');
    const ok = !!E.s && m !== 0;
    dock.querySelectorAll('[data-act="save"], [data-act="again"]').forEach((b) => b.classList.toggle('dim', !ok));
}

function renderMemo() {
    const q = E.r.toLowerCase();
    const list = memoSuggest(E.s, E.a).filter((x) => x !== E.r && (!q || x.toLowerCase().includes(q))).slice(0, 24);
    dock.querySelector('.memo-sugg').innerHTML = list.map((x) => `<button type="button" class="chip" data-memo="${esc(x)}">${esc(x)}</button>`).join('');
}

export function go(i) {
    if (!E) return;
    E.step = i;
    renderHead();
    const aux = dock.querySelector('#ed-aux');
    if (i === 1) {
        renderAux();
        if (!coarse || !(E.s && auxSuggest(E.s).length)) aux.focus({ preventScroll: true });
    } else if (document.activeElement === aux) aux.blur();
    if (i === 2) renderAmount();
    changed();
    reveal();
}

function shake(el) {
    el.classList.remove('shake');
    el.offsetWidth;
    el.classList.add('shake');
}

function nudge(step) {
    go(step);
    shake(dock.querySelectorAll('.steps button')[step]);
    if (step === 2) shake(dock.querySelector('.amt-val'));
    buzz([12, 50, 12]);
}

function pickSubject(sid) {
    if (E.s !== sid && E.mode === 'new') {
        E.a = '';
        dock.querySelector('#ed-aux').value = '';
    }
    E.s = sid;
    E.ty = D.subById.get(sid)?.ty || E.ty;
    renderSubjects();
    buzz(6);
    go(1);
}

function press(k) {
    let e = E.expr;
    const at = Math.max(e.lastIndexOf('+'), e.lastIndexOf('-'));
    const last = at > 0 ? e.slice(at + 1) : e.replace(/^-/, '');
    if (k === 'back') e = e.slice(0, -1);
    else if (k === '+' || k === '-') {
        if (!e || e === '-') e = k === '-' ? '-' : '';
        else if (/[+-]$/.test(e)) e = e.slice(0, -1) + k;
        else e = e.replace(/\.$/, '') + k;
    } else if (k === '.') {
        if (!last.includes('.')) e += last ? '.' : '0.';
    } else {
        if (/\.\d\d$/.test(last) || last.replace('.', '').length >= 9 || e.length >= 40) return shake(dock.querySelector('.amt-val'));
        e = last === '0' ? e.slice(0, -1) + k : e + k;
    }
    E.expr = e;
    renderAmount();
    changed();
}

async function save(again) {
    if (busy || !E) return;
    const m = evalExpr(E.expr);
    if (!E.s) return nudge(0);
    if (!m) return nudge(2);
    busy = true;
    try {
        const rec = await saveVoucher({ id: E.id, d: E.d, s: E.s, a: E.a, m, r: E.r });
        buzz(14);
        const host = E.host;
        if (again && E.mode === 'new') {
            Object.assign(E, { s: '', a: '', expr: '', r: '', step: 0 });
            build();
            changed();
        } else {
            finish();
            back();
        }
        host.saved(rec);
        reveal();
    } catch (err) {
        toast(`保存失败：${err.message}`);
    } finally {
        busy = false;
    }
}

async function remove() {
    const snap = finish();
    back();
    await setDeleted(snap.id, true);
    toast('已删除 1 笔', { action: '撤销', onAction: () => setDeleted(snap.id, false) });
}

function reveal() {
    requestAnimationFrame(() => {
        const row = E?.host.rowEl();
        if (!row) return;
        const sc = row.closest('.scroll');
        const r = row.getBoundingClientRect();
        const top = sc.getBoundingClientRect().top + 8;
        const kb = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--kb')) || 0;
        const bottom = innerHeight - kb - dock.offsetHeight - 14;
        if (r.bottom > bottom) sc.scrollBy({ top: r.bottom - bottom, behavior: 'smooth' });
        else if (r.top < top) sc.scrollBy({ top: r.top - top, behavior: 'smooth' });
    });
}
window.visualViewport?.addEventListener('resize', () => E && reveal());
document.addEventListener('visibilitychange', () => E && renderHead());
drag(dock, () => E && back());

dock.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.sugg .chip')) e.preventDefault();
    const key = e.target.closest('[data-key]');
    if (!key || !E) return;
    e.preventDefault();
    press(key.dataset.key);
    if (key.dataset.key === 'back') {
        clearTimeout(hold);
        hold = setTimeout(() => {
            if (!E) return;
            E.expr = '';
            renderAmount();
            changed();
            buzz(10);
        }, 480);
    }
});
for (const t of ['pointerup', 'pointerleave', 'pointercancel']) dock.addEventListener(t, () => clearTimeout(hold));

dock.addEventListener('click', (e) => {
    if (!E) return;
    const date = e.target.closest('.date-chip input');
    if (date && !coarse) {
        try {
            date.showPicker();
        } catch {}
    }
    const t = e.target.closest('[data-go], [data-act], [data-ty], [data-sid], [data-aux], [data-memo], [data-amt]');
    if (!t) return;
    const ds = t.dataset;
    if (ds.go) go(+ds.go);
    else if (ds.ty) {
        E.ty = ds.ty;
        renderSubjects();
    } else if (ds.sid) pickSubject(ds.sid);
    else if (ds.aux !== undefined) {
        E.a = ds.aux;
        dock.querySelector('#ed-aux').value = ds.aux;
        buzz(6);
        go(2);
    } else if (ds.memo !== undefined) {
        E.r = ds.memo;
        const m = dock.querySelector('#ed-memo');
        m.value = ds.memo;
        m.blur();
        changed();
    } else if (ds.amt) {
        E.expr = exprOf(+ds.amt);
        renderAmount();
        changed();
    } else if (ds.act === 'save') save(false);
    else if (ds.act === 'again') save(true);
    else if (ds.act === 'close') back();
    else if (ds.act === 'del') remove();
});

function onInput(t) {
    if (t.id === 'ed-aux') {
        E.a = t.value.trim();
        renderAux();
    } else if (t.id === 'ed-memo') {
        E.r = t.value.trim();
        renderMemo();
    } else if (t.type === 'date') {
        if (!t.value) return;
        E.d = t.value;
        renderHead();
    }
    changed();
}
dock.addEventListener('input', (e) => E && !e.isComposing && onInput(e.target));
dock.addEventListener('compositionend', (e) => E && onInput(e.target));
dock.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    if (e.target.id === 'ed-aux') {
        e.preventDefault();
        go(2);
    } else if (e.target.id === 'ed-memo') {
        e.preventDefault();
        e.target.blur();
    }
});
dock.addEventListener('focusin', (e) => {
    if (e.target.id !== 'ed-memo' || !E) return;
    dock.classList.add('memo');
    renderMemo();
});
dock.addEventListener('focusout', (e) => e.target.id === 'ed-memo' && dock.classList.remove('memo'));

addEventListener('keydown', (e) => {
    if (!E || e.isComposing || e.altKey) return;
    if (e.key === 'Escape') {
        e.preventDefault();
        return back();
    }
    if (e.target.matches?.('input, select, textarea')) return;
    if (E.step !== 2 && /^\d$/.test(e.key) && E.s) go(2);
    if (E.step !== 2) return;
    if (/^[\d.+-]$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') press('back');
    else if (e.key === 'Enter') save(E.mode === 'new' && !e.ctrlKey && !e.metaKey);
    else return;
    e.preventDefault();
});
