"use strict";
const models = {
    Gemini: 'gemini-3.5-flash-lite',
    Qwen: 'qwen3.5-flash',
    DeepSeek: 'deepseek-flash'
};
function route(url) {
    const u = new URL(url), bv = u.pathname.match(/^\/video\/(BV[a-zA-Z0-9]+)(?:\/|$)/)?.[1];
    const p = Number(u.searchParams.get('p') || 1);
    return bv && Number.isSafeInteger(p) && p > 0 ? { bv, p } : null;
}
async function init() {
    const input = (id) => document.getElementById(id);
    const enabled = input('enabled'), provider = input('provider'), model = input('model'), key = input('key'), label = input('status');
    const audio = input('audio'), audioKey = input('audioKey');
    function showKey() { input('extra').hidden = !audio.checked || provider.value === 'Gemini'; }
    audio.onchange = showKey;
    const { config: c } = await chrome.storage.local.get('config');
    const share = input('share');
    share.checked = c?.upload === true;
    enabled.checked = !!c?.enabled;
    provider.value = c?.provider || 'Gemini';
    model.value = c?.model || models.Gemini;
    key.value = c?.key || '';
    audio.checked = c?.audio !== false;
    audioKey.value = c?.audioKey || '';
    showKey();
    provider.onchange = () => { model.value = models[provider.value]; key.value = ''; showKey(); };
    async function refresh() {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        label.textContent = await chrome.tabs.sendMessage(tab.id, { type: 'status' }).catch(() => '请打开或刷新 B 站视频页');
    }
    input('review').onclick = async () => {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        label.textContent = await chrome.tabs.sendMessage(tab.id, { type: 'review' }).catch(() => '请先刷新视频页');
    };
    input('save').onclick = async () => {
        if (enabled.checked && key.value.trim() && !model.value.trim()) {
            label.textContent = '请填写模型 ID';
            return;
        }
        await chrome.storage.local.set({ config: { upload: share.checked, enabled: enabled.checked, provider: provider.value, key: key.value.trim(), audio: audio.checked, audioKey: audioKey.value.trim(), model: model.value.trim() } });
        const tabs = await chrome.tabs.query({ url: 'https://www.bilibili.com/*' });
        await Promise.all(tabs.map((t) => chrome.tabs.sendMessage(t.id, { type: 'reload' }).catch(() => { })));
        await refresh();
    };
    await refresh();
    setInterval(refresh, 1500);
}
init();
