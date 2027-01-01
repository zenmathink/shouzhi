// Sync protocol: delta-state records + version vectors, carried over QR frames or files.
//
// Record: { id, k: 'v'|'s'|'d'|'l', o: origin device, c: origin clock, t: modified ms, x?: deleted, ...fields }
// Payload: { v: 1, l: ledger, f: sender, vv: sender knowledge, b: assumed receiver knowledge, r: records, h?: 1 when the
// sender has just received the receiver's data, so scanning this code completes the exchange }

const MAGIC = 0x5a;
const CHUNK = 280;

export function buildPayload(st, recs, base) {
    const r = [];
    for (const x of recs) if (x.c > (base[x.o] || 0)) r.push(x);
    return { v: 1, l: st.ledger, f: st.me.id, vv: { ...st.vv, [st.me.id]: st.me.clock }, b: base, r };
}

const wins = (a, b) => a.t > b.t || (a.t === b.t && (a.o > b.o || (a.o === b.o && a.c > b.c)));

export function merge(local, vv, p) {
    const put = [];
    const conflicts = [];
    const stats = { add: 0, upd: 0, del: 0 };
    for (const x of p.r) {
        const l = local.get(x.id);
        if (l && l.o === x.o && l.c === x.c) continue;
        const concurrent = !!l && (p.vv[l.o] || 0) < l.c && (vv[x.o] || 0) < x.c;
        if (l && !wins(x, l)) {
            if (concurrent && x.k === 'v') conflicts.push({ keep: l, drop: x });
            continue;
        }
        if (concurrent && x.k === 'v') conflicts.push({ keep: x, drop: l });
        put.push(x);
        if (x.k !== 'v') continue;
        if (!l || (l.x && !x.x)) stats.add += x.x ? 0 : 1;
        else if (x.x && !l.x) stats.del++;
        else if (!x.x) stats.upd++;
    }
    const next = { ...vv };
    let complete = true;
    for (const o in p.b) if ((vv[o] || 0) < p.b[o]) complete = false;
    for (const o in p.vv) {
        if ((vv[o] || 0) >= (p.b[o] || 0)) next[o] = Math.max(vv[o] || 0, p.vv[o]);
    }
    return { put, vv: next, stats, conflicts, complete };
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v) => (Number.isFinite(v) ? v : 0);

function clean(r) {
    if (!r || typeof r.id !== 'string' || !r.id || r.id.length > 40) return null;
    if (typeof r.o !== 'string' || !Number.isSafeInteger(r.c) || r.c < 1 || !Number.isFinite(r.t)) return null;
    const b = { id: r.id, k: r.k, o: r.o, c: r.c, t: r.t };
    if (r.x) b.x = 1;
    switch (r.k) {
        case 'v':
            if (!DATE.test(r.d) || typeof r.s !== 'string' || !Number.isSafeInteger(r.m)) return null;
            return { ...b, n: str(r.n, 24), d: r.d, s: r.s, a: str(r.a, 60), m: r.m, r: str(r.r, 120), u: str(r.u, 24), ct: num(r.ct) };
        case 's':
            return { ...b, nm: str(r.nm, 12) || '未命名', ty: r.ty === 'i' ? 'i' : 'o', ord: num(r.ord), off: r.off ? 1 : 0 };
        case 'd':
            return { ...b, nm: str(r.nm, 12), cd: str(r.cd, 3), pf: str(r.pf, 12), ct: num(r.ct) };
        case 'l':
            return { ...b, nm: str(r.nm, 24) };
    }
    return null;
}

function counts(o) {
    const out = {};
    if (o && typeof o === 'object') for (const k in o) if (Number.isSafeInteger(o[k]) && o[k] > 0) out[k] = o[k];
    return out;
}

export function check(p) {
    if (!p || p.v !== 1 || typeof p.l !== 'string' || typeof p.f !== 'string' || !Array.isArray(p.r)) {
        throw new Error('这不是收支账本的数据');
    }
    return { v: 1, l: p.l, f: p.f, vv: counts(p.vv), b: counts(p.b), r: p.r.map(clean).filter(Boolean), kind: p.kind, at: p.at, h: p.h ? 1 : 0 };
}

const pipe = async (bytes, ts) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(ts)).arrayBuffer());

export async function toFrames(payload) {
    const raw = new TextEncoder().encode(JSON.stringify(payload));
    const z = typeof CompressionStream === 'function' ? 1 : 0;
    const body = z ? await pipe(raw, new CompressionStream('deflate')) : raw;
    const total = Math.max(1, Math.ceil(body.length / CHUNK));
    if (total > 255) return null;
    const sid = (Math.random() * 65536) | 0;
    const frames = [];
    for (let i = 0; i < total; i++) {
        const part = body.subarray(i * CHUNK, (i + 1) * CHUNK);
        const f = new Uint8Array(6 + part.length);
        f.set([MAGIC, 0x10 | z, sid >> 8, sid & 255, i, total]);
        f.set(part, 6);
        frames.push(f);
    }
    return frames;
}

export class Collector {
    constructor() {
        this.sid = -1;
        this.total = 0;
        this.got = 0;
        this.parts = [];
    }

    add(f) {
        if (f.length < 7 || f[0] !== MAGIC || f[1] >> 4 !== 1 || !f[5] || f[4] >= f[5]) return null;
        const sid = (f[2] << 8) | f[3];
        if (sid !== this.sid || f[5] !== this.total) {
            Object.assign(this, { sid, total: f[5], got: 0, parts: new Array(f[5]), z: f[1] & 1 });
        }
        if (!this.parts[f[4]]) {
            this.parts[f[4]] = f.slice(6);
            this.got++;
        }
        return { got: this.got, total: this.total, done: this.got === this.total };
    }

    async payload() {
        const body = new Uint8Array(this.parts.reduce((n, p) => n + p.length, 0));
        let o = 0;
        for (const p of this.parts) {
            body.set(p, o);
            o += p.length;
        }
        if (this.z && typeof DecompressionStream !== 'function') throw new Error('浏览器版本过旧，请升级系统或改用文件同步');
        const raw = this.z ? await pipe(body, new DecompressionStream('deflate')) : body;
        return check(JSON.parse(new TextDecoder().decode(raw)));
    }
}
