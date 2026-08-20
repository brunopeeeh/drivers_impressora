// Gera data/index.json (catálogo plano consumido pelo frontend estático) a partir de drivers.json.
// Node puro, sem dependências.
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BASE_URL = (process.env.DRIVERS_BASE_URL || 'https://raw.githubusercontent.com/brunopeeeh/drivers_impressora/main').replace(/\/+$/, '');
const LOGOS_DIR = join(ROOT, 'assets', 'logos');

// Chaves sempre presentes em downloads, mesmo que null. Chaves extras do drivers.json
// (virtualcom, usb_serial, ...) são preservadas.
const DOWNLOAD_KEYS = ['driver_x86', 'driver_x64', 'driver', 'utility', 'manual'];

const slug = (s) => s
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/\+/g, '-plus') // VOX x VOX+ colidiriam sem isto
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '');

// Logos no repo têm caixa inconsistente (Epson.png x bematech.png) — casa sem diferenciar caixa.
const logoFiles = existsSync(LOGOS_DIR) ? readdirSync(LOGOS_DIR) : [];
function findLogo(brand) {
  const want = `${brand.toLowerCase().replace(/\s+/g, '')}.png`;
  const hit = logoFiles.find((f) => f.toLowerCase().replace(/\s+/g, '') === want);
  return hit ? `assets/logos/${hit}` : null;
}

const missing = [];
function normalizeUrl(url) {
  if (!url) return null;
  const abs = /^https?:\/\//i.test(url) ? url : `${BASE_URL}/${String(url).replace(/^\/+/, '')}`;
  // Drift: URL apontando para dentro deste repo precisa ter o arquivo no disco.
  // Prefixo completo, nao "/main/" solto: host externo com /main/ no caminho daria falso positivo.
  const prefix = `${BASE_URL}/`;
  if (abs.startsWith(prefix)) {
    const relPath = decodeURIComponent(abs.slice(prefix.length));
    if (!existsSync(join(ROOT, relPath))) missing.push(relPath);
  }
  return abs;
}

const drivers = JSON.parse(readFileSync(join(ROOT, 'drivers.json'), 'utf8'));
const items = [];
for (const [brand, models] of Object.entries(drivers.printers)) {
  for (const model of models) {
    const downloads = Object.fromEntries(DOWNLOAD_KEYS.map((k) => [k, null]));
    for (const [k, v] of Object.entries(model.download || {})) downloads[k] = normalizeUrl(v);
    items.push({
      id: slug(`${brand}-${model.modelo}`),
      brand,
      model: model.modelo,
      version: model.versao ?? null,
      note: model.observacao ?? null,
      logo: findLogo(brand),
      downloads,
    });
  }
}

const dupes = items.map((i) => i.id).filter((id, i, a) => a.indexOf(id) !== i);
mkdirSync(join(ROOT, 'data'), { recursive: true });
writeFileSync(
  join(ROOT, 'data', 'index.json'),
  JSON.stringify({ baseUrl: BASE_URL, count: items.length, items }, null, 2) + '\n'
);

const uniqueMissing = [...new Set(missing)].sort();
console.log(`itens: ${items.length}`);
if (dupes.length) console.log(`ids duplicados: ${[...new Set(dupes)].join(', ')}`);
console.log(`arquivos faltando: ${uniqueMissing.length}`);
for (const m of uniqueMissing) console.log(`  - ${m}`);

// Relatorio em log de CI ninguem le: drift derruba o build.
if (uniqueMissing.length || dupes.length) process.exit(1);
