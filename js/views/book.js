import {
    D, S, meDev, peerDevices, devColor, onChange, setDeleted,
    saveSubject, moveSubject, deleteSubject, updateMe, renameLedger, wipe,
} from '../store.js';
import { esc, ago, dayLabel, iso } from '../lib.js';
import { icon, page, sheet, ask, confirm, toast, back, isIOS, standalone, offerUpdate, appVersion } from '../ui.js';
import { rowHTML } from '../rows.js';
import { openSync, exportBackup, importFile, summary } from './sync.js';

let root;

export function mount(el) {
    root = el;
    root.addEventListener('click', (e) => {
        const a = e.target.closest('[data-act]')?.dataset.act;
        if (a) act(a);
    });
}

export const show = () => render();

const li = (ic, title, sub, act, cls = '') =>
    `<button class="li ${cls}" type="button" data-act="${act}"><span class="li-ic">${icon(ic)}</span><span class="li-t">${title}${sub ? `<small>${sub}</small>` : ''}</span>${icon('right', 'chev')}</button>`;

export function render() {
    if (!root) return;
    const st = S.st;
    const peers = peerDevices();
    const lastSync = Math.max(0, ...Object.values(st.peers).map((p) => p.at || 0));
    const pending = D.unsynced ? `${D.unsynced} 笔待同步` : D.unsyncedSet ? '设置改动待同步' : '';
    const days = st.backupAt ? Math.floor((Date.now() - st.backupAt) / 864e5) : null;
    const nO = D.subjects.filter((s) => s.ty === 'o').length;
    const nI = D.subjects.length - nO;
    root.innerHTML = `
<header class="hd"><h1>账本</h1></header>
<div class="scroll">
    <section class="book-hero">
        <img class="seal" src="icons/icon-192.png" alt="" width="52" height="52">
        <div class="bh-t"><h2>${esc(D.ledgerName)}</h2><p>${[`${D.vouchers.length} 笔凭证`, `${D.devices.length} 位记账人`, `始于 ${dayLabel(iso(new Date(st.createdAt)), true)}`].map((t) => `<span>${t}</span>`).join(' · ')}</p></div>
        <button class="icon-btn" type="button" data-act="rename" aria-label="修改账本名称">${icon('pen')}</button>
    </section>
    <button class="sync-card" type="button" data-act="sync">
        <span class="sc-ic">${icon('sync')}</span>
        <span class="sc-t"><b>面对面同步</b><small>${peers.length
        ? `上次同步 ${ago(lastSync)}${pending ? ` · <em>${pending}</em>` : ' · 已是最新'}`
        : '还没有配对：让对方在「加入对方的账本」里扫码'}</small></span>
        ${icon('right', 'chev')}
    </button>
    ${isIOS && !standalone ? `<div class="tip warn-tip">${icon('info')}<div><b>当前在 Safari 中使用</b><p>长时间不打开时数据可能被清除，且与主屏幕应用不互通。建议：分享 › 添加到主屏幕，并先导出一份备份。</p></div></div>` : ''}
    ${D.vouchers.length >= 20 && (days === null || days > 30) ? `<button class="tip" type="button" data-act="backup">${icon('shield')}<div><b>${days === null ? '还没有备份过' : `已经 ${days} 天没有备份`}</b><p>导出一份备份文件存到网盘或电脑，换手机、误删都能找回。</p></div></button>` : ''}
    <div class="group"><h5>记账人</h5><div class="list">${D.devices.map(devRow).join('')}</div></div>
    <div class="group"><h5>数据</h5><div class="list">
        ${li('tag', '科目管理', `支出 ${nO} · 收入 ${nI}`, 'subjects')}
        ${li('trash', '回收站', `${D.trash.length} 笔已删除的凭证`, 'trash')}
        ${li('upload', '导出备份', st.backupAt ? `上次备份 ${ago(st.backupAt)}` : '从未备份', 'backup')}
        ${li('download', '导入备份或同步文件', '恢复本机备份，或合并对方的同步文件', 'import')}
    </div></div>
    <div class="group"><h5>关于</h5><div class="list">
        ${li('shield', '本地存储', '<span data-storage>检查中…</span>', 'storage')}
        ${li('info', '版本', '<span data-version>—</span>', 'update')}
        ${li('trash', '清除本机数据', '仅清除这台设备，不影响对方', 'wipe', 'danger')}
    </div></div>
    <p class="fine">账目只保存在本机浏览器中，不会上传到任何服务器。<br>两台设备同步后互为备份。</p>
</div>`;
    info();
}

function devRow(d) {
    const mine = d.id === S.st.me.id;
    const p = S.st.peers[d.id];
    const sub = `${esc(d.pf || '')}${mine ? '' : ` · ${p ? `上次同步 ${ago(p.at)}` : '尚未直接同步'}`}`;
    return `<button class="li" type="button" ${mine ? 'data-act="me"' : 'disabled'}><b class="who big w${devColor(d.id)}">${esc(d.cd)}</b><span class="li-t"><span>${esc(d.nm)}${mine ? '<em class="me-tag">本机</em>' : ''}</span><small>${sub}</small></span>${mine ? icon('right', 'chev') : ''}</button>`;
}

async function info() {
    const s = root.querySelector('[data-storage]');
    const v = root.querySelector('[data-version]');
    const persisted = await navigator.storage?.persisted?.().catch(() => false);
    const est = await navigator.storage?.estimate?.().catch(() => null);
    const kb = est?.usage ? ` · 约 ${est.usage > 1048576 ? `${(est.usage / 1048576).toFixed(1)} MB` : `${Math.ceil(est.usage / 1024)} KB`}` : '';
    if (s) s.textContent = `${persisted ? '已开启持久保存' : '未开启持久保存'}${kb}`;
    const ver = await appVersion();
    if (v) v.textContent = ver ? `${ver} · 点此检查更新` : '开发版';
}

// Asks the server directly: the browser's own check may still be served an old sw.js by the CDN for a few minutes.
async function checkUpdate() {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (!reg) return toast('当前为开发版本');
    if (reg.waiting) return offerUpdate(reg.waiting);
    toast('正在检查更新…', { ms: 0 });
    const [text, running] = await Promise.all([
        fetch(`sw.js?t=${Date.now()}`, { cache: 'no-store' }).then((r) => (r.ok ? r.text() : ''), () => ''),
        appVersion(),
        reg.update().catch(() => {}),
    ]);
    const latest = /VERSION = 'shouzhi-([^']+)'/.exec(text)?.[1];
    if (reg.waiting) offerUpdate(reg.waiting);
    else if (reg.installing) toast('发现新版本，正在下载…');
    else if (!latest) toast('无法连接服务器，请联网后再试');
    else if (!running || latest === running) toast(`已是最新版本 ${latest}`);
    else toast(`服务器已发布 ${latest}，网络同步需要几分钟，请稍后再点「检查更新」`);
}

async function act(a) {
    if (a === 'sync') openSync();
    else if (a === 'rename') {
        const nm = await ask({ title: '账本名称', value: D.ledgerName, max: 16 });
        if (nm) await renameLedger(nm);
    } else if (a === 'me') editMe();
    else if (a === 'subjects') openSubjects();
    else if (a === 'trash') openTrash();
    else if (a === 'backup') {
        if (await exportBackup()) toast('备份已导出');
    } else if (a === 'import') {
        const r = await importFile();
        if (r?.m) toast(`导入完成：${summary(r.m.stats)}`);
    } else if (a === 'storage') {
        const ok = await navigator.storage?.persist?.().catch(() => false);
        toast(ok ? '已开启持久保存，浏览器不会自动清理账本' : '浏览器暂未允许持久保存；添加到主屏幕并经常使用会更稳妥');
        info();
    } else if (a === 'update') checkUpdate();
    else if (a === 'wipe') {
        const ok = await confirm({
            title: '清除本机所有数据？',
            text: '这台设备上的账本将被删除，无法撤销。对方手机上的数据不受影响，之后可以重新扫码加入或从备份恢复。',
            ok: '清除',
            danger: true,
        });
        if (!ok) return;
        await wipe();
        location.reload();
    }
}

function editMe() {
    const me = meDev();
    const el = sheet(`
<form class="dialog"><h3>本机记账人</h3>
    <label class="field"><span>称呼</span><input class="input" name="nm" maxlength="8" value="${esc(me.nm)}" autocomplete="off"></label>
    <label class="field"><span>编号代号</span><input class="input code" name="cd" maxlength="2" value="${esc(me.cd)}" autocomplete="off" autocapitalize="characters"></label>
    <p class="hint">修改代号只影响之后的新凭证编号。</p>
    <p class="err" hidden></p>
    <div class="row-btns"><button class="btn" type="button" data-close>取消</button><button class="btn primary" type="submit">保存</button></div>
</form>`);
    const f = el.querySelector('form');
    f.cd.addEventListener('input', () => (f.cd.value = f.cd.value.toUpperCase().replace(/[^A-Z0-9]/g, '')));
    f.onsubmit = async (e) => {
        e.preventDefault();
        const nm = f.nm.value.trim();
        const cd = f.cd.value.trim();
        const err = el.querySelector('.err');
        const taken = D.devices.find((d) => d.cd === cd && d.id !== me.id);
        err.hidden = false;
        if (!nm || !cd) return (err.textContent = '称呼和代号都不能为空');
        if (taken) return (err.textContent = `代号 ${cd} 已被「${taken.nm}」使用`);
        await updateMe({ nm, cd });
        back();
    };
}

function openSubjects() {
    let ty = 'o';
    const el = page('科目管理', `
<div class="seg wide">${[['o', '支出'], ['i', '收入']].map(([k, t]) => `<button type="button" data-ty="${k}">${t}</button>`).join('')}</div>
<div class="list sm-list"></div>
<button class="btn block dashed" type="button" data-add>${icon('plus')}新增科目</button>
<p class="fine">停用的科目不会出现在记账面板中，历史凭证不受影响。点名称可以改名。</p>`, { onClose: () => off() });
    const draw = () => {
        el.querySelectorAll('[data-ty]').forEach((b) => b.classList.toggle('on', b.dataset.ty === ty));
        const use = new Map();
        for (const v of [...D.vouchers, ...D.trash]) use.set(v.s, (use.get(v.s) || 0) + 1);
        const list = D.subjects.filter((s) => s.ty === ty);
        const box = el.querySelector('.sm-list');
        const fresh = box.cloneNode(false);
        fresh.innerHTML = list.map((s, i) => `
<div class="li sm${s.off ? ' off' : ''}">
    <button class="sm-name" type="button" data-ren="${esc(s.id)}">${esc(s.nm)}<small>${use.get(s.id) || 0} 笔</small></button>
    <button class="icon-btn" type="button" data-mv="${esc(s.id)}" data-dir="-1" aria-label="上移"${i ? '' : ' disabled'}>${icon('up')}</button>
    <button class="icon-btn" type="button" data-mv="${esc(s.id)}" data-dir="1" aria-label="下移"${i < list.length - 1 ? '' : ' disabled'}>${icon('down')}</button>
    <button class="switch${s.off ? '' : ' on'}" type="button" role="switch" aria-checked="${!s.off}" aria-label="启用${esc(s.nm)}" data-tog="${esc(s.id)}"></button>
</div>`).join('');
        box.replaceWith(fresh);
        return use;
    };
    const off = onChange(draw);
    draw();
    const dup = (nm, id) => D.subjects.some((s) => s.nm === nm && s.id !== id);
    el.addEventListener('click', async (e) => {
        const t = e.target.closest('[data-ty], [data-ren], [data-mv], [data-tog], [data-add]');
        if (!t) return;
        const ds = t.dataset;
        try {
            if (ds.ty) ty = ds.ty;
            else if (ds.mv) await moveSubject(ds.mv, +ds.dir);
            else if (ds.tog) await saveSubject({ id: ds.tog, off: !D.subById.get(ds.tog).off });
            else if (ds.ren) {
                const s = D.subById.get(ds.ren);
                const used = draw().get(s.id);
                const nm = await ask({ title: '科目名称', value: s.nm, max: 6, danger: used ? '' : '删除科目', hint: used ? `已有 ${used} 笔凭证使用，只能改名或停用` : '' });
                if (nm === false) await deleteSubject(s.id);
                else if (nm && nm !== s.nm) {
                    if (dup(nm, s.id)) return toast(`已经有「${nm}」了`);
                    await saveSubject({ id: s.id, nm });
                }
            } else if (ds.add !== undefined) {
                const nm = await ask({ title: ty === 'o' ? '新增支出科目' : '新增收入科目', placeholder: '最多 6 个字', max: 6 });
                if (!nm) return;
                if (dup(nm)) return toast(`已经有「${nm}」了`);
                await saveSubject({ nm, ty });
            }
        } finally {
            draw();
        }
    });
}

function openTrash() {
    const el = page('回收站', '<div class="trash"></div>', { onClose: () => off() });
    const draw = () => {
        el.querySelector('.trash').innerHTML = D.trash.length
            ? `<p class="fine">删除的凭证会一直保留在这里，可以随时恢复。</p><div class="ledger">${D.trash.map((v) => `
<div class="trash-row"><div class="trash-d">${dayLabel(v.d, true)}</div>${rowHTML(v, { showNo: true })}<button class="link" type="button" data-restore="${esc(v.id)}">恢复</button></div>`).join('')}</div>`
            : `<div class="empty">${icon('trash')}<p>回收站是空的</p></div>`;
    };
    const off = onChange(draw);
    draw();
    el.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-restore]');
        if (!b) return;
        await setDeleted(b.dataset.restore, false);
        toast('已恢复');
    });
}
