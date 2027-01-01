// Собирает src/* в shikimori-theme.css и theme-data.js (данные конструктора): node build.js
// Блок настроек (palette.css) остаётся читаемым, остальное сжимается без изменения смысла.
// node build.js --own файл.css        — только тема в указанный файл, со скрытием рекламы
// node build.js --own файл.css --raw  — то же без сжатия, для отладки
const fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8').trim();

function minify(css) {
  const keep = [];
  css = css.replace(/\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|url\([^)]*\)/g,
    m => m.startsWith('/*') ? '' : '\u0001' + (keep.push(m) - 1) + '\u0001');
  css = css.replace(/\s+/g, ' ')
    .replace(/\s*([{};])\s*/g, '$1')
    .replace(/;}/g, '}')
    .replace(/([{;])([\w-]+): /g, '$1$2:')
    .replace(/, /g, ',')
    .replace(/ !important/g, '!important')
    .replace(/ > /g, '>')
    .replace(/rgba\((\d+),(\d+),(\d+),1\)/g, (m, r, g, b) => '#' + [r, g, b].map(x => (+x).toString(16).padStart(2, '0')).join(''))
    .replace(/([ ,:(])0\.(\d)/g, '$1.$2');
  return css.replace(/\u0001(\d+)\u0001/g, (m, i) => keep[i]).trim();
}

// Разбор на правила верхнего уровня: {sel, decl} или {at, body}
function parse(s) {
  const out = []; let i = 0;
  while (i < s.length) {
    const b = s.indexOf('{', i); if (b < 0) break;
    const sel = s.slice(i, b).trim();
    if (sel[0] === '@') { let d = 1, j = b + 1; while (d) { if (s[j] === '{') d++; else if (s[j] === '}') d--; j++; } out.push({ at: sel, body: s.slice(b + 1, j - 1) }); i = j; }
    else { const e = s.indexOf('}', b); out.push({ sel, decl: s.slice(b + 1, e) }); i = e + 1; }
  }
  return out;
}
const props = d => d.split(';').map(x => x.split(':')[0].trim()).filter(Boolean);
const vendor = s => /:-|@/.test(s);
const print = r => r.at ? r.at + '{' + r.body + '}' : r.sel + '{' + r.decl + '}';

// Только безопасные слияния: порядок правил не меняется.
function dedupe(css) {
  const rules = parse(css), out = [];
  for (const r of rules) {
    if (r.at) {
      // @media-блок, целиком повторяющий более ранние правила, которые никто не перебивал
      const inner = parse(r.body);
      const ok = inner.length && inner.every(x => {
        if (x.at) return false;
        for (let j = out.length - 1; j >= 0; j--) {
          const p = out[j];
          if (!p.at && p.sel.split(',').includes(x.sel) && p.decl === x.decl) return true;
          const used = new Set(p.at ? parse(p.body).flatMap(y => y.at ? ['*'] : props(y.decl)) : props(p.decl));
          if (used.has('*') || props(x.decl).some(k => used.has(k))) return false;
        }
        return false;
      });
      if (ok) continue;
    } else {
      const p = out[out.length - 1];
      if (p && !p.at && p.decl === r.decl && !vendor(p.sel) && !vendor(r.sel)) { if (!p.sel.split(',').includes(r.sel)) p.sel += ',' + r.sel; continue; }
    }
    out.push({ ...r });
  }
  return out.map(print).join('\n');
}
const lines = css => parse(css).map(print).join('\n');

const ownAt = process.argv.indexOf('--own'), own = ownAt > 0 && process.argv[ownAt + 1], raw = process.argv.includes('--raw');
if (ownAt > 0 && (!own || own.startsWith('--')) || raw && !own) { console.error('Укажите файл: node build.js --own файл.css [--raw]'); process.exit(1); }
// Необязательные куски design.css: /* @opt имя */ ... /* @end */
const OPT = /\/\* @opt (\w+) \*\/([\s\S]*?)\/\* @end \*\//g;
// Без --own собирается версия для публикации: без скрытия рекламы
const pub = !own;
// Выключены, пока их не включат в конструкторе: в готовые файлы темы не попадают
const OFF = ['pin', 'bubble', 'nohot', 'newstext', 'nosect', 'score', 'seen', 'mark', 'norate', 'nomal', 'nostudio', 'nowatch', 'norank', 'descup', 'romaji', 'herobig', 'offtop', 'blurimg', 'nochart', 'noach'];
const HEAD = '/* ===== Ниже — сжатый код темы. Исходники: src/ ===== */';
const palette = read('palette.css'), recolor = read('recolor.css'), design = read('design.css').replace(/COVER_FILTER\(([\d, ]+)\)/g, (m, n) => require('./src/cover-filter.js')(...n.split(',').map(Number)));

// Куски по порядку: {css} нужен всегда, {opt, css} по выбору
function chunks() {
  const out = [], add = (css, opt) => { css = lines(minify(css)); if (css) out.push(opt ? { opt, css } : { css }); };
  let i = 0, m; OPT.lastIndex = 0;
  while ((m = OPT.exec(design))) { add(design.slice(i, m.index)); add(m[2], m[1]); i = OPT.lastIndex; }
  add(design.slice(i));
  return out;
}
const base = dedupe(minify(recolor)), segs = chunks();
for (const n of ['ads', ...OFF]) if (!segs.some(s => s.opt === n)) throw new Error('Нет блока @opt ' + n);
const compact = skip => [palette, HEAD, base, segs.filter(s => !skip.includes(s.opt)).map(s => s.css).join('\n')].join('\n\n') + '\n';
const out = raw
  ? [palette, '/* ===== Перекраска стандартных стилей (сгенерировано) ===== */', recolor, '/* ===== Дизайн ===== */', design.replace(OPT, (m, n) => OFF.includes(n) ? '' : m)].join('\n\n') + '\n'
  : compact(pub ? ['ads', ...OFF] : OFF);
const file = pub ? path.join(__dirname, 'shikimori-theme.css') : path.resolve(own);
fs.writeFileSync(file, out);
console.log(path.basename(file), out.length);
if (pub) {
  fs.writeFileSync(path.join(__dirname, 'theme-data.js'),
    '// Собрано командой node build.js, руками не править\nwindow.THEME = ' + JSON.stringify({ palette, head: HEAD, base, segs }).replace(/<\//g, '<\\/') + ';\n');
  console.log('theme-data.js', segs.filter(s => s.opt).map(s => s.opt).join(' '));
}
