// Uso: npx -p opentype.js node scripts/gen-logo.cjs public <caminho do .woff da Lilita One>
// Gera os logos do GBJ I com as letras convertidas em caminhos (Lilita One, SIL OFL)
const o = require('opentype.js');
const fs = require('fs');
const font = o.parse(fs.readFileSync(process.argv[3] || __dirname + '/lilita-one-latin-400-normal.woff').buffer);
const out = process.argv[2];

function textPath(str, size, cx, baseline, spacing = 0) {
  // centraliza horizontalmente em cx
  const glyphs = font.stringToGlyphs(str);
  let w = 0;
  glyphs.forEach((g, i) => { w += (g.advanceWidth / font.unitsPerEm) * size + (i < glyphs.length - 1 ? spacing : 0); });
  let x = cx - w / 2;
  let d = '';
  glyphs.forEach((g) => {
    d += g.getPath(x, baseline, size).toPathData(2);
    x += (g.advanceWidth / font.unitsPerEm) * size + spacing;
  });
  return d;
}

// rosa dos ventos (a Bússola do Navegador)
function compass(cx, cy, r) {
  const pts = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 4 === 0 ? r : i % 2 === 0 ? r * 0.55 : r * 0.3;
    pts.push(`${(cx + Math.cos(a) * rr).toFixed(1)},${(cy + Math.sin(a) * rr).toFixed(1)}`);
  }
  return pts.join(' ');
}

const defs = `
  <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#fff7c2"/>
    <stop offset="0.45" stop-color="#ffd23f"/>
    <stop offset="1" stop-color="#ff8a1a"/>
  </linearGradient>
  <linearGradient id="badge" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#ff5a5f"/>
    <stop offset="1" stop-color="#c1121f"/>
  </linearGradient>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#1d0f45"/>
    <stop offset="0.5" stop-color="#7b2cbf"/>
    <stop offset="0.8" stop-color="#ff4d6d"/>
    <stop offset="1" stop-color="#ffb347"/>
  </linearGradient>`;

// palavra GBJ + selo "I", centrados em (cx, baseline)
function mark(cx, base, size, skew = -8) {
  const gbj = textPath('GBJ', size, cx - size * 0.32, base, -size * 0.02);
  const bx = cx + size * 0.9;
  const bw = size * 0.42, bh = size * 0.62;
  const by = base - size * 0.6;
  const i = textPath('I', size * 0.58, bx, by + bh * 0.8);
  const s = size / 100;
  return `
  <g transform="translate(${cx} ${base}) skewX(${skew}) translate(${-cx} ${-base})">
    <circle cx="${cx - size * 0.32}" cy="${base - size * 0.36}" r="${size * 0.74}" fill="none" stroke="#00c2c7" stroke-width="${7 * s}" opacity="0.9"/>
    <circle cx="${cx - size * 0.32}" cy="${base - size * 0.36}" r="${size * 0.74}" fill="none" stroke="#1b1035" stroke-width="${2 * s}" stroke-dasharray="${3 * s} ${9 * s}" opacity="0.8"/>
    <polygon points="${compass(cx - size * 0.32, base - size * 0.36, size * 0.95)}" fill="#00c2c7" stroke="#1b1035" stroke-width="${4 * s}" stroke-linejoin="round"/>
    <path d="${gbj}" fill="#1b1035" stroke="#1b1035" stroke-width="${22 * s}" stroke-linejoin="round" transform="translate(${5 * s} ${7 * s})"/>
    <path d="${gbj}" fill="url(#fill)" stroke="#1b1035" stroke-width="${12 * s}" stroke-linejoin="round" paint-order="stroke"/>
    <path d="${gbj}" fill="none" stroke="#ffffff" stroke-width="${1.5 * s}" opacity="0.35" transform="translate(${-1.5 * s} ${-1.5 * s})"/>
    <path d="M${bx - bw / 2 + 8 * s} ${by} L${bx + bw / 2} ${by} L${bx + bw / 2 - 8 * s} ${by + bh} L${bx - bw / 2} ${by + bh} Z" fill="#1b1035" transform="translate(${5 * s} ${7 * s})"/>
    <path d="M${bx - bw / 2 + 8 * s} ${by} L${bx + bw / 2} ${by} L${bx + bw / 2 - 8 * s} ${by + bh} L${bx - bw / 2} ${by + bh} Z" fill="url(#badge)" stroke="#1b1035" stroke-width="${8 * s}" stroke-linejoin="round"/>
    <path d="${i}" fill="#fff8ee"/>
  </g>`;
}

const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>${defs}</defs>
  <rect width="512" height="512" rx="104" fill="url(#sky)"/>
  <circle cx="380" cy="300" r="80" fill="#ffd23f" opacity="0.9"/>
  <path d="M0 400 C70 380 110 300 165 330 C200 350 215 270 250 250 C285 230 330 330 380 340 C430 350 470 300 512 320 L512 512 L0 512Z" fill="#1b1035"/>
  <path d="M0 450 Q128 425 256 450 T512 450 L512 512 L0 512Z" fill="#00a6a6"/>
  <path d="M0 468 Q128 443 256 468 T512 468" stroke="#fff" stroke-width="7" fill="none" opacity="0.7"/>
  ${mark(232, 300, 150)}
</svg>
`;

const word = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 350">
  <defs>${defs}</defs>
  ${mark(290, 262, 200)}
</svg>
`;

fs.writeFileSync(out + '/logo.svg', icon);
fs.writeFileSync(out + '/logo-wordmark.svg', word);
console.log('ok');
fs.writeFileSync(out + '/logo-maskable.svg', icon.replace('rx="104"', 'rx="0"'));
