import { iso, today } from './lib.js';
import { icon, sheet, back, buzz, coarse, isIOS } from './ui.js';

// On Android a date field opens the browser's own dialog, which some phones cut off and no page can restyle.
// There every date field opens this calendar instead; iPhone and desktop keep their native picker.
const isDate = (t) => t.matches?.('input[type="date"]');

const stepper = (n, unit) => `<div><button class="icon-btn" type="button" data-mv="${-n}" aria-label="上一${unit}">${icon('left')}</button><b></b><button class="icon-btn" type="button" data-mv="${n}" aria-label="下一${unit}">${icon('right')}</button></div>`;

function pick(input) {
    const now = today();
    let [y, m] = (input.value || now).split('-').map(Number);
    const el = sheet(`
<div class="cal scroll">
    <div class="cal-nav">${stepper(12, '年')}${stepper(1, '月')}</div>
    <div class="cal-week">${[...'日一二三四五六'].map((w) => `<span>${w}</span>`).join('')}</div>
    <div class="cal-days"></div>
    <div class="cal-foot">
        <button class="link" type="button" data-d="${now}">今天</button>
        ${input.value && input.closest('.range') ? '<button class="link" type="button" data-d="">清除</button>' : ''}
        <button class="link" type="button" data-close>取消</button>
    </div>
</div>`);
    const [year, month] = el.querySelectorAll('.cal-nav b');
    const days = el.querySelector('.cal-days');
    const draw = () => {
        year.textContent = `${y}年`;
        month.textContent = `${m}月`;
        days.innerHTML = Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => {
            const d = iso(new Date(y, m - 1, i + 1));
            return `<button type="button" data-d="${d}" class="${d === input.value ? 'on' : d === now ? 'now' : ''}"><span>${i + 1}</span></button>`;
        }).join('');
        days.firstChild.style.gridColumnStart = new Date(y, m - 1, 1).getDay() + 1;
    };
    draw();
    el.onclick = (e) => {
        const ds = e.target.closest('[data-mv], [data-d]')?.dataset;
        if (!ds) return;
        if (ds.mv) {
            const d = new Date(y, m - 1 + Number(ds.mv), 1);
            y = d.getFullYear();
            m = d.getMonth() + 1;
            draw();
            return;
        }
        el.onclick = null; // a double tap counts once
        buzz(6);
        back();
        input.value = ds.d;
        for (const type of ['input', 'change']) input.dispatchEvent(new Event(type, { bubbles: true }));
    };
}

if (coarse && !isIOS) {
    // Read-only keeps the browser's dialog shut even where cancelling the click is not enough.
    addEventListener('pointerdown', (e) => {
        if (isDate(e.target)) e.target.readOnly = true;
    }, true);
    addEventListener('click', (e) => {
        if (!isDate(e.target)) return;
        e.preventDefault();
        e.target.blur();
        pick(e.target);
    }, true);
}
