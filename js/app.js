import { load, ready, onChange } from './store.js';
import { icon, registerView, go, currentView, toast } from './ui.js';
import { registerSW } from './update.js';
import './calendar.js';
import * as entry from './views/entry.js';
import * as list from './views/list.js';
import * as report from './views/report.js';
import * as book from './views/book.js';
import { runSetup } from './views/setup.js';
import { openSync } from './views/sync.js';

const VIEWS = { entry, list, report, book };
const TABS = [['entry', 'pen', '记账'], ['list', 'receipt', '凭证'], ['report', 'chart', '报表'], ['book', 'book', '账本']];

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
    onChange(() => VIEWS[currentView()]?.render(true));
    go('entry');
    document.body.classList.add('ready');
    if (after?.pairWith) {
        setTimeout(() => openSync({ target: after.pairWith, note: '最后一步：请对方在「面对面同步」中点「扫一扫」，扫描这个码完成配对。' }), 450);
    } else if (after?.created) toast('账本已建好，记下第一笔吧');
    else if (after?.restored) toast('已从备份恢复');
}

// A save, delete or import must never fail silently.
addEventListener('unhandledrejection', (e) => toast(`操作失败：${e.reason?.message || e.reason}`));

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
    sessionStorage.removeItem('boot');
    start(ready() ? null : await runSetup());
}

main();
