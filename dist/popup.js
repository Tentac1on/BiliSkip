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
function bindHelp() {
    let current;
    let pinned = false;
    const tipFor = (button) => document.getElementById(button.getAttribute('aria-controls'));
    function close() {
        if (!current)
            return;
        tipFor(current).hidden = true;
        current.setAttribute('aria-expanded', 'false');
        current = undefined;
        pinned = false;
    }
    function show(button) {
        if (current === button)
            return;
        close();
        current = button;
        button.setAttribute('aria-expanded', 'true');
        const tip = tipFor(button), rect = button.getBoundingClientRect();
        tip.hidden = false;
        const center = rect.left + rect.width / 2;
        const left = Math.max(10, Math.min(center - tip.offsetWidth / 2, document.body.clientWidth - tip.offsetWidth - 10));
        const above = rect.top - tip.offsetHeight - 7;
        tip.style.left = left + 'px';
        tip.style.setProperty('--arrow', center - left - 5 + 'px');
        tip.classList.toggle('below', above < 6);
        tip.style.top = (above < 6 ? rect.bottom + 7 : above) + 'px';
    }
    for (const button of document.querySelectorAll('.help')) {
        button.onmouseenter = () => { if (!pinned)
            show(button); };
        button.onmouseleave = () => { if (current === button && !pinned)
            close(); };
        button.onfocus = () => { if (button.matches(':focus-visible'))
            show(button); };
        button.onblur = () => { if (current === button)
            close(); };
        button.onclick = () => {
            if (current === button && pinned) {
                close();
                return;
            }
            show(button);
            pinned = true;
        };
    }
    document.addEventListener('pointerdown', event => {
        if (current && !current.contains(event.target) && !tipFor(current).contains(event.target))
            close();
    });
    document.addEventListener('keydown', event => {
        if (current && event.key === 'Escape') {
            event.preventDefault();
            close();
        }
    });
    window.addEventListener('scroll', close);
    window.addEventListener('resize', close);
}
async function init() {
    bindHelp();
    const input = (id) => document.getElementById(id);
    const enabled = input('enabled'), provider = input('provider'), model = input('model'), key = input('key'), label = input('status');
    const audio = input('audio'), audioKey = input('audioKey');
    function showKey() { input('extra').hidden = !audio.checked || provider.value === 'Gemini'; }
    audio.onchange = showKey;
    const { config: c } = await chrome.storage.local.get('config');
    const share = input('share');
    input('mode').value = c?.mode || 'smart';
    share.checked = c?.upload === true;
    enabled.checked = !!c?.enabled;
    provider.value = c?.provider || 'Gemini';
    model.value = c?.model ?? models.Gemini;
    key.value = c?.key || '';
    audio.checked = c?.audio !== false;
    audioKey.value = c?.audioKey || '';
    showKey();
    const endpoint = input('endpoint'), protocol = input('protocol'), full = input('full'), error = input('error');
    endpoint.value = c?.endpoint || '';
    protocol.value = c?.protocol || 'chat';
    full.checked = !!c?.full;
    const target = () => customTarget(endpoint.value, protocol.value, full.checked);
    function preview() {
        error.textContent = '';
        input('custom').hidden = provider.value !== 'Custom';
        if (provider.value !== 'Custom')
            return;
        try {
            const t = target();
            input('preview').textContent = '请求地址 ' + t.url + (t.local ? '（本机可留空密钥）' : '。请确认你信任该服务。');
        }
        catch (e) {
            input('preview').textContent = e.message;
        }
    }
    function resetTarget() { key.value = ''; preview(); }
    endpoint.oninput = protocol.onchange = full.onchange = resetTarget;
    provider.onchange = () => { model.value = models[provider.value]; resetTarget(); showKey(); };
    preview();
    async function refresh() {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        label.textContent = await chrome.tabs.sendMessage(tab.id, { type: 'status' }).catch(() => '请打开或刷新 B 站视频页');
    }
    input('review').onclick = async () => {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        label.textContent = await chrome.tabs.sendMessage(tab.id, { type: 'review' }).catch(() => '请先刷新视频页');
    };
    input('save').onclick = async () => {
        error.textContent = '';
        const custom = provider.value === 'Custom';
        const config = { mode: input('mode').value, upload: share.checked, enabled: enabled.checked, provider: provider.value, key: key.value.trim(), audio: audio.checked, audioKey: audioKey.value.trim(), model: model.value.trim() };
        try {
            if (config.enabled && (custom || config.key) && !config.model)
                throw Error('请填写模型 ID');
            if (custom) {
                config.endpoint = endpoint.value.trim();
                config.protocol = protocol.value;
                config.full = full.checked;
                if (config.enabled) {
                    const t = target();
                    if (!config.key && !t.local)
                        throw Error('请填写自定义服务的 API Key');
                    if (!await chrome.permissions.request({ origins: [t.permission] }))
                        throw Error('未获得该站点权限，配置未保存');
                }
            }
            await chrome.storage.local.set({ config });
        }
        catch (e) {
            const settings = document.getElementById('settings');
            settings.open = true;
            error.textContent = e.message;
            return;
        }
        ;
        document.getElementById('settings').open = false;
        const tabs = await chrome.tabs.query({ url: 'https://www.bilibili.com/*' });
        await Promise.all(tabs.map((t) => chrome.tabs.sendMessage(t.id, { type: 'reload' }).catch(() => { })));
        await refresh();
    };
    await refresh();
    setInterval(refresh, 1500);
}
init();
