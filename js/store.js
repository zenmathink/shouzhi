import { rid, platform } from './lib.js';
import { buildPayload, merge } from './sync.js';

export const DEFAULT_SUBJECTS = {
    o: ['餐饮', '果蔬', '粮油', '超市', '日用', '交通', '孩子', '用车', '服饰', '娱乐', '房贷', '物业', '通讯',
        '医疗', '学习', '孝敬', '年节', '旅行', '美容', '数码', '智能', '家居', '往来', '借出', '投赌', '其他'],
    i: ['工资', '奖金', '理财', '兼职', '红包', '报销', '往来', '其他'],
};

export const S = { st: null, recs: new Map() };
export const D = {
    subjects: [], vouchers: [], trash: [], devices: [],
    subById: new Map(), devById: new Map(), byDate: new Map(), maxSeq: new Map(),
    ledgerName: '', unsynced: 0, unsyncedSet: 0,
};

const listeners = new Set();
export function onChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}
const bc = typeof BroadcastChannel === 'function' ? new BroadcastChannel('shouzhi') : null;
// Another window of the app saved something. A hidden window reads it only once it is shown again: a read started in
// the background can be left unfinished by a suspended tab, and that blocks every save in the visible window.
let stale = false;
function refresh() {
    if (!stale || document.hidden) return;
    stale = false;
    load().then(() => listeners.forEach((fn) => fn()), () => (stale = true));
}
if (bc) {
    bc.onmessage = () => {
        stale = true;
        refresh();
    };
    document.addEventListener('visibilitychange', refresh);
}

function changed() {
    rebuild();
    listeners.forEach((fn) => fn());
    bc?.postMessage(1);
}

let db = null;
function openDB() {
    return new Promise((resolve, reject) => {
        const q = indexedDB.open('shouzhi', 1);
        const stuck = setTimeout(() => reject(new Error('本地数据库没有响应，请从后台彻底关闭应用后重新打开')), 8000);
        q.onupgradeneeded = () => {
            q.result.createObjectStore('recs', { keyPath: 'id' });
            q.result.createObjectStore('meta');
        };
        q.onsuccess = () => {
            clearTimeout(stuck);
            db = q.result;
            db.onversionchange = () => db.close();
            resolve();
        };
        q.onerror = () => {
            clearTimeout(stuck);
            reject(q.error);
        };
        q.onblocked = () => reject(new Error('数据库被其他页面占用，请关闭其他标签页后重试'));
    });
}

function run(mode, fn) {
    return new Promise((resolve, reject) => {
        const t = db.transaction(['recs', 'meta'], mode);
        let out;
        // A transaction that cannot even start (another window holds the database) would otherwise wait forever and
        // leave the save buttons dead. Aborting it writes nothing, so trying again is safe.
        const stuck = setTimeout(() => {
            try {
                t.abort();
                out = { err: new Error('本地数据库被占用，请关闭其他打开的收支页面，或从后台彻底关闭应用后再试') };
            } catch {}
        }, 5000);
        t.objectStore('meta').count().onsuccess = () => clearTimeout(stuck);
        t.oncomplete = () => {
            clearTimeout(stuck);
            resolve(out);
        };
        t.onabort = t.onerror = () => {
            clearTimeout(stuck);
            reject(out?.err || t.error || new Error('数据保存失败'));
        };
        try {
            out = fn(t.objectStore('recs'), t.objectStore('meta'), t);
        } catch (e) {
            out = { err: e };
            t.abort();
        }
    });
}

async function tx(mode, fn) {
    if (!db) await openDB();
    try {
        return await run(mode, fn);
    } catch (e) {
        // iOS drops the database connection of a backgrounded app ("UnknownError"); an aborted transaction wrote nothing.
        if (e?.name !== 'InvalidStateError' && e?.name !== 'UnknownError') throw e;
        await openDB();
        return run(mode, fn);
    }
}

export async function load() {
    const o = await tx('readonly', (rs, ms) => {
        const o = {};
        ms.get('state').onsuccess = (e) => (o.st = e.target.result || null);
        rs.getAll().onsuccess = (e) => (o.recs = e.target.result || []);
        return o;
    });
    S.st = o.st;
    S.recs = new Map(o.recs.map((r) => [r.id, r]));
    rebuild();
}

async function commit(build) {
    const o = await tx('readwrite', (rs, ms, t) => {
        const o = {};
        ms.get('state').onsuccess = (e) => {
            try {
                o.st = e.target.result;
                o.recs = build(o.st);
                for (const r of o.recs) rs.put(r);
                ms.put(o.st, 'state');
            } catch (err) {
                o.err = err;
                t.abort();
            }
        };
        return o;
    });
    S.st = o.st;
    for (const r of o.recs) S.recs.set(r.id, r);
    changed();
    return o.recs;
}

async function replaceAll(st, recs) {
    await tx('readwrite', (rs, ms) => {
        rs.clear();
        for (const r of recs) rs.put(r);
        ms.put(st, 'state');
    });
    S.st = st;
    S.recs = new Map(recs.map((r) => [r.id, r]));
    changed();
    navigator.storage?.persist?.().catch(() => {});
}

function stamp(st, r, prev) {
    const c = ++st.me.clock;
    st.vv[st.me.id] = c;
    r.o = st.me.id;
    r.c = c;
    r.t = Math.max(Date.now(), prev ? prev.t + 1 : 0);
    if (!r.id) r.id = `${st.me.id}.${c.toString(36)}`;
    return r;
}

const newState = (ledger) => ({
    schema: 1, ledger, me: { id: rid(6), clock: 0, seqs: {} }, vv: {}, peers: {}, backupAt: 0, createdAt: Date.now(),
});

export const ready = () => !!S.st?.ledger;
export const meId = () => S.st.me.id;
export const meDev = () => D.devById.get(S.st.me.id);

export async function createLedger({ ledgerName, nm, cd }) {
    const st = newState(rid(10));
    const recs = [];
    const add = (r) => recs.push(stamp(st, r));
    add({ id: 'L', k: 'l', nm: ledgerName });
    add({ id: st.me.id, k: 'd', nm, cd, pf: platform(), ct: Date.now() });
    DEFAULT_SUBJECTS.o.forEach((nm, ord) => add({ k: 's', nm, ty: 'o', ord, off: 0 }));
    DEFAULT_SUBJECTS.i.forEach((nm, ord) => add({ k: 's', nm, ty: 'i', ord, off: 0 }));
    await replaceAll(st, recs);
}

export async function adopt(p, { nm, cd, reuse }) {
    const st = newState(p.l);
    st.vv = { ...p.vv };
    const recs = new Map(p.r.map((r) => [r.id, r]));
    const old = reuse && recs.get(reuse);
    if (old) recs.set(old.id, stamp(st, { ...old, x: 1 }, old));
    if (!(p.kind === 'backup' && p.f === reuse)) st.peers[p.f] = { vv: { ...p.vv }, at: Date.now() };
    const mine = stamp(st, { id: st.me.id, k: 'd', nm, cd, pf: platform(), ct: Date.now() });
    recs.set(mine.id, mine);
    await replaceAll(st, [...recs.values()]);
}

export function saveVoucher({ id, d, s, a, m, r }) {
    return commit((st) => {
        const prev = id ? S.recs.get(id) : null;
        const v = prev ? { ...prev } : { k: 'v', u: st.me.id, ct: Date.now(), n: nextNo(st) };
        Object.assign(v, { d, s, a: a.trim(), m, r: r.trim() });
        delete v.x;
        return [stamp(st, v, prev)];
    }).then((recs) => recs[0]);
}

function nextNo(st) {
    const cd = D.devById.get(st.me.id)?.cd || 'X';
    st.me.seqs ||= {};
    st.me.seqs[cd] = Math.max(st.me.seqs[cd] || 0, D.maxSeq.get(cd) || 0) + 1;
    return `${cd}-${String(st.me.seqs[cd]).padStart(4, '0')}`;
}

export function setDeleted(id, del) {
    return commit((st) => {
        const prev = S.recs.get(id);
        const r = { ...prev };
        if (del) r.x = 1;
        else delete r.x;
        return [stamp(st, r, prev)];
    });
}

export function saveSubject({ id, nm, ty, off }) {
    return commit((st) => {
        const prev = id ? S.recs.get(id) : null;
        const ord = prev ? prev.ord : Math.max(-1, ...D.subjects.filter((x) => x.ty === ty).map((x) => x.ord)) + 1;
        const r = { ...(prev || { k: 's', ty, ord, off: 0 }) };
        if (nm !== undefined) r.nm = nm;
        if (off !== undefined) r.off = off ? 1 : 0;
        return [stamp(st, r, prev)];
    });
}

export function moveSubject(id, dir) {
    const sub = S.recs.get(id);
    const list = D.subjects.filter((x) => x.ty === sub.ty);
    const i = list.indexOf(sub);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return Promise.resolve();
    [list[i], list[j]] = [list[j], list[i]];
    return commit((st) => list.flatMap((x, ord) => (x.ord === ord ? [] : [stamp(st, { ...x, ord }, x)])));
}

export function deleteSubject(id) {
    return commit((st) => {
        const prev = S.recs.get(id);
        return [stamp(st, { ...prev, x: 1 }, prev)];
    });
}

export function updateMe({ nm, cd }) {
    return commit((st) => {
        const prev = S.recs.get(st.me.id);
        return [stamp(st, { ...prev, nm, cd }, prev)];
    });
}

export function renameLedger(nm) {
    return commit((st) => {
        const prev = S.recs.get('L');
        return [stamp(st, { ...prev, nm }, prev)];
    });
}

export function payloadFor(target) {
    const base = target && S.st.peers[target] ? { ...S.st.peers[target].vv } : {};
    return buildPayload(S.st, S.recs.values(), base);
}

export function backupPayload() {
    return { ...buildPayload(S.st, S.recs.values(), {}), app: 'shouzhi', kind: 'backup', at: Date.now() };
}

export async function receive(p) {
    const m = merge(S.recs, S.st.vv, p);
    const me = S.st.me.id;
    const myCd = meDev()?.cd;
    m.touched = m.put.filter((x) => {
        if (x.k !== 'v' || x.o === me) return false;
        const u = S.recs.get(x.id)?.u;
        return !!u && (u === me || D.devById.get(u)?.cd === myCd);
    });
    await commit((st) => {
        for (const o in m.vv) st.vv[o] = Math.max(st.vv[o] || 0, m.vv[o]);
        st.me.clock = Math.max(st.me.clock, p.vv[st.me.id] || 0);
        st.vv[st.me.id] = st.me.clock;
        if (p.f !== st.me.id && !(p.kind === 'backup' && D.devById.get(p.f)?.x)) {
            st.peers[p.f] = { vv: { ...p.vv }, at: Date.now() };
        }
        return m.put;
    });
    return m;
}

// Restore rewrites the snapshot's content as fresh edits from this device, so it beats newer local
// versions and also reaches the other phone on the next sync. Device records are never rolled back.
const FIELDS = { v: ['d', 's', 'a', 'm', 'r'], s: ['nm', 'ty', 'ord', 'off'], l: ['nm'] };
const same = (a, b) => !a.x === !b.x && FIELDS[a.k].every((f) => (a[f] || '') === (b[f] || ''));

export function ownFile(p) {
    if (p.f === S.st.me.id) return true;
    const d = D.devById.get(p.f);
    return !!d?.x && d.cd === meDev()?.cd;
}

export function restorePlan(p) {
    const put = [];
    const n = { back: 0, undo: 0, del: 0, set: 0 };
    const ids = new Set();
    for (const x of p.r) {
        ids.add(x.id);
        const l = S.recs.get(x.id);
        if (!FIELDS[x.k] || (l && same(x, l))) continue;
        put.push(x);
        if (x.k !== 'v') n.set++;
        else if (!x.x && (!l || l.x)) n.back++;
        else if (x.x && !l?.x) n.del++;
        else n.undo++;
    }
    return { put, n, kept: D.vouchers.filter((v) => !ids.has(v.id)).length };
}

export async function restore(p) {
    let plan;
    await commit((st) => {
        plan = restorePlan(p);
        plan.before = plan.put.map((x) => S.recs.get(x.id)).filter(Boolean);
        st.me.clock = Math.max(st.me.clock, p.vv?.[st.me.id] || 0);
        return plan.put.map(({ o, c, t, ...body }) => stamp(st, body, S.recs.get(body.id)));
    });
    return plan;
}

export const markBackup = () => commit((st) => ((st.backupAt = Date.now()), []));

// A QR code is one-way: a code shown right after a two-way exchange counts as received for the "待同步" hint only.
// Payload bases still use the peer's confirmed knowledge, so anything missed is simply sent again next time.
export const markSent = (id, c) => commit((st) => {
    const p = st.peers[id];
    if (p && c > Math.max(p.vv?.[st.me.id] || 0, p.sent || 0)) p.sent = c;
    return [];
});

export async function wipe() {
    db?.close();
    db = null;
    await new Promise((resolve) => {
        const q = indexedDB.deleteDatabase('shouzhi');
        q.onsuccess = q.onerror = q.onblocked = () => resolve();
    });
    localStorage.removeItem('shouzhi.draft');
}

function rebuild() {
    const subjects = [], vouchers = [], trash = [], devices = [];
    const subById = new Map(), devById = new Map(), byDate = new Map(), maxSeq = new Map();
    let ledgerName = '我们家的账本';
    for (const r of S.recs.values()) {
        if (r.k === 'v') {
            const m = /^(.+)-(\d+)$/.exec(r.n || '');
            if (m) maxSeq.set(m[1], Math.max(maxSeq.get(m[1]) || 0, +m[2]));
            if (r.x) trash.push(r);
            else {
                vouchers.push(r);
                if (!byDate.has(r.d)) byDate.set(r.d, []);
                byDate.get(r.d).push(r);
            }
        } else if (r.k === 's') {
            subById.set(r.id, r);
            if (!r.x) subjects.push(r);
        } else if (r.k === 'd') {
            devById.set(r.id, r);
            if (!r.x) devices.push(r);
        } else if (r.k === 'l') ledgerName = r.nm || ledgerName;
    }
    subjects.sort((a, b) => a.ord - b.ord || (a.id < b.id ? -1 : 1));
    vouchers.sort((a, b) => (a.d === b.d ? b.ct - a.ct : a.d < b.d ? 1 : -1));
    for (const list of byDate.values()) list.sort((a, b) => a.ct - b.ct);
    trash.sort((a, b) => b.t - a.t);
    devices.sort((a, b) => a.ct - b.ct);
    let unsynced = 0;
    let unsyncedSet = 0;
    if (S.st) {
        const me = S.st.me.id;
        const ack = Math.max(0, ...Object.values(S.st.peers).map((p) => Math.max(p.vv?.[me] || 0, p.sent || 0)));
        for (const r of S.recs.values()) {
            if (r.o !== me || r.c <= ack) continue;
            if (r.k === 'v') unsynced++;
            else unsyncedSet++;
        }
    }
    Object.assign(D, { subjects, vouchers, trash, devices, subById, devById, byDate, maxSeq, ledgerName, unsynced, unsyncedSet });
}

export const peerDevices = () => D.devices.filter((d) => d.id !== S.st.me.id);
export function devColor(id) {
    const d = D.devById.get(id);
    return Math.max(0, D.devices.findIndex((x) => x.id === id || (d && x.cd === d.cd))) % 4;
}

export function auxSuggest(sid) {
    const now = Date.now();
    const score = new Map();
    for (const v of D.vouchers) {
        if (v.s !== sid || !v.a) continue;
        score.set(v.a, (score.get(v.a) || 0) + Math.exp(-(now - v.ct) / 864e5 / 120) + 0.05);
    }
    return [...score].sort((a, b) => b[1] - a[1]).map((e) => e[0]);
}

export function memoSuggest(sid, aux) {
    const now = Date.now();
    const score = new Map();
    for (const v of D.vouchers) {
        if (!v.r) continue;
        const w = v.s === sid ? (v.a === aux ? 3 : 1.5) : 0.3;
        score.set(v.r, (score.get(v.r) || 0) + w * (Math.exp(-(now - v.ct) / 864e5 / 120) + 0.05));
    }
    return [...score].sort((a, b) => b[1] - a[1]).map((e) => e[0]);
}

export function recentAmounts(sid, aux) {
    const out = [];
    for (const v of D.vouchers) {
        if (v.s === sid && v.a === aux && !out.includes(v.m)) out.push(v.m);
        if (out.length === 3) break;
    }
    return out;
}

export function sums(from, to) {
    const r = { inc: 0, exp: 0, n: 0, bySub: new Map(), byDay: new Map() };
    for (const v of D.vouchers) {
        if (v.d < from) break;
        if (v.d > to) continue;
        const ty = D.subById.get(v.s)?.ty || 'o';
        if (ty === 'i') r.inc += v.m;
        else r.exp += v.m;
        r.n++;
        const s = r.bySub.get(v.s) || { sum: 0, n: 0, ty };
        s.sum += v.m;
        s.n++;
        r.bySub.set(v.s, s);
        const day = r.byDay.get(v.d) || { inc: 0, exp: 0 };
        day[ty === 'i' ? 'inc' : 'exp'] += v.m;
        r.byDay.set(v.d, day);
    }
    return r;
}
