import { esc } from './lib.js';

const P = {
    pen: '<path d="M4 20h4L19.5 8.5a2.5 2.5 0 0 0-4-4L4 16z"/><path d="M14 6l4 4"/>',
    receipt: '<path d="M6 3.5h12v17l-2.5-1.6-2 1.6-2-1.6-2 1.6-2-1.6L6 20.5z"/><path d="M9.5 8.5h5M9.5 12h5"/>',
    chart: '<path d="M5 20v-6M12 20V5M19 20v-9"/>',
    book: '<path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v14H7.5A2.5 2.5 0 0 0 5 19.5z"/><path d="M5 19.5A2.5 2.5 0 0 0 7.5 22H19v-5"/>',
    sync: '<path d="M20 11.5A8 8 0 0 0 5.6 6.8L4 8.5"/><path d="M4 4.5v4h4"/><path d="M4 12.5a8 8 0 0 0 14.4 4.7l1.6-1.7"/><path d="M20 19.5v-4h-4"/>',
    scan: '<path d="M4 8.5V6a2 2 0 0 1 2-2h2.5M15.5 4H18a2 2 0 0 1 2 2v2.5M20 15.5V18a2 2 0 0 1-2 2h-2.5M8.5 20H6a2 2 0 0 1-2-2v-2.5M4 12h16"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    left: '<path d="M15 5l-7 7 7 7"/>',
    right: '<path d="M9 5l7 7-7 7"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    up: '<path d="M6 15l6-6 6 6"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M5.5 7l1 12.5A1.5 1.5 0 0 0 8 21h8a1.5 1.5 0 0 0 1.5-1.5L18.5 7M9 7V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V7"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
    del: '<path d="M9 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6-7z"/><path d="M12.5 9.5l5 5M17.5 9.5l-5 5"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    upload: '<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 14v4.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V14"/>',
    download: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 14v4.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V14"/>',
    tag: '<path d="M3.5 12.5V4.5a1 1 0 0 1 1-1h8l8 8a1.5 1.5 0 0 1 0 2.1l-7 7a1.5 1.5 0 0 1-2.1 0z"/><circle cx="8" cy="8" r="1.4"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    phone: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10.5 18.5h3"/>',
    desktop: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    table: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M3.5 14.5h17M9.5 9.5v10"/>',
    shield: '<path d="M12 3l7 3v5.5c0 4.5-3 8-7 9.5-4-1.5-7-5-7-9.5V6z"/><path d="M9 12l2 2 4-4"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.4"/>',
    note: '<path d="M5 7h14M5 12h14M5 17h9"/>',
    file: '<path d="M7.5 3H14l5 5v11.5a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 6 19.5v-15A1.5 1.5 0 0 1 7.5 3z"/><path d="M14 3v5h5"/>',
    share: '<path d="M12 3v12M7.5 7.5L12 3l4.5 4.5"/><path d="M8 11H6.5A1.5 1.5 0 0 0 5 12.5v7A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-7a1.5 1.5 0 0 0-1.5-1.5H16"/>',
    cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
};

export const icon = (name, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[name]}</svg>`;

export const buzz = (ms = 10) => navigator.vibrate?.(ms);

export let installEvt = null;
addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installEvt = e;
});

export const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
export const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const coarse = matchMedia('(pointer: coarse)').matches;

let toastTimer = 0;
let pinned = null;
// A pinned toast (the update offer) comes back after any later toast, until its button is tapped.
export function toast(msg, { action, onAction, ms = 3200, pin = false } = {}) {
    const el = document.getElementById('toast');
    if (pin) pinned = { msg, action, onAction };
    el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button">${esc(action)}</button>` : ''}`;
    const hide = () => el.classList.remove('show');
    if (action) {
        el.querySelector('button').onclick = () => {
            if (pin) pinned = null;
            hide();
            onAction();
        };
    }
    el.classList.add('show');
    clearTimeout(toastTimer);
    if (ms) toastTimer = setTimeout(() => (pinned ? toast(pinned.msg, { ...pinned, ms: 0, pin: true }) : hide()), ms);
}

export const offerUpdate = (w) => toast('新版本已就绪', { action: '立即更新', ms: 0, pin: true, onAction: () => w.postMessage('skip') });

// The running version is the oldest cache: a new version deletes the others when it takes over.
export const appVersion = async () => (await self.caches?.keys().catch(() => []))?.find((k) => k.startsWith('shouzhi-'))?.slice(8) || '';

const views = {};
let shown = '';
export function registerView(name, v) {
    views[name] = v;
}
export function go(name, arg) {
    if (!views[name]) return;
    if (shown !== name) {
        if (shown) document.getElementById(`v-${shown}`).hidden = true;
        document.getElementById(`v-${name}`).hidden = false;
        for (const b of document.querySelectorAll('#tabbar [data-tab]')) {
            if (b.dataset.tab === name) b.setAttribute('aria-current', 'page');
            else b.removeAttribute('aria-current');
        }
        shown = name;
    }
    views[name].show(arg);
}
export const currentView = () => shown;

const stack = [];
export function layer(close) {
    stack.push(close);
    history.pushState({ layer: stack.length }, '');
}
export const back = () => stack.length && history.back();
export const layers = () => stack.length;
addEventListener('popstate', () => stack.pop()?.());

export function drag(el, close) {
    let y0 = 0, dy = 0, t0 = 0, on = false;
    el.addEventListener('pointerdown', (e) => {
        if (!e.target.closest('.grip, .drag') || e.target.closest('button, input, label, select')) return;
        on = true;
        y0 = e.clientY;
        dy = 0;
        t0 = performance.now();
        el.setPointerCapture(e.pointerId);
        el.style.transition = 'none';
    });
    el.addEventListener('pointermove', (e) => {
        if (!on) return;
        dy = Math.max(0, e.clientY - y0);
        el.style.transform = `translateY(${dy}px)`;
    });
    const end = () => {
        if (!on) return;
        on = false;
        el.style.transition = '';
        el.style.transform = '';
        if (dy > 90 || dy / (performance.now() - t0) > 0.6) close();
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
}

export function overlay(el, onClose) {
    document.body.append(el);
    el.offsetHeight;
    el.classList.add('open');
    layer(() => {
        el.classList.remove('open');
        setTimeout(() => el.remove(), 450);
        onClose?.();
    });
    el.addEventListener('click', (e) => e.target.closest('[data-close]') && back());
}

export function sheet(inner, { cls = '', onClose } = {}) {
    const wrap = document.createElement('div');
    wrap.className = `sheet-wrap ${cls}`;
    wrap.innerHTML = `<div class="sheet-backdrop" data-close></div><div class="sheet" role="dialog" aria-modal="true"><div class="grip drag" aria-hidden="true"></div>${inner}</div>`;
    const el = wrap.querySelector('.sheet');
    drag(el, back);
    overlay(wrap, onClose);
    return el;
}

export function page(title, inner, { cls = '', onClose, action = '' } = {}) {
    const el = document.createElement('div');
    el.className = `page ${cls}`;
    el.innerHTML = `<header class="pbar"><button class="icon-btn" type="button" data-close aria-label="返回">${icon('left')}</button><h2>${esc(title)}</h2><span class="bar-act">${action}</span></header><div class="scroll page-body">${inner}</div>`;
    overlay(el, onClose);
    return el;
}

export function confirm({ title, text = '', ok = '确定', danger = false }) {
    return new Promise((resolve) => {
        let yes = false;
        const el = sheet(
            `<div class="dialog"><h3>${esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ''}
            <div class="row-btns"><button class="btn" type="button" data-close>取消</button>
            <button class="btn ${danger ? 'danger' : 'primary'}" type="button" data-ok>${esc(ok)}</button></div></div>`,
            { onClose: () => resolve(yes) },
        );
        el.querySelector('[data-ok]').onclick = () => {
            yes = true;
            back();
        };
    });
}

export function ask({ title, value = '', placeholder = '', max = 12, hint = '', danger = '' }) {
    return new Promise((resolve) => {
        let out = null;
        const el = sheet(
            `<form class="dialog"><h3>${esc(title)}</h3>
            <input class="input" name="v" value="${esc(value)}" placeholder="${esc(placeholder)}" maxlength="${max}" autocomplete="off" enterkeyhint="done">
            ${hint ? `<p class="hint">${esc(hint)}</p>` : ''}
            <div class="row-btns">${danger ? `<button class="btn danger-text" type="button" data-danger>${esc(danger)}</button>` : '<button class="btn" type="button" data-close>取消</button>'}
            <button class="btn primary" type="submit">确定</button></div></form>`,
            { onClose: () => resolve(out) },
        );
        const input = el.querySelector('input');
        setTimeout(() => input.focus(), 380);
        el.querySelector('form').onsubmit = (e) => {
            e.preventDefault();
            const v = input.value.trim();
            if (!v) return input.focus();
            out = v;
            back();
        };
        const d = el.querySelector('[data-danger]');
        if (d) {
            d.onclick = () => {
                out = false;
                back();
            };
        }
    });
}

export async function shareFile(name, text, type) {
    const file = new File([text], name, { type });
    if (coarse && navigator.canShare?.({ files: [file] })) {
        try {
            await navigator.share({ files: [file], title: name });
            return true;
        } catch (e) {
            if (e.name === 'AbortError') return false;
        }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return true;
}

export function pickFile(accept) {
    return new Promise((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = accept;
        input.onchange = () => resolve(input.files[0] || null);
        input.addEventListener('cancel', () => resolve(null));
        input.click();
    });
}

export function countUp(el, to, fmt, ms = 650) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return (el.textContent = fmt(to));
    const t0 = performance.now();
    const step = (t) => {
        const k = Math.min(1, (t - t0) / ms);
        el.textContent = fmt(Math.round(to * (1 - Math.pow(1 - k, 3))));
        if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
}

const vv = window.visualViewport;
if (vv) {
    const root = document.documentElement.style;
    const sync = () => {
        const kb = Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop));
        root.setProperty('--kb', `${kb}px`);
        root.setProperty('--vvh', `${Math.round(vv.height)}px`);
        document.documentElement.classList.toggle('kb', kb > 80);
    };
    vv.addEventListener('resize', sync);
    vv.addEventListener('scroll', sync);
    sync();
}
addEventListener('focusout', () => setTimeout(() => {
    if (!document.activeElement?.matches('input, textarea')) scrollTo(0, 0);
}, 60));
