import * as search from './ui/search.js';
import * as report from './ui/report.js';
import * as archive from './ui/archive.js';
import * as settings from './ui/settings.js';
import * as editors from './ui/editors.js';
import { ensureSeed } from './db.js';

const screens = {
  '#/': search,
  '#/bericht': report,
  '#/archiv': archive,
  '#/einstellungen': settings,
  '#/vorlage': editors,
};

export function setTitle(text) {
  document.getElementById('title').textContent = text;
}

export async function route(hash = location.hash || '#/') {
  const [path, query = ''] = hash.split('?');
  const screen = screens[path] || search;
  const el = document.getElementById('view');
  el.innerHTML = '';
  window.scrollTo(0, 0);
  for (const a of document.querySelectorAll('#nav a')) {
    a.classList.toggle('active', a.dataset.nav === path || (path === '#/bericht' && a.dataset.nav === '#/'));
  }
  await screen.render(el, new URLSearchParams(query));
}

async function start() {
  navigator.storage?.persist?.().catch(() => {});
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  await ensureSeed();
  window.addEventListener('hashchange', () => route());
  await route();
}

start();
