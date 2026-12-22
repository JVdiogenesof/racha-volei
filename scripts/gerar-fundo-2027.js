// Gera public/tema-2027/fundo-celular.webp e fundo-pc.webp (visual 2027).
// Celular: node scripts/gerar-fundo-2027.js 1080 1920 19 public/tema-2027/fundo-celular.webp
// PC: BYH=1 OX=-0.42 OY=0.22 node scripts/gerar-fundo-2027.js 1920 1080 19 public/tema-2027/fundo-pc.webp
// Gera o fundo do visual 2027: campo fluido (com "estrela" onde as cristas se cruzam),
// linhas de contorno estilo mapa topográfico e granulado. Uso: node gen.js W H seed saida
const sharp = require(process.argv[6] || "sharp");
const [W, H, SEED] = [Number(process.argv[2]), Number(process.argv[3]), Number(process.argv[4])];
const out = process.argv[5];
let s = SEED; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
const P = new Uint8Array(512); { const p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) P[i] = p[i & 255]; }
const G = [[1,1],[-1,1],[1,-1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]];
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
function noise(x, y) { const X = Math.floor(x), Y = Math.floor(y); const xf = x - X, yf = y - Y; const xi = X & 255, yi = Y & 255;
  const g = (i, j, dx, dy) => { const v = G[P[P[i] + j] & 7]; return v[0] * dx + v[1] * dy; };
  const u = fade(xf), v = fade(yf);
  const a = g(xi, yi, xf, yf) + u * (g(xi + 1, yi, xf - 1, yf) - g(xi, yi, xf, yf));
  const b = g(xi, yi + 1, xf, yf - 1) + u * (g(xi + 1, yi + 1, xf - 1, yf - 1) - g(xi, yi + 1, xf, yf - 1));
  return (a + v * (b - a)) * 0.9; }
const fbm = (x, y, o = 3) => { let t = 0, a = 1, f = 1, n = 0; for (let i = 0; i < o; i++) { t += a * noise(x * f, y * f); n += a; a *= 0.5; f *= 2.03; } return t / n; };
const S = (process.env.BYH ? H * 1.778 : Math.max(W, H)) / 1.05; const OX = Number(process.env.OX || 0), OY = Number(process.env.OY || 0); // escala: poucas formas grandes
const field = new Float32Array(W * H), topo = new Float32Array(W * H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const u = x / S + OX, v = y / S + OY;
  const wx = fbm(u + 3.1, v + 1.7, 2), wy = fbm(u - 2.3, v + 5.2, 2);
  field[y * W + x] = fbm(u + 1.25 * wx, v + 1.25 * wy, 1) + 0.35 * (v - 0.55 * u) * 0.6 - 0.1;
  const tu = u * 1.6 + 0.8 * wy, tv = v * 1.6 + 0.8 * wx;
  topo[y * W + x] = fbm(tu + 7, tv - 4, 2);
}
const mix = (a, b, t) => a + (b - a) * t;
const lerpC = (c1, c2, t) => [mix(c1[0], c2[0], t), mix(c1[1], c2[1], t), mix(c1[2], c2[2], t)];
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
// paleta: roxo escuro -> violeta -> lilás claro -> limão -> quase branco (no vinco)
const stops = [[0, hex("#150a35")], [0.42, hex("#341a8c")], [0.68, hex("#7a55f0")], [0.86, hex("#cdbdff")], [0.93, hex("#c6f432")], [0.985, hex("#f6ffd8")], [1, hex("#ffffff")]];
const ramp = (t) => { for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) { const [a, ca] = stops[i - 1], [b, cb] = stops[i]; return lerpC(ca, cb, (t - a) / (b - a)); } return stops[stops.length - 1][1]; };
const buf = Buffer.alloc(W * H * 3);
const L = 16; // número de níveis das linhas de contorno
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = y * W + x; const n = field[i]; const u = x / S + OX, v = y / S + OY;
  const k = 4.6 * (0.75 + 1.1 * Math.max(0, fbm(u * 1.4 + 20, v * 1.4 + 9, 1) + 0.25)); const t = Math.exp(-Math.abs(n) * k); // crista estreita onde n=0 -> "estrela" no cruzamento
  let c = ramp(Math.min(1, t)); const core = Math.exp(-Math.abs(n) * 90); c = lerpC(c, [255,255,255], core * 0.9);
  // linhas topográficas, largura constante em pixels
  const xm = Math.min(W - 1, x + 1), ym = Math.min(H - 1, y + 1);
  const gx = (topo[y * W + xm] - topo[i]), gy = (topo[ym * W + x] - topo[i]);
  const gm = Math.hypot(gx, gy) * L + 1e-6; const f = topo[i] * L; const d = Math.abs(f - Math.round(f)) / gm;
  const line = Math.max(0, 1 - d / 1.5) * Math.pow(1 - t, 2) * 0.85 * Math.max(0, Math.min(1, fbm(u * 0.9 + 11, v * 0.9 - 3, 1) * 3 + 0.35));
  c = lerpC(c, hex("#d9cfff"), line);
  const g = 0; // o granulado vem por cima, em public/tema-2027/grao.png
  buf[i * 3] = Math.max(0, Math.min(255, c[0] + g)); buf[i * 3 + 1] = Math.max(0, Math.min(255, c[1] + g)); buf[i * 3 + 2] = Math.max(0, Math.min(255, c[2] + g));
}
sharp(buf, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 82 }).toFile(out).then((r) => console.log(out, r.size));
