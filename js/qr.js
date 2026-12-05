// QR Code encoder: byte mode, error correction L/M, versions 1–40 (ISO/IEC 18004).

const ECC_PER_BLOCK = {
    L: [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    M: [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
};
const BLOCKS = {
    L: [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    M: [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
};
const FORMAT = { L: 1, M: 0 };

const MASKS = [
    (x, y) => (x + y) % 2 === 0,
    (x, y) => y % 2 === 0,
    (x, y) => x % 3 === 0,
    (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
    (x, y) => (x * y) % 2 + (x * y) % 3 === 0,
    (x, y) => ((x * y) % 2 + (x * y) % 3) % 2 === 0,
    (x, y) => (((x + y) % 2) + (x * y) % 3) % 2 === 0,
];

function rawModules(ver) {
    let n = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
        const a = Math.floor(ver / 7) + 2;
        n -= (25 * a - 10) * a - 55;
        if (ver >= 7) n -= 36;
    }
    return n;
}

const dataCodewords = (ver, ecl) => (rawModules(ver) >>> 3) - ECC_PER_BLOCK[ecl][ver] * BLOCKS[ecl][ver];

function gfMul(x, y) {
    let z = 0;
    for (let i = 7; i >= 0; i--) {
        z = (z << 1) ^ ((z >>> 7) * 0x11d);
        z ^= ((y >>> i) & 1) * x;
    }
    return z;
}

function rsDivisor(degree) {
    const r = new Array(degree).fill(0);
    r[degree - 1] = 1;
    let root = 1;
    for (let i = 0; i < degree; i++) {
        for (let j = 0; j < degree; j++) {
            r[j] = gfMul(r[j], root);
            if (j + 1 < degree) r[j] ^= r[j + 1];
        }
        root = gfMul(root, 2);
    }
    return r;
}

function rsRemainder(data, div) {
    const r = new Array(div.length).fill(0);
    for (const b of data) {
        const f = b ^ r.shift();
        r.push(0);
        for (let i = 0; i < r.length; i++) r[i] ^= gfMul(div[i], f);
    }
    return r;
}

function interleave(words, ver, ecl) {
    const nb = BLOCKS[ecl][ver];
    const ecc = ECC_PER_BLOCK[ecl][ver];
    const raw = rawModules(ver) >>> 3;
    const short = nb - (raw % nb);
    const shortLen = Math.floor(raw / nb);
    const div = rsDivisor(ecc);
    const blocks = [];
    for (let i = 0, k = 0; i < nb; i++) {
        const len = shortLen - ecc + (i < short ? 0 : 1);
        const dat = words.slice(k, k + len);
        k += len;
        const e = rsRemainder(dat, div);
        if (i < short) dat.push(0);
        blocks.push(dat.concat(e));
    }
    const out = [];
    for (let i = 0; i < blocks[0].length; i++) {
        for (let j = 0; j < nb; j++) if (i !== shortLen - ecc || j >= short) out.push(blocks[j][i]);
    }
    return out;
}

function penalty(mod, size) {
    let score = 0;
    const hist = [0, 0, 0, 0, 0, 0, 0];
    const push = (run) => {
        if (hist[0] === 0) run += size;
        hist.pop();
        hist.unshift(run);
    };
    const finders = () => {
        const n = hist[1];
        const core = n > 0 && hist[2] === n && hist[3] === n * 3 && hist[4] === n && hist[5] === n;
        return (core && hist[0] >= n * 4 && hist[6] >= n ? 1 : 0) + (core && hist[6] >= n * 4 && hist[0] >= n ? 1 : 0);
    };
    for (const at of [(i, j) => mod[i * size + j], (i, j) => mod[j * size + i]]) {
        for (let i = 0; i < size; i++) {
            let color = 0;
            let run = 0;
            hist.fill(0);
            for (let j = 0; j < size; j++) {
                if (at(i, j) === color) {
                    run++;
                    if (run === 5) score += 3;
                    else if (run > 5) score++;
                } else {
                    push(run);
                    if (!color) score += finders() * 40;
                    color = at(i, j);
                    run = 1;
                }
            }
            if (color) {
                push(run);
                run = 0;
            }
            push(run + size);
            score += finders() * 40;
        }
    }
    for (let y = 0; y < size - 1; y++) {
        for (let x = 0; x < size - 1; x++) {
            const c = mod[y * size + x];
            if (c === mod[y * size + x + 1] && c === mod[(y + 1) * size + x] && c === mod[(y + 1) * size + x + 1]) score += 3;
        }
    }
    let dark = 0;
    for (const m of mod) dark += m;
    const total = size * size;
    return score + (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
}

export function encode(data, ecl = 'L', minVer = 1) {
    let ver = minVer;
    for (; ver <= 40; ver++) {
        if (4 + (ver < 10 ? 8 : 16) + data.length * 8 <= dataCodewords(ver, ecl) * 8) break;
    }
    if (ver > 40) throw new RangeError('QR data too long');
    const cap = dataCodewords(ver, ecl) * 8;

    const bits = [];
    const put = (v, n) => {
        for (let i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1);
    };
    put(4, 4);
    put(data.length, ver < 10 ? 8 : 16);
    for (const b of data) put(b, 8);
    put(0, Math.min(4, cap - bits.length));
    put(0, (8 - (bits.length % 8)) % 8);
    for (let pad = 0xec; bits.length < cap; pad ^= 0xec ^ 0x11) put(pad, 8);
    const words = [];
    for (let i = 0; i < bits.length; i += 8) {
        let w = 0;
        for (let j = 0; j < 8; j++) w = (w << 1) | bits[i + j];
        words.push(w);
    }

    const size = ver * 4 + 17;
    const mod = new Uint8Array(size * size);
    const fn = new Uint8Array(size * size);
    const set = (x, y, dark) => {
        mod[y * size + x] = dark ? 1 : 0;
        fn[y * size + x] = 1;
    };

    for (let i = 0; i < size; i++) {
        set(6, i, i % 2 === 0);
        set(i, 6, i % 2 === 0);
    }
    for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
        for (let dy = -4; dy <= 4; dy++) {
            for (let dx = -4; dx <= 4; dx++) {
                const d = Math.max(Math.abs(dx), Math.abs(dy));
                const x = cx + dx;
                const y = cy + dy;
                if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4);
            }
        }
    }
    if (ver > 1) {
        const n = Math.floor(ver / 7) + 2;
        const step = Math.floor((ver * 8 + n * 3 + 5) / (n * 4 - 4)) * 2;
        const pos = [6];
        for (let p = size - 7; pos.length < n; p -= step) pos.splice(1, 0, p);
        for (let i = 0; i < n; i++) {
            for (let j = 0; j < n; j++) {
                if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) continue;
                for (let dy = -2; dy <= 2; dy++) {
                    for (let dx = -2; dx <= 2; dx++) set(pos[i] + dx, pos[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
                }
            }
        }
    }

    const drawFormat = (mask) => {
        const data5 = (FORMAT[ecl] << 3) | mask;
        let rem = data5;
        for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
        const b = ((data5 << 10) | rem) ^ 0x5412;
        const bit = (i) => (b >>> i) & 1;
        for (let i = 0; i <= 5; i++) set(8, i, bit(i));
        set(8, 7, bit(6));
        set(8, 8, bit(7));
        set(7, 8, bit(8));
        for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
        for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
        for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
        set(8, size - 8, 1);
    };
    drawFormat(0);

    if (ver >= 7) {
        let rem = ver;
        for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
        const b = (ver << 12) | rem;
        for (let i = 0; i < 18; i++) {
            const dark = (b >>> i) & 1;
            const a = size - 11 + (i % 3);
            const c = Math.floor(i / 3);
            set(a, c, dark);
            set(c, a, dark);
        }
    }

    const all = interleave(words, ver, ecl);
    for (let right = size - 1, i = 0; right >= 1; right -= 2) {
        if (right === 6) right = 5;
        for (let v = 0; v < size; v++) {
            for (let j = 0; j < 2; j++) {
                const x = right - j;
                const y = ((right + 1) & 2) === 0 ? size - 1 - v : v;
                if (!fn[y * size + x] && i < all.length * 8) {
                    mod[y * size + x] = (all[i >>> 3] >>> (7 - (i & 7))) & 1;
                    i++;
                }
            }
        }
    }

    const applyMask = (m) => {
        const f = MASKS[m];
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) if (!fn[y * size + x] && f(x, y)) mod[y * size + x] ^= 1;
        }
    };
    let best = 0;
    let min = Infinity;
    for (let m = 0; m < 8; m++) {
        applyMask(m);
        drawFormat(m);
        const p = penalty(mod, size);
        if (p < min) {
            min = p;
            best = m;
        }
        applyMask(m);
    }
    applyMask(best);
    drawFormat(best);
    return { size, mod, ver };
}

export function toPath({ size, mod }, quiet = 4) {
    let d = '';
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            if (!mod[y * size + x]) continue;
            let run = 1;
            while (x + run < size && mod[y * size + x + run]) run++;
            d += `M${x + quiet} ${y + quiet}h${run}v1h${-run}z`;
            x += run - 1;
        }
    }
    return d;
}
