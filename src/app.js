import { parseGif, generateCSSBlocks } from './core.js';

const DEFAULT_HINT = '点击「打开GIF文件」或把 .gif 拖进窗口';

const els = {
  hint: document.getElementById('hint-box'),
  openBtn: document.getElementById('bt-open-modefile'),
  width: document.getElementById('input_img_width'),
  height: document.getElementById('input_img_height'),
  times: document.getElementById('input_img_times'),
  unit: document.getElementById('input_img_space'),
  name: document.getElementById('input_img_name'),
  cssVertical: document.getElementById('textarea_cssout_vertical'),
  cssHorizontal: document.getElementById('textarea_cssout_horizontal'),
};

const tauri = window.__TAURI__;
let current = null;
let hovering = false;

function setHint(text, kind = '') {
  els.hint.textContent = text;
  els.hint.className = kind;
}

function resetHint() {
  setHint(DEFAULT_HINT);
}

function baseName(path) {
  return String(path).split(/[\\/]/).pop() || String(path);
}

function errorMessage(err) {
  if (err == null) return '未知错误';
  if (typeof err === 'string') return err;
  return err.message || String(err);
}

function toBytes(raw) {
  if (raw instanceof Uint8Array) return raw;
  if (raw instanceof ArrayBuffer) return new Uint8Array(raw);
  if (ArrayBuffer.isView(raw)) return new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
  return Uint8Array.from(raw);
}

function renderCss() {
  if (!current) {
    els.cssVertical.value = '';
    els.cssHorizontal.value = '';
    return;
  }
  const blocks = generateCSSBlocks({
    width: current.gif.width,
    height: current.gif.height,
    percents: current.gif.percents,
    unit: els.unit.value,
    className: els.name.value,
  });
  els.cssVertical.value = blocks.vertical;
  els.cssHorizontal.value = blocks.horizontal;
}

async function loadGif(path) {
  if (!tauri || !tauri.core || typeof tauri.core.invoke !== 'function') {
    setHint('当前不在 Tauri 桌面壳中，无法读取本地文件', 'w');
    return;
  }
  const name = baseName(path);
  try {
    setHint(`正在读取 “${name}” …`);
    const raw = await tauri.core.invoke('read_file_bytes', { path });
    const bytes = toBytes(raw);
    const gif = parseGif(bytes);
    current = { bytes, gif };
    els.width.value = gif.width;
    els.height.value = gif.height;
    els.times.value = gif.total / 100;
    renderCss();
    setHint(`已读取 “${name}”：${gif.delays.length} 帧，总时长 ${gif.total / 100}s`, 's');
  } catch (err) {
    setHint(`读取 “${name}” 失败：${errorMessage(err)}`, 'w');
  }
}

async function pickGif() {
  if (!tauri || !tauri.dialog || typeof tauri.dialog.open !== 'function') {
    setHint('文件对话框不可用（dialog 插件未加载）', 'w');
    return;
  }
  try {
    const selected = await tauri.dialog.open({
      multiple: false,
      directory: false,
      filters: [{ name: 'GIF 图片', extensions: ['gif'] }],
    });
    if (!selected) return;
    const path = Array.isArray(selected) ? selected[0] : selected;
    if (path) await loadGif(path);
  } catch (err) {
    setHint(`打开文件对话框失败：${errorMessage(err)}`, 'w');
  }
}

async function initDragDrop() {
  const webview = tauri && tauri.webview;
  if (!webview || typeof webview.getCurrentWebview !== 'function') return;
  try {
    await webview.getCurrentWebview().onDragDropEvent((event) => {
      const payload = event.payload || {};
      if (payload.type === 'over') {
        hovering = true;
        setHint('松开鼠标读取 GIF');
      } else if (payload.type === 'drop') {
        hovering = false;
        const paths = Array.isArray(payload.paths) ? payload.paths : [];
        const gif = paths.find((p) => /\.gif$/i.test(p));
        if (!gif) {
          setHint('只支持拖入 .gif 文件', 'w');
          return;
        }
        loadGif(gif);
      } else if (payload.type === 'leave') {
        if (hovering) {
          hovering = false;
          resetHint();
        }
      }
    });
  } catch (err) {
    console.error('初始化拖拽监听失败', err);
  }
}

async function copyCss(btn) {
  const target = document.getElementById(btn.dataset.target);
  const label = btn.dataset.label || 'CSS';
  const text = target ? target.value : '';
  if (!text) {
    setHint(`没有可复制的「${label}」内容`, 'w');
    return;
  }
  try {
    if (tauri && tauri.clipboardManager && typeof tauri.clipboardManager.writeText === 'function') {
      await tauri.clipboardManager.writeText(text);
    } else if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
    } else {
      throw new Error('剪贴板不可用');
    }
    btn.textContent = '已复制';
    btn.classList.add('copied');
    clearTimeout(btn._copyTimer);
    btn._copyTimer = setTimeout(() => {
      btn.textContent = '复制';
      btn.classList.remove('copied');
    }, 1200);
  } catch (err) {
    setHint(`复制「${label}」失败：${errorMessage(err)}`, 'w');
  }
}

els.openBtn.addEventListener('click', pickGif);
els.unit.addEventListener('input', renderCss);
els.name.addEventListener('input', renderCss);

const aboutOverlay = document.getElementById('about-overlay');
function openAbout() {
  aboutOverlay.hidden = false;
}
function closeAbout() {
  aboutOverlay.hidden = true;
  document.getElementById('bt-about').focus();
}
document.getElementById('bt-about').addEventListener('click', openAbout);
aboutOverlay.addEventListener('click', (event) => {
  if (event.target === aboutOverlay) closeAbout();
});
document.querySelectorAll('.copy-btn').forEach((btn) => {
  btn.addEventListener('click', () => copyCss(btn));
});

resetHint();
initDragDrop();
