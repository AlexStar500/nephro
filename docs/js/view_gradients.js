/* NEPHRO STUDIO — генератор CSS-градиентов и экспорт в PNG. */
(function (root) {
  'use strict';
  const NS = root.Nephro, UI = NS.UI, h = UI.h;
  const T = NS.Tools, E = NS.Extras, P = NS.Palette;

  NS.Views.gradients = function (mount) {
    let grad = JSON.parse(JSON.stringify(E.GRADIENT_PRESETS[2]));
    let preview, cssWrap, typeSel, angleRange, angleLbl, stopsBox, sizeSel;

    function cssText() { return 'background: ' + E.gradientCss(grad) + ';'; }

    function update() {
      const css = E.gradientCss(grad);
      preview.style.background = css;
      UI.clear(cssWrap);
      cssWrap.appendChild(UI.codeBlock(cssText()));
      angleRange.disabled = grad.type === 'radial';
      angleLbl.textContent = grad.angle + '°';
    }

    function renderStops() {
      UI.clear(stopsBox);
      grad.stops.forEach((stop, i) => {
        const colorInp = h('input', { type: 'color', value: stop.color.toLowerCase(), title: 'Цвет' });
        colorInp.addEventListener('input', () => {
          stop.color = P.rgbToHex(P.hexToRgb(colorInp.value) || [0, 0, 0]);
          update();
        });
        const posRange = h('input', { type: 'range', min: 0, max: 100, value: Math.round(stop.pos) });
        const posNum = h('input', { type: 'number', min: 0, max: 100, value: Math.round(stop.pos), style: { width: '64px' } });
        const setPos = (v) => {
          stop.pos = Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
          posRange.value = stop.pos; posNum.value = stop.pos;
          update();
        };
        posRange.addEventListener('input', () => setPos(posRange.value));
        posNum.addEventListener('input', () => setPos(posNum.value));
        const del = h('button', { class: 'btn small ghost', title: 'Удалить точку', disabled: grad.stops.length <= 2, onclick: () => {
          if (grad.stops.length <= 2) { UI.toast('Нужно минимум две точки', 'warn'); return; }
          grad.stops.splice(i, 1); renderStops(); update();
        } }, '×');
        stopsBox.appendChild(h('div', { class: 'grad-stop' }, colorInp, posRange, posNum, del));
      });
    }

    function setGrad(next) {
      grad = { name: next.name || 'Свой', type: next.type || 'linear', angle: next.angle == null ? 90 : next.angle,
        stops: (next.stops || []).map(s => ({ color: String(s.color).toUpperCase(), pos: Number(s.pos) || 0 })) };
      typeSel.value = grad.type;
      angleRange.value = grad.angle;
      renderStops();
      update();
    }

    function addStop() {
      if (grad.stops.length >= 8) { UI.toast('Максимум 8 точек градиента', 'warn'); return; }
      const sorted = E.normalizeStops(grad.stops);
      let bestGap = -1, at = 50;
      for (let i = 0; i < sorted.length - 1; i++) {
        const gap = sorted[i + 1].pos - sorted[i].pos;
        if (gap > bestGap) { bestGap = gap; at = (sorted[i].pos + sorted[i + 1].pos) / 2; }
      }
      const c = E.colorAt(sorted, at / 100);
      grad.stops.push({ color: P.rgbToHex(c), pos: Math.round(at) });
      renderStops(); update();
    }

    function randomGradient() {
      setGrad(E.randomGradient());
      UI.setStatus('Случайный градиент сгенерирован', 'good');
    }

    function downloadPng() {
      const [w, hgt] = (sizeSel.value || '1200x630').split('x').map(Number);
      const canvas = document.createElement('canvas');
      try { E.drawGradient(canvas, grad, w, hgt); }
      catch (err) { UI.toast('Не удалось нарисовать градиент: ' + err.message, 'err'); return; }
      if (canvas.toBlob) {
        canvas.toBlob((blob) => {
          if (!blob) { UI.toast('Браузер не смог сохранить PNG', 'err'); return; }
          UI.download(`gradient-${w}x${hgt}.png`, blob, 'image/png');
          UI.setStatus(`PNG ${w}×${hgt} сохранён`, 'good');
        }, 'image/png');
      } else {
        const a = h('a', { href: canvas.toDataURL('image/png'), download: `gradient-${w}x${hgt}.png` });
        document.body.appendChild(a); a.click(); a.remove();
        UI.setStatus(`PNG ${w}×${hgt} сохранён`, 'good');
      }
    }

    // ---------------- предпросмотр и CSS ----------------
    preview = h('div', { class: 'grad-preview' });
    cssWrap = h('div', { style: { marginTop: '12px' } });
    const previewCard = h('div', { class: 'card' },
      h('div', { class: 'card-title' }, 'Предпросмотр'),
      preview,
      h('div', { class: 'row', style: { marginTop: '12px' } },
        h('button', { class: 'btn primary small', onclick: () => UI.copyText(cssText(), 'CSS скопирован') }, 'Скопировать CSS'),
        h('button', { class: 'btn small', onclick: randomGradient }, 'Случайный градиент'),
        h('span', { class: 'small muted' }, 'PNG:'), sizeSel = h('select', { style: { width: 'auto' } },
          [['1200x630', '1200×630 (обложка)'], ['1080x1080', '1080×1080 (квадрат)'], ['1920x1080', '1920×1080 (Full HD)'], ['800x600', '800×600']].map(([v, l]) => h('option', { value: v }, l))),
        h('button', { class: 'btn small cyan', onclick: downloadPng }, 'Скачать PNG')),
      cssWrap);

    // ---------------- управление ----------------
    typeSel = h('select', {}, [['linear', 'Линейный'], ['radial', 'Радиальный'], ['conic', 'Конический']].map(([v, l]) => h('option', { value: v }, l)));
    typeSel.addEventListener('change', () => { grad.type = typeSel.value; update(); });
    angleRange = h('input', { type: 'range', min: 0, max: 360, step: 1, value: grad.angle });
    angleLbl = h('span', { class: 'mono small', style: { minWidth: '38px', textAlign: 'right' } }, grad.angle + '°');
    angleRange.addEventListener('input', () => { grad.angle = Number(angleRange.value) || 0; angleLbl.textContent = grad.angle + '°'; update(); });
    stopsBox = h('div', { class: 'grad-stops' });

    const presetsRow = h('div', { class: 'grad-presets' }, E.GRADIENT_PRESETS.map(p =>
      h('button', { class: 'btn small', title: 'Пресет «' + p.name + '»', onclick: () => { setGrad(p); UI.setStatus('Пресет: ' + p.name, 'info'); } }, p.name)));

    const controlsCard = h('div', { class: 'card' },
      h('div', { class: 'card-title' }, 'Настройки'),
      h('div', { class: 'params-grid' },
        h('label', { class: 'field' }, h('span', {}, 'Тип'), typeSel),
        h('label', { class: 'field' }, h('span', {}, 'Угол (linear / conic)'), h('div', { class: 'row', style: { flexWrap: 'nowrap' } }, angleRange, angleLbl))),
      h('div', { class: 'row between', style: { marginTop: '14px', marginBottom: '6px' } },
        h('span', { class: 'small muted' }, 'Точки градиента (цвет · позиция %)'),
        h('button', { class: 'btn small', onclick: addStop }, '+ Добавить точку')),
      stopsBox,
      h('div', { class: 'small muted', style: { marginTop: '16px', marginBottom: '8px' } }, 'Готовые пресеты'),
      presetsRow,
      h('div', { class: 'hint', style: { marginTop: '12px' } }, 'Градиент собирается в CSS-функцию linear-gradient / radial-gradient / conic-gradient. PNG рисуется на canvas в выбранном размере.'));

    mount.appendChild(h('div', { class: 'grid2' }, previewCard, controlsCard));

    NS.ViewActions.randomGradient = () => randomGradient();
    NS.ViewActions.downloadGradient = () => downloadPng();
    setGrad(grad);
    UI.setStatus('Готово', '');
  };
})(typeof window !== 'undefined' ? window : globalThis);
