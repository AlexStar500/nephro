/* NEPHRO STUDIO — UI-помощники: DOM, canvas-превью, модалки, тосты, markdown. */
(function (root) {
  'use strict';
  const NS = root.Nephro = root.Nephro || {};
  NS.Views = NS.Views || {};
  NS.ViewActions = NS.ViewActions || {};

  function h(tag, attrs, ...children) {
    if (attrs && (attrs instanceof Node || Array.isArray(attrs) || typeof attrs !== 'object')) { children.unshift(attrs); attrs = null; }
    const el = document.createElement(tag);
    if (attrs) {
      for (const k of Object.keys(attrs)) {
        const v = attrs[k];
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'html') el.innerHTML = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
        else if (k === 'dataset' && typeof v === 'object') Object.assign(el.dataset, v);
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected' || k === 'readOnly') el[k] = v;
        else el.setAttribute(k, v === true ? '' : String(v));
      }
    }
    append(el, children);
    return el;
  }

  function append(el, child) {
    if (child == null || child === false || child === true) return;
    if (Array.isArray(child)) { for (const c of child) append(el, c); return; }
    if (child instanceof Node) { el.appendChild(child); return; }
    el.appendChild(document.createTextNode(String(child)));
  }

  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  function setChildren(el, ...children) { clear(el); append(el, children); return el; }
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.from((ctx || document).querySelectorAll(sel)); }

  // ---------------- cleanup / resize ----------------
  const cleanups = [];
  let observers = [];
  function onCleanup(fn) { cleanups.push(fn); }
  function runCleanups() {
    while (cleanups.length) { try { cleanups.pop()(); } catch (e) { /* ignore */ } }
    for (const ob of observers) { try { ob.disconnect(); } catch (e) { /* ignore */ } }
    observers = [];
  }
  function observeResize(el, fn) {
    if (typeof ResizeObserver === 'undefined') { window.addEventListener('resize', fn); onCleanup(() => window.removeEventListener('resize', fn)); return; }
    let raf = 0;
    const ro = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(fn); });
    ro.observe(el); observers.push(ro); onCleanup(() => cancelAnimationFrame(raf));
  }

  // ---------------- toast / status / clipboard / download ----------------
  function toast(msg, kind) {
    const wrap = document.getElementById('toasts'); if (!wrap) return;
    const t = h('div', { class: 'toast ' + (kind || '') }, msg);
    t.addEventListener('click', () => t.remove());
    wrap.appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transform = 'translateX(16px)'; t.style.transition = 'all .25s'; setTimeout(() => t.remove(), 280); }, 3400);
  }
  function setStatus(text, kind) {
    const el = document.getElementById('statusText'); if (!el) return;
    el.textContent = text; el.className = kind || '';
  }
  async function copyText(text, okMsg) {
    const s = String(text == null ? '' : text);
    if (!s) { toast('Нечего копировать', 'warn'); return false; }
    try {
      if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(s);
      else {
        const ta = document.createElement('textarea'); ta.value = s; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
      }
      toast(okMsg || 'Скопировано в буфер', 'good'); setStatus(okMsg || 'Скопировано в буфер', 'good'); return true;
    } catch (e) { toast('Не удалось скопировать: ' + e.message, 'err'); return false; }
  }
  function download(name, data, mime) {
    const blob = data instanceof Blob ? data : new Blob([data], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  function debounce(fn, ms) { let t = 0; const d = (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); }; d.cancel = () => clearTimeout(t); return d; }
  function fmtBytes(n) { return n < 1024 ? n + ' Б' : n < 1048576 ? (n / 1024).toFixed(1) + ' КБ' : (n / 1048576).toFixed(2) + ' МБ'; }
  function fmtNum(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }

  // ---------------- modal ----------------
  function closeModal() { const r = document.getElementById('modalRoot'); if (r) clear(r); }
  function openModal(opts) {
    const root = document.getElementById('modalRoot'); clear(root);
    const overlay = h('div', { class: 'overlay' });
    const modal = h('div', { class: 'modal' + (opts.narrow ? ' narrow' : '') + (opts.className ? ' ' + opts.className : '') });
    const head = h('div', { class: 'modal-head' }, h('h3', {}, opts.title || ''), h('button', { class: 'x-btn', title: 'Закрыть (Esc)', onclick: () => { closeModal(); if (opts.onClose) opts.onClose(); } }, '×'));
    const body = h('div', { class: 'modal-body' }, opts.body || '');
    modal.appendChild(head); modal.appendChild(body);
    if (opts.actions && opts.actions.length) {
      const foot = h('div', { class: 'modal-foot' });
      for (const a of opts.actions) foot.appendChild(a);
      modal.appendChild(foot);
    }
    overlay.appendChild(modal);
    overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) { closeModal(); if (opts.onClose) opts.onClose(); } });
    root.appendChild(overlay);
    if (opts.onMount) opts.onMount({ modal, body, close: () => { closeModal(); if (opts.onClose) opts.onClose(); } });
    return { close: closeModal, body, modal };
  }

  // ---------------- markdown ----------------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  function inlineMd(s) {
    let x = esc(s);
    x = x.replace(/`([^`]+)`/g, '<code>$1</code>');
    x = x.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    x = x.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    x = x.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    return x;
  }
  function renderMarkdown(md) {
    const lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
    const out = []; let i = 0;
    const cells = (row) => row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
    while (i < lines.length) {
      const line = lines[i], s = line.trim();
      if (s.startsWith('```')) {
        i++; const buf = [];
        while (i < lines.length && !lines[i].trim().startsWith('```')) { buf.push(lines[i]); i++; }
        i++; out.push('<pre><code>' + esc(buf.join('\n')) + '</code></pre>'); continue;
      }
      if (!s) { i++; continue; }
      let m = /^(#{1,4})\s+(.*)$/.exec(s);
      if (m) { const lv = m[1].length; out.push(`<h${lv}>${inlineMd(m[2])}</h${lv}>`); i++; continue; }
      if (/^(-{3,}|\*{3,}|_{3,})$/.test(s)) { out.push('<hr>'); i++; continue; }
      if (s.startsWith('|')) {
        const rows = [];
        while (i < lines.length && lines[i].trim().startsWith('|')) { rows.push(lines[i].trim()); i++; }
        const grid = rows.map(cells).filter((r, idx) => !(idx > 0 && r.every(c => /^:?-{2,}:?$/.test(c))));
        if (grid.length) {
          let t = '<table>';
          if (grid.length > 1) t += '<thead><tr>' + grid[0].map(c => `<th>${inlineMd(c)}</th>`).join('') + '</tr></thead>';
          t += '<tbody>' + grid.slice(1).map(r => '<tr>' + r.map(c => `<td>${inlineMd(c)}</td>`).join('') + '</tr>').join('') + '</tbody></table>';
          out.push(t);
        }
        continue;
      }
      if (s.startsWith('>')) {
        const buf = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) { buf.push(lines[i].trim().replace(/^>\s?/, '')); i++; }
        out.push('<blockquote>' + inlineMd(buf.join(' ')) + '</blockquote>'); continue;
      }
      if (/^([-*+]|\d+\.)\s+/.test(s)) {
        const ordered = /^\d+\./.test(s);
        const items = [];
        while (i < lines.length && /^\s*([-*+]|\d+\.)\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*([-*+]|\d+\.)\s+/, '')); i++;
        }
        out.push(`<${ordered ? 'ol' : 'ul'}>` + items.map(x => `<li>${inlineMd(x)}</li>`).join('') + `</${ordered ? 'ol' : 'ul'}>`);
        continue;
      }
      const para = [line.trim()];
      i++;
      while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|```|\||>|([-*+]|\d+\.)\s|(-{3,}|\*{3,}|_{3,})$)/.test(lines[i].trim()) && !lines[i].trim().startsWith('```')) { para.push(lines[i].trim()); i++; }
      out.push('<p>' + inlineMd(para.join(' ')) + '</p>');
    }
    return '<div class="md">' + out.join('\n') + '</div>';
  }
  function openDocModal(title, md) {
    openModal({ title, body: h('div', { html: renderMarkdown(md) }), actions: [
      h('button', { class: 'btn small', onclick: () => { copyText(md, 'Документ скопирован'); } }, 'Скопировать Markdown'),
      h('button', { class: 'btn small primary', onclick: closeModal }, 'Закрыть')
    ] });
  }

  // ---------------- image helpers ----------------
  function imageDataToCanvas(img) {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const ctx = c.getContext('2d');
    const id = ctx.createImageData(img.width, img.height);
    id.data.set(img.data);
    ctx.putImageData(id, 0, 0);
    return c;
  }
  function imageDataToDataURL(img, mime, quality) { return imageDataToCanvas(img).toDataURL(mime || 'image/png', quality); }
  function imageDataToBlob(img, mime, quality) {
    const c = imageDataToCanvas(img);
    return new Promise((resolve, reject) => c.toBlob(b => b ? resolve(b) : reject(new Error('canvas.toBlob вернул null')), mime || 'image/png', quality));
  }
  function canvasToDataURL(img, mime, quality) { return img.toDataURL(mime || 'image/png', quality); }

  function loadImageFile(file) {
    return new Promise((resolve, reject) => {
      if (!file) { reject(new Error('файл не выбран')); return; }
      if (file.size > 60 * 1024 * 1024) { reject(new Error('файл больше 60 МБ — уменьши картинку')); return; }
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
          if (!w || !h) throw new Error('пустая картинка');
          if (w * h > 40e6) throw new Error(`картинка ${w}×${h} слишком большая (предел 40 Мп)`);
          const c = document.createElement('canvas'); c.width = w; c.height = h;
          const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(img, 0, 0);
          const d = ctx.getImageData(0, 0, w, h);
          resolve({ width: w, height: h, data: d.data, name: file.name || 'image.png' });
        } catch (e) { reject(e); } finally { URL.revokeObjectURL(url); }
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('не удалось открыть картинку (формат не поддерживается браузером)')); };
      img.src = url;
    });
  }

  /** Рисует превью (ImageData-подобное) в canvas с шахматкой и вписыванием. */
  function drawPreview(canvas, img, opts) {
    opts = opts || {};
    const rect = canvas.getBoundingClientRect();
    const cw = Math.max(40, Math.round(rect.width || canvas.clientWidth || 320));
    const ch = Math.max(40, Math.round(rect.height || canvas.clientHeight || 260));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) { canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr); }
    const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#070a13'; ctx.fillRect(0, 0, cw, ch);
    if (!img) {
      ctx.fillStyle = '#8b95b8'; ctx.font = '14px "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const lines = String(opts.placeholder || 'Нет картинки').split('\n');
      lines.forEach((ln, i) => ctx.fillText(ln, cw / 2, ch / 2 + (i - (lines.length - 1) / 2) * 21));
      return null;
    }
    const pad = 12;
    const fitK = Math.min((cw - pad * 2) / img.width, (ch - pad * 2) / img.height);
    const k = opts.zoom != null ? opts.zoom : fitK;
    const nw = Math.max(1, Math.round(img.width * Math.max(0.0001, k))), nh = Math.max(1, Math.round(img.height * Math.max(0.0001, k)));
    const x0 = Math.round((cw - nw) / 2), y0 = Math.round((ch - nh) / 2);
    const checker = opts.checker !== false;
    if (checker) {
      ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, nw, nh); ctx.clip();
      const cs = 8;
      for (let y = 0; y < nh; y += cs) for (let x = 0; x < nw; x += cs) {
        ctx.fillStyle = ((((x / cs) | 0) + ((y / cs) | 0)) % 2 === 0) ? '#262d46' : '#1c2236';
        ctx.fillRect(x0 + x, y0 + y, cs, cs);
      }
      ctx.restore();
    }
    const smooth = opts.smooth != null ? opts.smooth : !(img.width <= 160 && img.height <= 160) && k < 1.5;
    const src = imageDataToCanvas(img);
    ctx.imageSmoothingEnabled = !!smooth; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, x0, y0, nw, nh);
    ctx.strokeStyle = '#36466f'; ctx.lineWidth = 1; ctx.strokeRect(x0 - 0.5, y0 - 0.5, nw + 1, nh + 1);
    return { x0, y0, nw, nh, k, fitK };
  }

  // ---------------- misc form helpers ----------------
  function field(label, control) { return h('label', { class: 'field' }, h('span', {}, label), control); }
  function check(label, input) { return h('label', { class: 'check' }, input, h('span', {}, label)); }
  function codeBlock(code, lang) {
    const pre = h('pre', {}, code);
    const btn = h('button', { class: 'btn small cb-copy', title: 'Скопировать', onclick: () => copyText(code, 'Код скопирован') }, '⧉');
    return h('div', { class: 'codeblock' }, pre, btn);
  }
  function pickFile(accept) {
    return new Promise((resolve) => {
      const inp = h('input', { type: 'file', accept: accept || '', style: { display: 'none' } });
      document.body.appendChild(inp);
      inp.addEventListener('change', () => { const f = inp.files && inp.files[0]; inp.remove(); resolve(f || null); });
      inp.click();
    });
  }

  NS.UI = { h, append, clear, setChildren, $, $$, onCleanup, runCleanups, observeResize, toast, setStatus, copyText,
    download, debounce, fmtBytes, fmtNum, openModal, closeModal, openDocModal, renderMarkdown, esc, inlineMd,
    imageDataToCanvas, imageDataToDataURL, imageDataToBlob, canvasToDataURL, loadImageFile, drawPreview,
    field, check, codeBlock, pickFile };
})(typeof window !== 'undefined' ? window : globalThis);
