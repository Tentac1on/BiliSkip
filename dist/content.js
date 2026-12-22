"use strict";
const models = {
    Gemini: 'gemini-3.5-flash-lite',
    Qwen: 'qwen3.5-flash',
    DeepSeek: 'deepseek-flash',
    Custom: ''
};
function route(url) {
    const u = new URL(url), bv = u.pathname.match(/^\/video\/(BV[a-zA-Z0-9]+)(?:\/|$)/)?.[1];
    const p = Number(u.searchParams.get('p') || 1);
    return bv && Number.isSafeInteger(p) && p > 0 ? { bv, p } : null;
}
function customTarget(value, protocol = 'chat', full = false) {
    let url;
    try {
        url = new URL(value.trim());
    }
    catch {
        throw Error('请填写完整的 API 地址');
    }
    const local = ['localhost', '127.0.0.1'].includes(url.hostname);
    if (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))
        throw Error('远程 API 必须使用 HTTPS');
    if (url.username || url.password || url.search || url.hash)
        throw Error('地址中不能包含账号、密钥、查询参数或锚点');
    const suffix = protocol === 'messages' ? '/messages' : '/chat/completions';
    if (!full) {
        const path = url.pathname.replace(/\/+$/, '') || '/v1';
        url.pathname = path.endsWith(suffix) ? path : path + suffix;
    }
    // Chrome host match patterns scope grants by scheme and hostname, independent of port.
    return { url: url.href, permission: url.protocol + '//' + url.hostname + '/*', local };
}
function attach(video, segments, notice, valid, offer) {
    const handled = new Set();
    let active;
    let remove = () => { };
    function clear() {
        active = undefined;
        remove();
        remove = () => { };
    }
    function inside(s) {
        return valid() && !video.seeking && video.currentTime >= s.start && video.currentTime < s.end && s.end <= video.duration;
    }
    function skip(s) {
        if (!inside(s))
            return;
        const t = video.currentTime;
        clear();
        handled.add(s);
        video.currentTime = s.end;
        notice(Math.round(s.end - t), () => { if (valid())
            video.currentTime = t; });
    }
    function key(e) {
        if (!active || e.key !== 'Enter' || e.repeat || e.isComposing || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey)
            return;
        if (e.composedPath().some((el) => el.isContentEditable || el.closest?.('input,textarea,select,button,a[href],[role="textbox"],[role="button"]')))
            return;
        if (!inside(active))
            return;
        e.preventDefault();
        e.stopImmediatePropagation();
        skip(active);
    }
    function check() {
        if (active && !inside(active))
            clear();
        if (!valid() || video.seeking || video.ended || active)
            return;
        const s = segments.find(a => !handled.has(a) && inside(a));
        if (!s)
            return;
        if (s.kind === 'paid') {
            if (!video.paused)
                skip(s);
            return;
        }
        active = s;
        remove = offer(() => skip(s), () => { handled.add(s); clear(); }, s.kind);
    }
    video.addEventListener('timeupdate', check);
    video.addEventListener('seeking', clear);
    document.addEventListener?.('keydown', key, true);
    return () => {
        clear();
        video.removeEventListener('timeupdate', check);
        video.removeEventListener('seeking', clear);
        document.removeEventListener?.('keydown', key, true);
    };
}
// Never bridge even a short gap of unmarked content.
function bridgeGaps(segments, duration) {
    const merged = [];
    for (const s of [...segments].sort((a, b) => a.start - b.start)) {
        const prev = merged.at(-1);
        if (prev && prev.kind === s.kind && s.start <= prev.end)
            prev.end = Math.max(prev.end, s.end);
        else
            merged.push({ ...s });
    }
    const only = merged[0];
    if (merged.length === 1 && only.kind === 'paid' && only.start === 0 && only.end === duration)
        only.kind = 'sponsored';
    return merged;
}
function progressBar(video) {
    const root = video.closest('#bilibili-player, #bilibiliPlayer, .bpx-player-container') || document;
    return root.querySelector('.bpx-player-progress-schedule') ||
        root.querySelector('.bpx-player-progress-wrap') ||
        root.querySelector('.bpx-player-progress, .bilibili-player-video-progress');
}
function drawMarkers(video, segments, duration, valid) {
    if (!segments.length || !video.closest)
        return () => { };
    let layer;
    function refresh() {
        const bar = progressBar(video);
        if (!valid() || !bar) {
            layer?.remove();
            layer = undefined;
            return;
        }
        if (layer?.parentElement === bar)
            return;
        layer?.remove();
        layer = document.createElement('div');
        layer.setAttribute('aria-hidden', 'true');
        layer.style.cssText = 'position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);height:4px;z-index:8;pointer-events:none;overflow:hidden';
        for (const s of segments) {
            const mark = document.createElement('div');
            mark.style.cssText = 'position:absolute;top:0;height:100%;background:#22dc76;pointer-events:none;min-width:1px';
            mark.style.background = s.kind === 'paid' ? '#22dc76' : '#ffcf32';
            mark.style.left = 100 * s.start / duration + '%';
            mark.style.width = 100 * (s.end - s.start) / duration + '%';
            layer.append(mark);
        }
        bar.append(layer);
    }
    refresh();
    const timer = setInterval(refresh, 700);
    return () => { clearInterval(timer); layer?.remove(); };
}
// Fetch only the current video's DASH audio in the page's network context.
async function decodeTrack(bv, cid, duration) {
    const response = await fetch('https://api.bilibili.com/x/player/playurl?bvid=' + bv + '&cid=' + cid + '&fnval=16&fnver=0&fourk=1', { credentials: 'include', signal: AbortSignal.timeout(9000) });
    const json = await response.json();
    if (json.code !== 0)
        throw Error('B 站音轨接口错误 ' + json.code);
    const tracks = (json.data?.dash?.audio || []).sort((a, b) => a.bandwidth - b.bandwidth);
    if (!tracks.length)
        throw Error('没有可用的独立音轨');
    const urls = new Set();
    for (const track of tracks) {
        for (const src of [track.baseUrl || track.base_url, ...(track.backupUrl || track.backup_url || [])]) {
            if (typeof src === 'string' && /^https:\/\/[\w.-]+\.(bilivideo\.com|bilivideo\.cn|hdslb\.com)(:\d+)?\//i.test(src))
                urls.add(src);
        }
    }
    if (!urls.size)
        throw Error('未找到支持的音频地址');
    let reason = '音轨下载失败';
    for (const src of [...urls].slice(0, 3)) {
        try {
            const res = await fetch(src, { credentials: 'omit', signal: AbortSignal.timeout(18000) });
            if (!res.ok)
                throw Error('音轨 HTTP ' + res.status);
            if (Number(res.headers.get('Content-Length')) > 64000000)
                throw Error('音轨文件过大');
            const context = new OfflineAudioContext(1, 1, 8000);
            const buffer = await context.decodeAudioData(await res.arrayBuffer());
            if (Math.abs(buffer.duration - duration) > 3)
                throw Error('音轨与视频时长不符');
            return buffer;
        }
        catch (e) {
            reason = e instanceof TypeError ? '音轨下载失败，请检查网络或跨域限制' : e.message;
        }
    }
    throw Error(reason);
}
function encodeWave(buffer, start, end) {
    const rate = buffer.sampleRate, lo = Math.round(start * rate), hi = Math.min(buffer.length, Math.round(end * rate));
    if (hi <= lo)
        throw Error('音频分段为空');
    const bytes = new Uint8Array(44 + (hi - lo) * 2), view = new DataView(bytes.buffer);
    const str = (i, s) => { for (const ch of s)
        bytes[i++] = ch.charCodeAt(0); };
    const u32 = (i, n) => view.setUint32(i, n, true);
    const u16 = (i, n) => view.setUint16(i, n, true);
    str(0, 'RIFF');
    u32(4, bytes.length - 8);
    str(8, 'WAVEfmt ');
    u32(16, 16);
    u16(20, 1);
    u16(22, 1);
    u32(24, rate);
    u32(28, rate * 2);
    u16(32, 2);
    u16(34, 16);
    str(36, 'data');
    u32(40, bytes.length - 44);
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
    for (let i = lo; i < hi; i++) {
        let sample = 0;
        for (const ch of channels)
            sample += ch[i];
        view.setInt16(44 + 2 * (i - lo), Math.max(-1, Math.min(1, sample / channels.length)) * 32767, true);
    }
    const chunks = [];
    for (let i = 0; i < bytes.length; i += 24576)
        chunks.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 24576))));
    return chunks.join('');
}
let decoded;
async function audioPart(msg) {
    const token = generation;
    if (identity() !== msg.id || !Number.isSafeInteger(msg.cid))
        throw Error('视频已切换');
    statusText = '字幕不足，正在识别音频…';
    const buf = decoded || await decodeTrack(route(location.href).bv, msg.cid, msg.duration);
    if (token !== generation || identity() !== msg.id)
        throw Error('视频已切换');
    decoded = buf; // Released by update() after the final review or a route change.
    return { data: encodeWave(buf, msg.start, msg.end) };
}
chrome.runtime.onMessage.addListener((msg, _, reply) => {
    if (msg.type !== 'audioPart')
        return;
    audioPart(msg).then(value => reply(value)).catch(e => reply({ error: e.message }));
    return true;
});
let statusText = '等待播放器', active = '', generation = 0;
let current = null;
let detach = () => { }, toast;
function panel(optional = false) {
    toast?.remove();
    const el = document.createElement(optional ? 'div' : 'button');
    toast = el;
    if (!optional)
        el.setAttribute?.('type', 'button');
    el.style.cssText = 'position:fixed;right:0;bottom:0;margin:0;z-index:2147483647;border:none;background:#142539;color:white;font:15px sans-serif;padding:10px 16px;border-radius:10px 0 0 10px;cursor:pointer';
    const video = current;
    function position() {
        if (!el.isConnected || !video || video !== current)
            return;
        const host = document.fullscreenElement || document.body;
        if (el.parentElement !== host)
            host.append(el);
        const box = video.getBoundingClientRect();
        const bar = progressBar(video)?.getBoundingClientRect();
        const y = bar && bar.width > 0 && bar.top > box.top && bar.top <= box.bottom ? bar.top : box.bottom - 52;
        el.style.right = (window.innerWidth - box.right) + 'px';
        el.style.bottom = (window.innerHeight - y + 10) + 'px';
        el.style.visibility = box.width && box.height ? 'visible' : 'hidden';
        requestAnimationFrame(position);
    }
    ;
    (document.fullscreenElement || document.body).append(el);
    position();
    return el;
}
function notice(seconds, undo) {
    const el = panel();
    el.textContent = '已跳过 ' + seconds + ' 秒　·　撤销';
    el.onclick = () => { undo(); el.remove(); };
    setTimeout(() => el.remove(), 8000);
}
function offer(skip, stay, kind) {
    const el = panel(true);
    const action = document.createElement('button');
    action.type = 'button';
    const label = kind === 'sponsored' ? '整期商业合作' : kind === 'integrated' ? '含正片的植入' : '推荐内容';
    action.textContent = label + '　跳过 ↵ Enter';
    action.style.cssText = 'border:0;background:transparent;color:#ffdb62;font:inherit;cursor:pointer';
    action.onclick = skip;
    el.append(action);
    const keep = document.createElement('button');
    keep.type = 'button';
    keep.textContent = '继续看';
    keep.style.cssText = 'margin-left:14px;padding:3px 8px;color:#fff;background:#33475d;border:0;border-radius:6px;cursor:pointer';
    keep.onclick = e => { e.stopPropagation(); stay(); };
    el.append(keep);
    return () => el.remove();
}
function player() {
    return document.querySelector('#bilibili-player video, .bpx-player-video-wrap video, #bilibiliPlayer video');
}
function identity() {
    const r = route(location.href);
    return r ? r.bv + ':' + r.p : '';
}
function update(force = false, review = false) {
    const id = identity(), v = player();
    if (!force && active === id && current === v)
        return;
    active = id;
    current = v;
    const token = ++generation;
    decoded = undefined;
    detach();
    toast?.remove();
    statusText = '等待普通视频播放器';
    if (!v || !id)
        return;
    statusText = '正在获取字幕并分析…';
    const valid = () => generation === token && identity() === id && player() === v;
    chrome.runtime.sendMessage({ type: 'analyze', review, url: location.origin + location.pathname + '?p=' + route(location.href).p }).then((res) => {
        if (!valid())
            return;
        decoded = undefined;
        statusText = res.message;
        if (!res.segments)
            return;
        statusText = res.warning || (res.source === 'cloud' && !res.verified ? '社区候选，仅可手动跳过' : res.segments.length ? '识别成功' : '识别完成，未发现广告');
        const ready = () => valid() && Math.abs(v.duration - res.duration) < 3;
        const segments = bridgeGaps(res.segments, res.duration);
        const stop = attach(v, segments, notice, ready, offer);
        const clear = drawMarkers(v, segments, res.duration, ready);
        detach = () => { stop(); clear(); };
    }).catch(() => { if (valid()) {
        decoded = undefined;
        statusText = '连接失败，请刷新页面';
    } });
}
chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (msg.type === 'status')
        reply(statusText);
    if (msg.type === 'review') {
        update(true, true);
        reply(statusText);
    }
    if (msg.type === 'reload') {
        update(true);
        reply(statusText);
    }
});
setInterval(update, 600);
update();
// Retry using the open page's Bilibili session. Only return caption metadata.
chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (msg.type !== 'tracks')
        return;
    if (msg.bv !== route(location.href)?.bv || !Number.isSafeInteger(msg.cid)) {
        reply({ error: '页面已切换' });
        return;
    }
    fetch('https://api.bilibili.com/x/player/wbi/v2?bvid=' + msg.bv + '&cid=' + msg.cid, {
        credentials: 'include', signal: AbortSignal.timeout(8000)
    }).then(r => r.json()).then(json => {
        reply(json.code === 0 ? { subtitle: json.data?.subtitle } : { error: '网页接口 ' + json.code });
    }).catch(() => reply({ error: '网页接口不可用' }));
    return true;
});
