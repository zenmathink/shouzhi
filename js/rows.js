import { esc, money, evalExpr } from './lib.js';
import { D, S, devColor } from './store.js';

const exprText = (e) => e.replace(/(?!^)[+-]/g, (op) => ` ${op === '-' ? '−' : '+'} `).replace(/^-/, '−');

export function draftView(E) {
    return { id: E.id || 'draft', s: E.s, a: E.a, m: evalExpr(E.expr), r: E.r, d: E.d, u: E.orig?.u || S.st.me.id, n: E.orig?.n || '' };
}

export function rowHTML(v, { edit = false, step = -1, showNo = false, expr = null } = {}) {
    const sub = D.subById.get(v.s);
    const inc = sub?.ty === 'i';
    const cell = (i, html, ph) =>
        `<span class="c c${i}${edit && step === i ? ' on' : ''}${edit && !html ? ' ph' : ''}" data-step="${i}">${html || (edit ? `<i>${ph}</i>` : '')}</span>`;
    const amt = expr !== null && /.[+-]/.test(expr) ? exprText(expr) : v.m ? money(v.m, inc) : '';
    const me = D.devById.get(S.st.me.id);
    const dev = D.devById.get(v.u);
    const ed = v.o && v.o !== v.u ? D.devById.get(v.o) : null;
    const who = dev && !showNo && dev.id !== me?.id && dev.cd !== me?.cd ? `<b class="who w${devColor(v.u)}">${esc(dev.cd)}</b>` : '';
    const memo = v.r ? `<span class="memo">${esc(v.r)}</span>` : '';
    const mod = ed && ed.cd !== dev?.cd ? `<span class="ed w${devColor(ed.id)}">${esc(ed.cd)} ${v.x ? '删' : '改'}</span>` : '';
    const no = showNo && v.n ? `<span class="no w${devColor(v.u)}">${esc(v.n)}</span>` : '';
    const tail = mod || no ? `<span class="tail">${mod}${no}</span>` : '';
    const meta = who || memo || tail ? `<div class="meta">${who}${memo}${tail}</div>` : '';
    return `<div class="row${edit ? ' editing' : ''}${inc ? ' inc' : ''}${v.x ? ' del' : ''}" data-id="${esc(v.id)}">${cell(0, sub ? esc(sub.nm) : '', '科目')}${cell(1, esc(v.a), '辅助核算')}${cell(2, amt, '0.00')}${meta}</div>`;
}

export function stampRow(root, id) {
    const row = root.querySelector(`.row[data-id="${CSS.escape(id)}"]`);
    if (!row) return;
    row.classList.add('flash');
    row.insertAdjacentHTML('beforeend', '<span class="stamp" aria-hidden="true">记</span>');
    setTimeout(() => {
        row.classList.remove('flash');
        row.querySelector('.stamp')?.remove();
    }, 1400);
}
