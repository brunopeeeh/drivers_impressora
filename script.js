// Catálogo estático de drivers. Lê data/index.json e renderiza uma lista buscável.
// Otimizado para uma coisa só: agente digita o modelo e baixa (ou copia) o link em segundos.

const MANIFEST = 'data/index.json';
const MAX_ROWS = 120; // ponytail: corte simples no lugar de virtualizar a lista

// Ordem = prioridade da ação primária. driver_x64 primeiro: Windows moderno é o caso comum.
const KINDS = [
  { key: 'driver_x64', label: 'Driver x64', group: 'driver' },
  { key: 'driver', label: 'Driver', group: 'driver' },
  { key: 'driver_x86', label: 'Driver x86', group: 'driver' },
  { key: 'utility', label: 'Utilitário', group: 'extra' },
  { key: 'manual', label: 'Manual', group: 'extra' },
  { key: 'virtualcom', label: 'Porta COM virtual', group: 'extra' },
  { key: 'usb_serial', label: 'Driver USB-Serial', group: 'extra' },
];
const LABELS = Object.fromEntries(KINDS.map((k) => [k.key, k.label]));

const $ = (sel) => document.querySelector(sel);
const input = $('#q');
const results = $('#results');
const statusBox = $('#status');
const countBox = $('#count');
const clearBtn = $('#clear');
const toastBox = $('#toast');

let items = [];
let active = -1;
let rowCount = 0;

// --- busca sem acento -------------------------------------------------------
// Normaliza caractere a caractere para manter o índice 1:1 com o texto original,
// senão o destaque do match cai no lugar errado em "Térmica", "Configuração" etc.
function fold(str) {
  let out = '';
  for (const ch of String(str)) out += ch.normalize('NFD')[0].toLowerCase();
  return out;
}

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Envolve em <mark> todos os trechos que casaram com algum termo.
function highlight(text, terms) {
  if (!text) return '';
  if (!terms.length) return escapeHtml(text);
  const hay = fold(text);
  const ranges = [];
  for (const t of terms) {
    let i = hay.indexOf(t);
    while (i !== -1) {
      ranges.push([i, i + t.length]);
      i = hay.indexOf(t, i + 1);
    }
  }
  if (!ranges.length) return escapeHtml(text);
  ranges.sort((a, b) => a[0] - b[0]);
  let html = '';
  let cursor = 0;
  for (const [start, end] of ranges) {
    if (end <= cursor) continue;
    const from = Math.max(start, cursor);
    html += escapeHtml(text.slice(cursor, from));
    html += '<mark>' + escapeHtml(text.slice(from, end)) + '</mark>';
    cursor = end;
  }
  return html + escapeHtml(text.slice(cursor));
}

function search(query) {
  const terms = fold(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return { terms, list: items };
  const scored = [];
  for (const it of items) {
    let score = 0;
    let ok = true;
    for (const t of terms) {
      const inModel = it._model.indexOf(t);
      const inBrand = it._brand.indexOf(t);
      if (inModel === -1 && inBrand === -1 && it._rest.indexOf(t) === -1) { ok = false; break; }
      if (inModel === 0) score += 100;
      else if (inModel > 0) score += 60;
      else if (inBrand === 0) score += 40;
      else if (inBrand > 0) score += 20;
      else score += 5;
    }
    if (ok) scored.push([score, it]);
  }
  scored.sort((a, b) => b[0] - a[0] || a[1].sort.localeCompare(b[1].sort));
  return { terms, list: scored.map((s) => s[1]) };
}

// --- render -----------------------------------------------------------------
function logoHtml(it) {
  if (it.logo) {
    return `<img src="${escapeHtml(it.logo)}" alt="" loading="lazy" class="w-8 h-8 object-contain shrink-0">`;
  }
  const initials = String(it.brand).replace(/[^A-Za-z0-9 ]/g, '').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  return `<span aria-hidden="true" class="logo-fallback">${escapeHtml(initials)}</span>`;
}

function actionHtml(it, kind, primary) {
  const url = it.downloads[kind.key];
  const recommended = kind.key === 'driver_x64' && it.downloads.driver_x86;
  const name = `${it.brand} ${it.model} — ${kind.label}`;
  return `<span class="action-group${primary ? ' is-primary' : ''}">
    <a href="${escapeHtml(url)}" download target="_blank" rel="noopener"${primary ? ' data-primary="1"' : ''}
       class="action-btn" title="Baixar ${escapeHtml(name)}">
      <svg class="w-3.5 h-3.5 shrink-0" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>
      <span>${escapeHtml(kind.label)}</span>
      ${recommended ? '<span class="tag-rec">recomendado</span>' : ''}
    </a>
    <button type="button" class="copy-btn" data-url="${escapeHtml(url)}" aria-label="Copiar link — ${escapeHtml(name)}" title="Copiar link">
      <svg class="w-3.5 h-3.5" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/></svg>
    </button>
  </span>`;
}

function rowHtml(it, terms, index) {
  const drivers = it.kinds.filter((k) => k.group === 'driver');
  const extras = it.kinds.filter((k) => k.group === 'extra');
  const primaryKey = it.kinds.length ? it.kinds[0].key : null;

  const meta = [];
  if (it.version) meta.push(`<span class="chip font-mono">v${highlight(it.version, terms)}</span>`);
  if (!it.kinds.length) meta.push('<span class="chip chip-warn">sem arquivo publicado</span>');
  if (it.note) meta.push(`<span class="note">${highlight(it.note, terms)}</span>`);

  return `<li id="row-${index}" role="option" aria-selected="false" data-i="${index}" class="row">
    ${logoHtml(it)}
    <div class="min-w-0 flex-1">
      <p class="leading-tight">
        <span class="model">${highlight(it.model, terms)}</span>
        <span class="brand">${highlight(it.brand, terms)}</span>
      </p>
      ${meta.length ? `<p class="metaline">${meta.join('')}</p>` : ''}
    </div>
    <div class="actions">
      ${drivers.map((k) => actionHtml(it, k, k.key === primaryKey)).join('')}
      ${drivers.length && extras.length ? '<span class="sep" aria-hidden="true"></span>' : ''}
      ${extras.map((k) => actionHtml(it, k, k.key === primaryKey)).join('')}
    </div>
  </li>`;
}

const setStatus = (html) => { statusBox.innerHTML = html; };

function render() {
  const query = input.value.trim();
  const { terms, list } = search(query);
  active = -1;
  input.removeAttribute('aria-activedescendant');

  countBox.textContent = query ? `${list.length}/${items.length}` : `${items.length} modelos`;
  clearBtn.classList.toggle('hidden', !query);

  rowCount = Math.min(list.length, MAX_ROWS);

  if (!list.length) {
    results.innerHTML = '';
    setStatus(`<div class="panel">
      <p class="panel-title">Nada encontrado para &ldquo;${escapeHtml(query)}&rdquo;.</p>
      <p class="panel-body">Tente só o número do modelo (ex.: <b>4200</b> em vez de &ldquo;Bematech MP-4200 TH&rdquo;), ou busque só pela marca.</p>
    </div>`);
    return;
  }

  // Teto de linhas: o DOM é reconstruído a cada tecla, e ninguém percorre 300 resultados na mão.
  const shown = list.slice(0, MAX_ROWS);
  setStatus(query ? '' : '<p class="hint">Digite o modelo da impressora — ou role a lista completa abaixo.</p>');
  results.innerHTML =
    shown.map((it, i) => rowHtml(it, terms, i)).join('') +
    (list.length > shown.length
      ? `<li class="more" role="presentation">Mostrando ${shown.length} de ${list.length}. Refine a busca para ver o resto.</li>`
      : '');
  if (query) setActive(0);
}

function setActive(i) {
  const rows = results.children;
  if (!rowCount) return;
  if (active >= 0 && rows[active]) {
    rows[active].classList.remove('is-active');
    rows[active].setAttribute('aria-selected', 'false');
  }
  active = Math.max(0, Math.min(i, rowCount - 1));
  const row = rows[active];
  row.classList.add('is-active');
  row.setAttribute('aria-selected', 'true');
  input.setAttribute('aria-activedescendant', row.id);
  row.scrollIntoView({ block: 'nearest' });
}

// --- toast + copiar ---------------------------------------------------------
let toastTimer;
function toast(msg, isError) {
  toastBox.textContent = msg;
  toastBox.classList.toggle('is-error', !!isError);
  toastBox.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastBox.classList.remove('is-on'), 2400);
}

function legacyCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

async function copy(text) {
  // A Clipboard API só existe em contexto seguro e ainda pode negar permissão;
  // file:// e janela sem foco caem no execCommand.
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      toast('Link copiado');
      return;
    }
  } catch {
    /* cai no fallback */
  }
  if (legacyCopy(text)) toast('Link copiado');
  else toast('Não foi possível copiar. Use o botão direito > copiar endereço do link.', true);
}

// --- eventos ----------------------------------------------------------------
function primaryLink(index) {
  const row = results.children[index];
  return row && row.querySelector('a[data-primary="1"]');
}

input.addEventListener('input', render);

input.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    setActive(active + 1);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    setActive(active - 1);
  } else if (e.key === 'Enter') {
    const link = primaryLink(active < 0 ? 0 : active);
    if (link) {
      e.preventDefault();
      link.click();
      toast('Baixando ' + link.title.replace(/^Baixar /, ''));
    }
  } else if (e.key === 'Escape') {
    if (input.value) {
      input.value = '';
      render();
    } else {
      input.blur();
    }
  }
});

document.addEventListener('keydown', (e) => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
  if ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
    e.preventDefault();
    input.focus();
    input.select();
  } else if (e.key === 'Escape' && !typing) {
    if (input.value) {
      input.value = '';
      render();
    }
    input.focus();
  }
});

clearBtn.addEventListener('click', () => {
  input.value = '';
  render();
  input.focus();
});

results.addEventListener('click', (e) => {
  const btn = e.target.closest('.copy-btn');
  if (btn) {
    e.preventDefault();
    copy(btn.dataset.url);
    return;
  }
  const row = e.target.closest('.row');
  if (row && row.dataset.i !== undefined) setActive(Number(row.dataset.i));
});

// --- boot -------------------------------------------------------------------
function skeleton() {
  results.innerHTML = Array.from(
    { length: 8 },
    () => '<li class="row" role="presentation"><span class="sk w-8 h-8 rounded-sm"></span><span class="sk h-4 flex-1 max-w-xs"></span><span class="sk h-7 w-28"></span></li>'
  ).join('');
}

function buildItems(raw) {
  const known = new Set(KINDS.map((k) => k.key));
  return raw.map((it) => {
    const downloads = it.downloads || {};
    const kinds = KINDS.filter((k) => downloads[k.key]);
    // Chave nova no manifesto que este arquivo ainda não rotula: mostra assim mesmo.
    for (const key of Object.keys(downloads)) {
      if (downloads[key] && !known.has(key)) {
        kinds.push({ key, label: LABELS[key] || key.replace(/_/g, ' '), group: 'extra' });
      }
    }
    return {
      ...it,
      downloads,
      kinds,
      _model: fold(it.model || ''),
      _brand: fold(it.brand || ''),
      _rest: fold(`${it.version || ''} ${it.note || ''}`),
      sort: `${it.brand} ${it.model}`,
    };
  });
}

async function init() {
  skeleton();
  let data;
  try {
    const res = await fetch(MANIFEST, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    data = await res.json();
  } catch (err) {
    results.innerHTML = '';
    countBox.textContent = '—';
    setStatus(`<div class="panel">
      <p class="panel-title">Não foi possível carregar o catálogo (${escapeHtml(err.message)}).</p>
      <p class="panel-body">Confira se <code>${MANIFEST}</code> existe e se a página está sendo servida por HTTP — abrir o arquivo direto pelo <code>file://</code> bloqueia a leitura.</p>
    </div>`);
    return;
  }

  items = buildItems(data.items || []);
  render();
  input.focus();
}

init();
