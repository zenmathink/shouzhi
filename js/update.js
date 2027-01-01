import { toast } from './ui.js';

// A release is a new VERSION in sw.js: the browser downloads it in the background, the user decides when to switch.
let reg;

const apply = () => reg.waiting?.postMessage('skip');
const offer = () => toast('新版本已就绪', { action: '立即更新', ms: 0, onAction: apply });

function watch(w) {
    if (!w || !reg.active) return; // the very first install is not an update
    w.addEventListener('statechange', () => w.state === 'installed' && offer(), { once: true });
}

// The oldest cache is the running version: a new one deletes the others when it takes over.
const version = async () => (await self.caches?.keys().catch(() => []))?.find((k) => k.startsWith('shouzhi-'))?.slice(8);

export async function versionText() {
    const v = await version();
    return v ? `${v} · ${reg?.waiting ? '新版本已就绪，点此更新' : '点此检查更新'}` : '开发版';
}

// Whichever way the new version was switched on, say so once.
async function announce() {
    const v = await version();
    const last = localStorage.getItem('shouzhi.ver');
    if (!v || v === last) return;
    localStorage.setItem('shouzhi.ver', v);
    if (last) toast(`已更新到 ${v}`);
}

export function registerSW() {
    const sw = navigator.serviceWorker;
    sw?.register('./sw.js').then((r) => {
        reg = r;
        let live = !!reg.active; // the first install takes over without a reload, every later one reloads
        sw.addEventListener('controllerchange', () => {
            if (live) location.reload();
            live = true;
        });
        if (reg.waiting) offer();
        watch(reg.installing);
        reg.addEventListener('updatefound', () => watch(reg.installing));
        document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && reg.update().catch(() => {}));
    }).catch(() => {});
    announce();
}

export async function checkUpdate() {
    if (!reg) return toast('当前为开发版本');
    if (reg.waiting) return apply();
    toast('正在检查更新…', { ms: 0 });
    const ok = await reg.update().then(() => true, () => false);
    const w = reg.installing;
    if (w) {
        toast('发现新版本，正在下载…', { ms: 0 });
        w.addEventListener('statechange', () => w.state === 'redundant' && toast('下载没有完成，请过几分钟再试'), { once: true });
    } else if (!reg.waiting) toast(ok ? '已是最新版本' : '检查失败，请联网后再试');
}
