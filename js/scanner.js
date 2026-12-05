export async function startCamera(video) {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('unsupported'), { name: 'NotSupportedError' });
    const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
    });
    video.srcObject = stream;
    await video.play().catch(() => {});
    return stream;
}

export function decodeLoop(video, onBytes) {
    const worker = new Worker('js/scan-worker.js');
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    let alive = true;
    let busy = false;
    let raf = 0;
    worker.onmessage = (e) => {
        busy = false;
        if (alive && e.data) onBytes(new Uint8Array(e.data));
    };
    const tick = () => {
        if (!alive) return;
        raf = requestAnimationFrame(tick);
        if (busy || video.readyState < 2 || !video.videoWidth) return;
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        const s = Math.floor(Math.min(vw, vh) * 0.82);
        const d = Math.min(s, 720);
        if (canvas.width !== d) canvas.width = canvas.height = d;
        ctx.drawImage(video, (vw - s) >> 1, (vh - s) >> 1, s, s, 0, 0, d, d);
        const img = ctx.getImageData(0, 0, d, d);
        busy = true;
        worker.postMessage({ buf: img.data.buffer, w: d, h: d }, [img.data.buffer]);
    };
    raf = requestAnimationFrame(tick);
    return () => {
        alive = false;
        cancelAnimationFrame(raf);
        worker.terminate();
    };
}

export function cameraError(e) {
    if (e?.name === 'NotAllowedError' || e?.name === 'SecurityError') {
        return /iPhone|iPad/.test(navigator.userAgent)
            ? '没有相机权限：请到 设置 › Safari › 相机，选择「允许」后重试'
            : '没有相机权限：请在浏览器的网站设置中允许使用相机';
    }
    if (e?.name === 'NotFoundError' || e?.name === 'OverconstrainedError') return '没有找到可用的摄像头，可以改用文件同步';
    if (e?.name === 'NotSupportedError') return '当前浏览器不支持相机（需要通过 HTTPS 打开），可以改用文件同步';
    return `相机启动失败：${e?.message || e}`;
}
