import { createLedger, adopt, DEFAULT_SUBJECTS } from '../store.js';
import { check } from '../sync.js';
import { esc } from '../lib.js';
import { icon, isIOS, standalone, toast, pickFile, installEvt } from '../ui.js';
import { scanPayload } from './sync.js';

const NAMES = [['老公', 'H'], ['老婆', 'W'], ['爸爸', 'B'], ['妈妈', 'M']];
const normCode = (v) => v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 2);

export function runSetup() {
    return new Promise((resolve) => {
        const el = document.createElement('div');
        el.className = 'setup';
        document.body.append(el);
        const finish = (after) => {
            el.classList.add('out');
            setTimeout(() => el.remove(), 500);
            resolve(after);
        };
        const screen = (html) => {
            el.innerHTML = `<div class="setup-in">${html}</div>`;
            el.scrollTop = 0;
        };

        function welcome() {
            screen(`
<div class="hero">
    <img class="seal" src="icons/icon-192.png" alt="" width="88" height="88">
    <h1>收支</h1>
    <p>两个人的家庭账本<br>账目只保存在你们自己的手机里</p>
</div>
${isIOS && !standalone ? `<div class="tip">${icon('share')}<div><b>请先添加到主屏幕</b><p>点 Safari 底部的「分享」按钮，选「添加到主屏幕」，之后从桌面图标打开。直接在 Safari 里使用，数据可能被系统清除。</p></div></div>` : ''}
<div class="setup-actions">
    <button class="btn primary big block" type="button" data-act="create">新建账本</button>
    <button class="btn big block" type="button" data-act="join">${icon('scan')}加入对方的账本</button>
    <button class="link" type="button" data-act="restore">从备份文件恢复</button>
    ${installEvt && !standalone ? `<button class="link" type="button" data-act="install">${icon('download')}安装到桌面</button>` : ''}
</div>
<p class="fine">无需注册 · 离线可用 · 见面扫码同步</p>`);
        }

        function form({ title, lead, devs = [], reuseOpen = false, ledger = false }) {
            const reuse = devs.length
                ? `<div class="reuse"${reuseOpen ? '' : ' hidden'}>${devs.map((d) => `<button type="button" class="who-card" data-reuse="${esc(d.id)}" data-nm="${esc(d.nm)}" data-cd="${esc(d.cd)}"><b class="who">${esc(d.cd)}</b><span>我是${esc(d.nm)}<small>沿用原来的称呼和代号</small></span></button>`).join('')}</div>`
                : '';
            screen(`
<button class="icon-btn back" type="button" data-act="welcome" aria-label="返回">${icon('left')}</button>
<h2>${esc(title)}</h2>
<p class="lead">${lead}</p>
${devs.length && !reuseOpen ? '<button class="link left" type="button" data-act="reuse">我是其中一位，换了新手机</button>' : ''}
${reuse}
<form class="form" novalidate>
    <label class="field"><span>你的称呼</span><input class="input" name="nm" maxlength="8" placeholder="如：老公、老婆" autocomplete="off"></label>
    <div class="chips">${NAMES.map(([n, c]) => `<button type="button" class="chip" data-nm="${n}" data-cd="${c}">${n}</button>`).join('')}</div>
    <label class="field"><span>编号代号</span><input class="input code" name="cd" maxlength="2" placeholder="H" autocomplete="off" autocapitalize="characters"></label>
    <p class="hint">1～2 个字母，用在凭证编号里，例如 <b>H-0001</b>。${devs.length ? '不能和账本里其他人相同。' : ''}</p>
    ${ledger ? `<label class="field"><span>账本名称</span><input class="input" name="ln" maxlength="16" value="我们家的账本" autocomplete="off"></label>
    <details class="preview"><summary>预置科目：支出 ${DEFAULT_SUBJECTS.o.length} 个 · 收入 ${DEFAULT_SUBJECTS.i.length} 个</summary>
        ${[['支出', DEFAULT_SUBJECTS.o], ['收入', DEFAULT_SUBJECTS.i]].map(([t, list]) => `<div class="chips mini"><b>${t}</b>${list.map((n) => `<span class="chip">${n}</span>`).join('')}</div>`).join('')}
        <p class="hint">之后可在「账本 › 科目管理」中增删、改名、排序。</p></details>` : ''}
    <p class="err" hidden></p>
    <button class="btn primary big block" type="submit">${ledger ? '开始记账' : '完成'}</button>
</form>`);
        }

        function readForm(devs, reuseId) {
            const f = el.querySelector('form');
            const nm = f.nm.value.trim();
            const cd = normCode(f.cd.value);
            const err = el.querySelector('.err');
            const fail = (msg) => {
                err.textContent = msg;
                err.hidden = false;
                return null;
            };
            if (!nm) return fail('请填写你的称呼');
            if (!cd) return fail('请填写编号代号（字母）');
            const taken = devs.find((d) => d.cd === cd && d.id !== reuseId);
            if (taken) return fail(`代号 ${cd} 已被「${taken.nm}」使用，请换一个`);
            return { nm, cd, ln: f.ln?.value.trim() };
        }

        async function identity(p, mode) {
            const devs = p.r.filter((r) => r.k === 'd' && !r.x);
            const name = p.r.find((r) => r.k === 'l')?.nm || '账本';
            const n = p.r.filter((r) => r.k === 'v' && !r.x).length;
            let reuseId = '';
            form({
                title: mode === 'join' ? `加入「${name}」` : `恢复「${name}」`,
                lead: `共 ${n} 笔凭证${devs.length ? `，记账人：${devs.map((d) => esc(d.nm)).join('、')}` : ''}。${mode === 'join' ? '填写你自己的信息：' : '你是哪一位？'}`,
                devs,
                reuseOpen: mode === 'restore',
            });
            el.onclick = (e) => {
                const t = e.target.closest('[data-reuse], [data-act="reuse"]');
                if (!t) return common(e);
                if (t.dataset.act === 'reuse') {
                    el.querySelector('.reuse').hidden = false;
                    t.remove();
                    return;
                }
                reuseId = t.dataset.reuse;
                el.querySelectorAll('.who-card').forEach((c) => c.classList.toggle('on', c === t));
                fill(t.dataset.nm, t.dataset.cd);
            };
            el.onsubmit = async (e) => {
                e.preventDefault();
                const v = readForm(devs, reuseId);
                if (!v) return;
                try {
                    await adopt(p, { nm: v.nm, cd: v.cd, reuse: reuseId });
                    finish(mode === 'join' ? { pairWith: p.f } : { restored: true });
                } catch (err) {
                    toast(`保存失败：${err.message}`);
                }
            };
        }

        function fill(nm, cd) {
            const f = el.querySelector('form');
            f.nm.value = nm;
            f.cd.value = cd;
            el.querySelector('.err').hidden = true;
        }

        async function common(e) {
            const t = e.target.closest('[data-act], .chips .chip[data-nm]');
            if (!t) return;
            if (t.dataset.nm) return fill(t.dataset.nm, t.dataset.cd);
            const a = t.dataset.act;
            if (a === 'welcome') {
                el.onclick = common;
                el.onsubmit = null;
                welcome();
            } else if (a === 'create') {
                form({ title: '先认识一下你', lead: '称呼会显示在你记的每一笔账上。', ledger: true });
                el.onsubmit = async (ev) => {
                    ev.preventDefault();
                    const v = readForm([], '');
                    if (!v) return;
                    await createLedger({ ledgerName: v.ln || '我们家的账本', nm: v.nm, cd: v.cd });
                    finish({ created: true });
                };
            } else if (a === 'join') {
                const p = await scanPayload({ hint: '对准对方「面对面同步」页面上的二维码' });
                if (!p) return;
                if (p.error) return toast(p.error);
                if (Object.keys(p.b).length || !p.r.some((r) => r.k === 'l')) return toast('这个码不是完整账本：请对方在「发给」中选择「新设备」');
                identity(p, 'join');
            } else if (a === 'restore') {
                const f = await pickFile('.json,application/json');
                if (!f) return;
                try {
                    const p = check(JSON.parse(await f.text()));
                    if (Object.keys(p.b).length || !p.r.some((r) => r.k === 'l')) throw new Error('不是完整的账本备份');
                    identity(p, 'restore');
                } catch (err) {
                    toast(`无法读取：${err.message}`);
                }
            } else if (a === 'install') {
                installEvt?.prompt();
            }
        }

        el.onclick = common;
        el.addEventListener('input', (e) => {
            if (e.target.name === 'cd') e.target.value = normCode(e.target.value);
        });
        welcome();
    });
}
