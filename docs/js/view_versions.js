/* NEPHRO HUB — история версий. */
(function (root) {
  'use strict';
  const NS = root.Nephro, UI = NS.UI, h = UI.h;

  NS.Views.versions = function (mount) {
    const versions = (NS.DATA && Array.isArray(NS.DATA.changelog) && NS.DATA.changelog.length)
      ? NS.DATA.changelog
      : [{ version: '1.2.1', date: '2026-12-23', title: 'Мобильная версия и удобство на телефоне', changes: [] },
         { version: '1.2.0', date: '2026-12-23', title: 'Nephro Hub: новая главная, статьи, Википедия и стили текста', changes: [] },
         { version: '1.1.0', date: '2026-12-22', title: 'Поиск, калькулятор и новые инструменты', changes: [] },
         { version: '1.0.0', date: '2026-12-15', title: 'Первый релиз', changes: [] }];

    const list = h('div', { class: 'versions-list' }, versions.map((v, i) => h('div', { class: 'card version-card' },
      h('div', { class: 'version-head' },
        h('span', { class: 'version-num' }, 'v' + v.version),
        h('span', { class: 'version-date' }, v.date || ''),
        i === 0 ? h('span', { class: 'status-pill ok' }, 'текущая версия') : null),
      h('h3', { style: { margin: '0 0 4px' } }, v.title || ''),
      h('ul', { class: 'version-changes' }, (v.changes || []).map(c => h('li', {}, c))))));

    mount.appendChild(h('div', { class: 'card', style: { marginBottom: '16px' } },
      h('div', { class: 'card-title' }, 'История версий'),
      h('p', { class: 'hint' }, 'Что менялось в Nephro Hub. Текущая версия — 1.2.1. Полная история также лежит в файле CHANGELOG.md в репозитории.'),
      h('div', { class: 'row' },
        h('a', { class: 'btn small ghost', href: 'https://github.com/AlexStar500/nephro/blob/main/CHANGELOG.md', target: '_blank', rel: 'noopener' }, 'CHANGELOG.md на GitHub'),
        h('a', { class: 'btn small ghost', href: 'https://github.com/AlexStar500/nephro/blob/main/LICENSE', target: '_blank', rel: 'noopener' }, 'Лицензия Apache-2.0'))));

    mount.appendChild(list);
    mount.appendChild(h('div', { class: 'home-foot muted small' }, 'NEPHRO HUB 1.2.1 · (c) R.b.o. 2026'));
    UI.setStatus('Готово', '');
  };
})(typeof window !== 'undefined' ? window : globalThis);
