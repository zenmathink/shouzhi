import { load, ready, onChange } from './store.js';
import { icon, registerView, go, currentView, toast, offerUpdate, appVersion } from './ui.js';
import * as entry from './views/entry.js';
import * as list from './views/list.js';
import * as report from './views/report.js';
import * as book from './views/book.js';
import { runSetup } from './views/setup.js';
import { openSync } from './views/sync.js';

const VIEWS = { entry, list, report, book };
const TABS = [['entry', 'pen', '记账'], ['list', 'receipt', '凭证'], ['report', 'chart', '报表'], ['book', 'book', '账本']];

function registerSW() {
    const sw = navigator.serviceWorker;
    if (!sw) return;
    const hadController = !!sw.controller;
    let reloading = false;
    sw.addEventListener('controllerchange', () => {
        if (!hadController || reloading) return;
        reloading = true;
        location.reload();
    });
    sw.register('./sw.js').then((reg) => {
        if (reg.waiting && hadController) offerUpdate(reg.waiting);
        reg.addEventListener('updatefound', () => {
            const w = reg.installing;
            if (!w || !sw.controller) return;
            toast('发现新版本，正在下载…');
            w.addEventListener('statechange', () => {
                if (w.state === 'installed') offerUpdate(w);
                else if (w.state === 'redundant' && !reg.waiting) toast('新版本没有下载完成，下次打开时会自动重试');
            });
        });
        document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && reg.update().catch(() => {}));
    }).catch(() => {});
    announce();
}

async function announce() {
    const v = await appVersion();
    const last = localStorage.getItem('shouzhi.ver');
    if (!v || v === last) return;
    localStorage.setItem('shouzhi.ver', v);
    if (last) toast(`已更新到 ${v}`);
}

function start(after) {
    const bar = document.getElementById('tabbar');
    bar.innerHTML = TABS.map(([k, ic, t]) => `<button type="button" data-tab="${k}">${icon(ic)}<span>${t}</span></button>`).join('');
    bar.addEventListener('click', (e) => {
        const b = e.target.closest('[data-tab]');
        if (b) go(b.dataset.tab);
    });
    for (const [k, v] of Object.entries(VIEWS)) {
        registerView(k, v);
        v.mount(document.getElementById(`v-${k}`));
    }
    onChange(() => VIEWS[currentView()]?.render());
    go('entry');
    document.body.classList.add('ready');
    if (after?.pairWith) {
        setTimeout(() => openSync({ target: after.pairWith, heard: true, note: '最后一步：请对方在「面对面同步」中点「扫一扫」，扫描这个码完成配对。' }), 450);
    } else if (after?.created) toast('账本已建好，记下第一笔吧');
    else if (after?.restored) toast('已从备份恢复');
}

async function main() {
    registerSW();
    try {
        await load();
    } catch (e) {
        const p = document.createElement('p');
        p.className = 'fatal';
        p.textContent = `无法打开本地数据库：${e?.message || e}。如果正在使用无痕/隐私浏览模式，请切换到普通模式后再打开。`;
        document.getElementById('boot').replaceChildren(p);
        return;
    }
    document.getElementById('boot').remove();
    start(ready() ? null : await runSetup());
}

main();
