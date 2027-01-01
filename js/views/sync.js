import { D, S, payloadFor, backupPayload, receive, markBackup, markSent, peerDevices, ownFile, restorePlan, restore } from '../store.js';
import { check, toFrames, Collector } from '../sync.js';
import { encode, toPath } from '../qr.js';
import { startCamera, decodeLoop, cameraError } from '../scanner.js';
import { esc, today, dayLabel, iso } from '../lib.js';
import { icon, page, overlay, back, toast, buzz, shareFile, pickFile, confirm } from '../ui.js';
import { rowHTML } from '../rows.js';

export function scanPayload({ hint = '对准对方屏幕上的二维码' } = {}) {
    return new Promise((resolve) => {
        let out = null;
        let stop = null;
        let stream = null;
        let bad = 0;
        let closed = false;
        const el = document.createElement('div');
        el.className = 'scan';
        el.innerHTML = `
<video playsinline muted autoplay></video>
<div class="finder"><i></i><i></i><i></i><i></i><b class="scan-line"></b></div>
<div class="scan-info">
    <svg class="ring" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21"/><circle class="ring-p" cx="24" cy="24" r="21"/></svg>
    <p class="scan-tip">${esc(hint)}</p>
</div>
<button class="btn scan-cancel" type="button" data-close>取消</button>`;
        const video = el.querySelector('video');
        const tip = el.querySelector('.scan-tip');
        const ring = el.querySelector('.ring-p');
        const end = () => {
            stop?.();
            stream?.getTracks().forEach((t) => t.stop());
        };
        overlay(el, () => {
            closed = true;
            end();
            resolve(out);
        });
        const col = new Collector();
        const onBytes = async (bytes) => {
            if (out) return;
            const st = col.add(bytes);
            if (!st) {
                if (++bad === 3) tip.textContent = '这不是收支的同步码';
                return;
            }
            el.classList.add('got');
            ring.style.strokeDashoffset = String(132 * (1 - st.got / st.total));
            tip.textContent = st.total > 1 ? `正在接收 ${st.got} / ${st.total}，请保持对准` : '已识别';
            if (!st.done) return;
            end();
            try {
                out = await col.payload();
                buzz(24);
            } catch (e) {
                out = { error: e.message };
            }
            back();
        };
        startCamera(video)
            .then((s) => {
                stream = s;
                if (closed) return end();
                stop = decodeLoop(video, onBytes);
            })
            .catch((e) => {
                el.classList.add('err');
                tip.textContent = cameraError(e);
            });
    });
}

function defaultTarget() {
    const peers = peerDevices().filter((d) => S.st.peers[d.id]);
    peers.sort((a, b) => S.st.peers[b.id].at - S.st.peers[a.id].at);
    return peers[0]?.id || '';
}

export async function exportBackup(name = '备份') {
    const ok = await shareFile(`收支${name}-${today()}.json`, JSON.stringify(backupPayload()), 'application/json');
    if (ok) await markBackup();
    return ok;
}

export async function importFile() {
    const f = await pickFile('.json,application/json');
    if (!f) return null;
    let p;
    try {
        p = check(JSON.parse(await f.text()));
    } catch (e) {
        toast(`无法读取：${e.message}`);
        return null;
    }
    if (p.l !== S.st.ledger) {
        toast('这是另一个账本的数据，无法合并');
        return null;
    }
    if (ownFile(p)) return (await restoreBackup(p)) ? { restored: true } : null;
    return { p, m: await receive(p) };
}

const restoreText = (n) => [
    n.back && `恢复 ${n.back} 笔已删除的凭证`,
    n.undo && `撤销 ${n.undo} 笔凭证的修改`,
    n.del && `把 ${n.del} 笔凭证放回回收站`,
    n.set && `还原 ${n.set} 项科目或账本设置`,
].filter(Boolean).join('，');

async function restoreBackup(p) {
    const { put, n, kept } = restorePlan(p);
    if (!put.length) {
        toast('备份里的数据和现在一致，无需恢复');
        return false;
    }
    const at = Number.isFinite(p.at) ? new Date(p.at) : null;
    const hm = at && `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
    const ok = await confirm({
        title: '恢复到备份时的状态？',
        text: `${at ? `这是 ${dayLabel(iso(at), true)} ${hm} 的备份。` : ''}将会${restoreText(n)}。${kept ? `备份之后新增的 ${kept} 笔凭证不受影响。` : ''}下次同步时，这些改动也会同步到对方手机。`,
        ok: '恢复',
    });
    if (!ok) return false;
    try {
        const plan = await restore(p);
        toast('已恢复到备份时的状态', {
            action: '撤销',
            ms: 6000,
            onAction: () => restore({ r: plan.before }).then(() => toast('已撤销这次恢复'), (e) => toast(`撤销失败：${e.message}`)),
        });
        return true;
    } catch (e) {
        toast(`恢复失败：${e.message}`);
        return false;
    }
}

export const summary = ({ add, upd, del }) =>
    add || upd || del ? [add && `新增 ${add}`, upd && `修改 ${upd}`, del && `删除 ${del}`].filter(Boolean).join(' · ') : '没有新的变化';

export function openSync({ target, note = '' } = {}) {
    let tgt = target ?? defaultTarget();
    let frames = [];
    let idx = 0;
    let timer = 0;
    let wake = null;
    let shown = null;
    let turn = 0;
    // Nobody confirms a scan: a code that stayed on screen for a full cycle counts as delivered once we leave it.
    const settle = () => {
        if (shown && Date.now() - shown.at > Math.max(3000, frames.length * 260)) markSent(shown.to, shown.vv).catch(() => {});
    };
    const onHide = () => document.hidden && settle();
    document.addEventListener('visibilitychange', onHide);
    const el = page('面对面同步', '<div class="sync"></div>', {
        cls: 'up',
        onClose: () => {
            turn++;
            clearInterval(timer);
            wake?.release?.().catch(() => {});
            document.removeEventListener('visibilitychange', onHide);
            settle();
        },
    });
    const body = el.querySelector('.sync');
    navigator.wakeLock?.request('screen').then((w) => (wake = w)).catch(() => {});

    async function showMode(msg = '') {
        const id = ++turn;
        clearInterval(timer);
        shown = null;
        const p = payloadFor(tgt || null);
        const fr = await toFrames(p);
        if (id !== turn) return;
        const nv = p.r.filter((r) => r.k === 'v').length;
        const peers = peerDevices();
        const options = peers.map((d) => `<option value="${esc(d.id)}"${d.id === tgt ? ' selected' : ''}>${esc(d.nm)}（${esc(d.cd)}）</option>`).join('') +
            `<option value=""${tgt ? '' : ' selected'}>新设备（完整账本）</option>`;
        const what = !tgt ? `完整账本 · ${nv} 笔凭证` : p.r.length ? `包含你这边的 ${nv} 笔凭证更新${p.r.length > nv ? '及设置' : ''}` : '对方已是最新，扫一下即可确认';
        if (!fr) {
            body.innerHTML = `<div class="sync-big">${icon('file')}<h3>数据太多，不适合扫码</h3><p class="muted">${esc(what)}。请改用文件同步：导出文件，用微信、数据线等发给对方后导入。</p>
<button class="btn primary big block" type="button" data-act="export">${icon('upload')}导出同步文件</button></div>`;
            return;
        }
        const v = encode(fr[0], 'L').ver;
        frames = fr.map((f) => {
            const q = encode(f, 'L', v);
            return { d: toPath(q), n: q.size + 8 };
        });
        idx = 0;
        body.innerHTML = `
${msg ? `<div class="sync-note">${esc(msg)}</div>` : ''}
<div class="qr-card"><svg viewBox="0 0 ${frames[0].n} ${frames[0].n}" shape-rendering="crispEdges" role="img" aria-label="同步二维码"><rect width="100%" height="100%" fill="#fff"/><path fill="#14110e"/></svg></div>
<div class="qr-dots" aria-hidden="true">${frames.length > 1 ? frames.map(() => '<i></i>').join('') : ''}</div>
<h3>请对方点「扫一扫」，扫描这个码</h3>
<p class="muted">${esc(what)}${frames.length > 1 ? ` · 共 ${frames.length} 帧，自动轮播` : ''}</p>
${frames.length > 40 ? '<p class="warn">数据较多，扫码需要一些时间；也可以改用下方的文件同步。</p>' : ''}
<label class="target"><span>发给</span><select aria-label="发给谁">${options}</select>${icon('down')}</label>
<button class="btn primary big block" type="button" data-act="scan">${icon('scan')}扫一扫对方的码</button>
<div class="alt"><button type="button" class="link" data-act="export">${icon('upload')}导出同步文件</button><button type="button" class="link" data-act="import">${icon('download')}导入同步文件</button></div>`;
        const svg = body.querySelector('svg');
        const path = svg.querySelector('path');
        const dots = body.querySelectorAll('.qr-dots i');
        const paint = () => {
            const f = frames[idx];
            svg.setAttribute('viewBox', `0 0 ${f.n} ${f.n}`);
            path.setAttribute('d', f.d);
            dots.forEach((d, i) => d.classList.toggle('on', i === idx));
        };
        paint();
        if (frames.length > 1) {
            timer = setInterval(() => {
                idx = (idx + 1) % frames.length;
                paint();
            }, 260);
        }
        if (tgt && S.st.peers[tgt]) shown = { to: tgt, vv: p.vv, at: Date.now() };
    }

    function resultMode(p, m) {
        shown = null;
        const self = S.st.me.id;
        const from = D.devById.get(p.f);
        const name = p.f === self ? '备份文件' : from ? `${from.nm}（${from.cd}）` : '对方';
        const lack = [...S.recs.values()].filter((r) => r.c > (p.vv[r.o] || 0));
        const lackV = lack.filter((r) => r.k === 'v').length;
        if (p.f !== self && D.devById.has(p.f)) tgt = p.f;
        const nos = m.conflicts.map((c) => c.keep.n).filter(Boolean).slice(0, 6).join('、');
        const touched = m.touched || [];
        body.innerHTML = `
<div class="result">
    <svg class="okmark" viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="38"/><path d="M26 43l11 11 21-23"/></svg>
    <h3>已收到${esc(name)}的数据</h3>
    <div class="stats"><div><b>${m.stats.add}</b><span>新增</span></div><div><b>${m.stats.upd}</b><span>修改</span></div><div><b>${m.stats.del}</b><span>删除</span></div></div>
    ${m.conflicts.length ? `<p class="warn">${m.conflicts.length} 笔凭证两人都改过，已保留较新的修改${nos ? `（${esc(nos)}）` : ''}</p>` : ''}
    ${touched.length ? `<div class="touched"><h4>${esc(from?.nm || '对方')}改动了你记的 ${touched.length} 笔</h4>
        <div class="ledger">${touched.slice(0, 8).map((x) => rowHTML(x, { showNo: true })).join('')}</div>
        ${touched.length > 8 ? `<p class="muted">还有 ${touched.length - 8} 笔，可在「凭证」或「回收站」中查看</p>` : ''}</div>` : ''}
    ${m.complete ? '' : '<p class="warn">对方的码不是发给你的，部分数据可能缺失。请对方在「发给」中选择你（或「新设备」）后再扫一次。</p>'}
    ${p.f !== self && lack.length
        ? `<div class="next"><p>对方还没有你这边的 ${lackV ? `${lackV} 笔更新` : '最新设置'}</p><button class="btn primary big block" type="button" data-act="show">${icon('sync')}出示我的码给对方扫</button></div>`
        : `<p class="ok-text">${icon('check')}两边已经一致</p>`}
    <button class="btn big block" type="button" data-close>完成</button>
</div>`;
    }

    el.addEventListener('click', async (e) => {
        const a = e.target.closest('[data-act]')?.dataset.act;
        if (a === 'scan') {
            clearInterval(timer);
            shown = null;
            const p = await scanPayload();
            if (!p) return showMode();
            if (p.error) {
                toast(p.error);
                return showMode();
            }
            if (p.l !== S.st.ledger) {
                toast('这是另一个账本的同步码');
                return showMode();
            }
            resultMode(p, await receive(p));
        } else if (a === 'show') showMode();
        else if (a === 'export') {
            if (await exportBackup('同步')) toast('同步文件已导出，发给对方导入即可');
        } else if (a === 'import') {
            const r = await importFile();
            if (r?.m) resultMode(r.p, r.m);
            else if (r?.restored) showMode();
        }
    });
    el.addEventListener('change', (e) => {
        if (!e.target.matches('.target select')) return;
        tgt = e.target.value;
        showMode();
    });
    showMode(note);
}
