/* NEPHRO STUDIO — 3D-лаборатория (браузер): генераторы, предпросмотр, экспорт. */
(function (root) {
  'use strict';
  const NS = root.Nephro, UI = NS.UI, h = UI.h;
  const M = NS.Mesh3D, IL = NS.ImgLab;

  NS.Views.model = function (mount) {
    let mesh = null;
    let genKey = 'torus_knot';
    let reliefImage = null, reliefName = '';
    let yaw = 35, pitch = 24, zoom = 1;
    let wire = false, rotateOn = false;
    let drag = null, animId = 0, lastT = 0, hqTimer = 0, rafId = 0;
    const genState = {}; // значения параметров по ключам
    for (const key of Object.keys(M.GENERATORS)) {
      const o = {}; for (const p of M.GENERATORS[key].params) o[p.name] = p.default;
      genState[key] = o;
    }

    const canvas = h('canvas', { class: 'preview-canvas' });
    const stageBody = h('div', { class: 'preview-body' }, canvas);
    const camLbl = h('span', { class: 'mono small cyan' }, '');
    const genSelect = h('select', {}, Object.keys(M.GENERATORS).map(k => h('option', { value: k, selected: k === genKey }, M.GENERATORS[k].label)));
    const genDesc = h('p', { class: 'hint', style: { marginTop: '6px' } }, '');
    const genParamsBox = h('div', { style: { display: 'grid', gap: '8px', marginTop: '10px' } });
    const reliefLbl = h('span', { class: 'small muted' }, 'демо-пейзаж');
    const reliefRow = h('div', { class: 'row', style: { marginTop: '10px' } },
      h('button', { class: 'btn small', onclick: chooseRelief }, 'Картинка для рельефа…'), reliefLbl);
    const statVals = { verts: h('div', { class: 'v' }, '—'), faces: h('div', { class: 'v' }, '—'), tris: h('div', { class: 'v' }, '—'), size: h('div', { class: 'v' }, '—') };
    const statGrid = h('div', { class: 'stat-grid' },
      h('div', { class: 'stat-cell' }, h('div', { class: 'k' }, 'Вершин'), statVals.verts),
      h('div', { class: 'stat-cell' }, h('div', { class: 'k' }, 'Граней'), statVals.faces),
      h('div', { class: 'stat-cell' }, h('div', { class: 'k' }, 'Треугольников'), statVals.tris),
      h('div', { class: 'stat-cell' }, h('div', { class: 'k' }, 'Габариты'), statVals.size));

    const wireCb = h('input', { type: 'checkbox' });
    const rotateCb = h('input', { type: 'checkbox' });
    wireCb.addEventListener('change', () => { wire = wireCb.checked; renderPreview(false); });
    rotateCb.addEventListener('change', () => { rotateOn = rotateCb.checked; if (rotateOn) { lastT = 0; animId = requestAnimationFrame(tick); } else { cancelAnimationFrame(animId); animId = 0; scheduleHQ(60); } });

    const genCard = h('div', { class: 'card' },
      h('div', { class: 'card-title' }, 'Генератор формы'),
      genSelect, genDesc, genParamsBox, reliefRow,
      h('div', { class: 'row', style: { marginTop: '12px' } },
        h('button', { class: 'btn primary grow', onclick: () => generate() }, '⬢  Сгенерировать'),
        h('button', { class: 'btn small', onclick: randomize }, 'Случайно')));
    const statsCard = h('div', { class: 'card' }, h('div', { class: 'card-title' }, 'Модель'), statGrid);
    const viewCard = h('div', { class: 'card' },
      h('div', { class: 'card-title' }, 'Камера и вид'),
      h('div', { class: 'row' }, UI.check('Каркас', wireCb), UI.check('Автоповорот', rotateCb)),
      h('button', { class: 'btn small mt8', onclick: resetCamera }, 'Сбросить камеру'),
      h('div', { class: 'hint', style: { marginTop: '8px' } }, 'ЛКМ — вращать · колесо мыши — зум · двойной клик — сбросить камеру. На телефоне — один палец для вращения.'));
    const exportCard = h('div', { class: 'card' },
      h('div', { class: 'card-title' }, 'Экспорт'),
      h('div', { class: 'export-btns' }, [['OBJ', 'obj'], ['STL', 'stl'], ['PLY', 'ply'], ['GLTF', 'gltf']].map(([label, fmt]) => h('button', { class: 'btn small', onclick: () => exportMesh(fmt) }, label))),
      h('button', { class: 'btn cyan small block mt8', onclick: saveRender }, 'Сохранить PNG-рендер (1280×960)'),
      h('div', { class: 'hint', style: { marginTop: '8px' } }, 'OBJ — универсальный, STL — для 3D-печати, PLY — с цветами вершин, GLTF — для браузера и движков. Всё считается прямо в браузере.'));

    const stage = h('div', { class: 'preview-box model-stage' },
      h('div', { class: 'preview-head' }, h('span', {}, h('span', { class: 'dot' }), '3D-предпросмотр'), camLbl),
      stageBody);
    mount.appendChild(h('div', { class: 'model-layout' },
      h('div', { class: 'control-stack' }, genCard, statsCard, viewCard, exportCard), stage));

    // ---------------- параметры генератора ----------------
    function updateCamLbl() { camLbl.textContent = `yaw ${yaw.toFixed(1)}°  pitch ${pitch.toFixed(1)}°  zoom ${zoom.toFixed(2)}×`; }
    function renderParams() {
      UI.clear(genParamsBox);
      const spec = M.GENERATORS[genKey];
      genDesc.textContent = spec.desc;
      reliefRow.style.display = genKey === 'relief' ? '' : 'none';
      for (const p of spec.params) {
        const st = genState[genKey];
        let control;
        if (p.type === 'bool') {
          const cb = h('input', { type: 'checkbox', checked: !!st[p.name] });
          cb.addEventListener('change', () => { st[p.name] = cb.checked; });
          control = UI.check(p.label, cb);
        } else if (p.type === 'choice') {
          const sel = h('select', {}, p.choices.map(c => h('option', { value: c, selected: st[p.name] === c }, c)));
          sel.addEventListener('change', () => { st[p.name] = sel.value; });
          control = UI.field(p.label, sel);
        } else {
          const inp = h('input', { type: 'number', value: st[p.name], min: p.min, max: p.max, step: p.step || (p.type === 'int' ? 1 : 0.05) });
          inp.addEventListener('input', () => { let v = Number(inp.value); if (isNaN(v)) return; st[p.name] = v; });
          inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); generate(); } });
          control = UI.field(p.label, inp);
        }
        genParamsBox.appendChild(control);
      }
    }
    genSelect.addEventListener('change', () => {
      genKey = genSelect.value;
      yaw = 35; pitch = 24; zoom = 1; updateCamLbl();
      renderParams(); generate();
    });

    function chooseRelief() {
      UI.pickFile('image/*').then(async (f) => {
        if (!f) return;
        UI.setStatus('Читаю картинку для рельефа…', 'busy');
        try {
          const img = await UI.loadImageFile(f);
          reliefImage = { width: img.width, height: img.height, data: img.data };
          reliefName = img.name; reliefLbl.textContent = `${img.name} · ${img.width}×${img.height}`;
          UI.toast('Картинка для рельефа загружена', 'good');
          if (genKey === 'relief') generate();
        } catch (e) { UI.toast('Не удалось открыть: ' + e.message, 'err'); }
      });
    }

    function generate() {
      try {
        const params = Object.assign({}, genState[genKey]);
        const extra = genKey === 'relief' ? { image: reliefImage || undefined } : {};
        UI.setStatus('Строю 3D-модель…', 'busy');
        mesh = M.makeMesh(genKey, params, extra);
        const st = M.stats(mesh);
        statVals.verts.textContent = UI.fmtNum(st.vertices);
        statVals.faces.textContent = UI.fmtNum(st.faces);
        statVals.tris.textContent = UI.fmtNum(st.triangles);
        statVals.size.textContent = `${st.size[0].toFixed(2)} × ${st.size[1].toFixed(2)} × ${st.size[2].toFixed(2)}`;
        updateCamLbl();
        renderPreview(false);
        UI.setStatus(`3D: ${mesh.name} — ${st.vertices} вершин, ${st.triangles} треугольников`, 'good');
      } catch (e) { UI.toast('Не удалось построить модель: ' + e.message, 'err'); UI.setStatus('3D: ' + e.message, 'err'); }
    }
    function randomize() {
      genKey = genSelect.value;
      genState[genKey] = Object.assign({}, M.randomParams(genKey));
      renderParams(); generate();
      UI.toast('Случайные параметры: ' + M.GENERATORS[genKey].label, 'info');
    }

    // ---------------- рендер ----------------
    function renderPreview(fast) {
      if (!mesh) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) { if (!rafId) rafId = requestAnimationFrame(() => { rafId = 0; renderPreview(fast); }); return; }
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = Math.max(64, Math.min(1600, Math.round(rect.width * dpr))), H = Math.max(64, Math.min(1200, Math.round(rect.height * dpr)));
      const tris = M.stats(mesh).triangles;
      try {
        M.renderMesh(mesh, { canvas, width: W, height: H, yaw, pitch, zoom, wireframe: wire, supersample: (fast || tris > 9000 || rotateOn) ? 1 : 2 });
      } catch (e) { console.warn('render error', e); }
    }
    function scheduleHQ(delay) {
      clearTimeout(hqTimer);
      hqTimer = setTimeout(() => { if (!rotateOn) renderPreview(false); }, delay == null ? 140 : delay);
    }
    function scheduleFast() {
      if (rafId) return;
      rafId = requestAnimationFrame(() => { rafId = 0; renderPreview(true); });
    }
    function tick(t) {
      animId = 0;
      if (!rotateOn || !canvas.isConnected) return;
      if (!lastT) lastT = t;
      const dt = Math.min(60, t - lastT); lastT = t;
      if (!drag) { yaw = (yaw + dt * 0.035) % 360; updateCamLbl(); renderPreview(true); }
      animId = requestAnimationFrame(tick);
    }

    stageBody.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      drag = { x: e.clientX, y: e.clientY, moved: false };
      try { stageBody.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      e.preventDefault();
    });
    stageBody.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY;
      if (!dx && !dy) return;
      drag.moved = true;
      yaw = (yaw + dx * 0.55) % 360;
      pitch = Math.max(-88, Math.min(88, pitch + dy * 0.45));
      updateCamLbl(); scheduleFast();
    });
    function endDrag() {
      if (!drag) return;
      const moved = drag.moved; drag = null;
      if (moved && !rotateOn) scheduleHQ(80);
    }
    stageBody.addEventListener('pointerup', endDrag);
    stageBody.addEventListener('pointercancel', endDrag);
    stageBody.addEventListener('wheel', (e) => {
      e.preventDefault();
      zoom = Math.max(0.35, Math.min(3.5, zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
      updateCamLbl(); scheduleFast(); scheduleHQ(240);
    }, { passive: false });
    stageBody.addEventListener('dblclick', resetCamera);
    function resetCamera() { yaw = 35; pitch = 24; zoom = 1; updateCamLbl(); renderPreview(false); }

    // ---------------- экспорт ----------------
    function exportMesh(fmt) {
      if (!mesh) { UI.toast('Сначала сгенерируй модель', 'warn'); return; }
      try {
        if (fmt === 'obj') { UI.download(mesh.name + '.obj', M.toOBJ(mesh), 'text/plain;charset=utf-8'); UI.setStatus('Экспорт: ' + mesh.name + '.obj', 'good'); }
        else if (fmt === 'ply') { UI.download(mesh.name + '.ply', M.toPLY(mesh), 'text/plain;charset=utf-8'); UI.setStatus('Экспорт: ' + mesh.name + '.ply', 'good'); }
        else if (fmt === 'gltf') { UI.download(mesh.name + '.gltf', M.toGLTF(mesh), 'model/gltf+json'); UI.setStatus('Экспорт: ' + mesh.name + '.gltf (GLTF 2.0)', 'good'); }
        else if (fmt === 'stl') { const bytes = M.toSTLBytes(mesh); UI.download(mesh.name + '.stl', new Blob([bytes], { type: 'model/stl' })); UI.setStatus('Экспорт: ' + mesh.name + '.stl (' + UI.fmtBytes(bytes.length) + ')', 'good'); }
        else if (fmt === 'png') saveRender();
        UI.toast('Модель сохранена: ' + mesh.name + '.' + (fmt === 'png' ? 'png' : fmt), 'good');
      } catch (e) { UI.toast('Ошибка экспорта: ' + e.message, 'err'); UI.setStatus('Ошибка экспорта: ' + e.message, 'err'); }
    }
    function saveRender() {
      if (!mesh) { UI.toast('Сначала сгенерируй модель', 'warn'); return; }
      UI.setStatus('Рендерю 1280×960…', 'busy');
      setTimeout(() => {
        try {
          const off = document.createElement('canvas');
          M.renderMesh(mesh, { canvas: off, width: 1280, height: 960, yaw, pitch, zoom, wireframe: wire, supersample: 2 });
          off.toBlob((blob) => {
            if (!blob) { UI.toast('Не удалось собрать PNG', 'err'); return; }
            const name = mesh.name + '_render.png'; UI.download(name, blob);
            UI.setStatus('PNG-рендер сохранён: ' + name + ' (' + UI.fmtBytes(blob.size) + ')', 'good'); UI.toast('Рендер сохранён: ' + name, 'good');
          }, 'image/png');
        } catch (e) { UI.toast('Ошибка рендера: ' + e.message, 'err'); UI.setStatus('Ошибка рендера: ' + e.message, 'err'); }
      }, 30);
    }

    NS.ViewActions.randomize = randomize;
    NS.ViewActions.saveRender = saveRender;
    NS.ViewActions.export = exportMesh;
    NS.ViewActions.generate = () => { if (NS.App.current === 'model') generate(); };

    UI.observeResize(stage, () => renderPreview(false));
    renderParams(); updateCamLbl(); generate();
    UI.onCleanup(() => { rotateOn = false; cancelAnimationFrame(animId); cancelAnimationFrame(rafId); clearTimeout(hqTimer); });
    UI.setStatus('3D-лаборатория: покрути модель мышью, выбери форму слева или экспортируй в GLTF', 'info');
  };
})(typeof window !== 'undefined' ? window : globalThis);
