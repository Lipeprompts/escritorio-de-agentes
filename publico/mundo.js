// O escritório em 3D: sala, móveis, telas e bonecos. Tudo desenhado por código.
import * as T from './lib/three.module.js';
import { LETREIRO, SIMBOLO } from './letreiro.js';
import { mergeGeometries } from './lib/BufferGeometryUtils.js';

export const LARGO = 20, FUNDO = 13;
export const cena = new T.Scene();
cena.background = new T.Color('#0e1428');
export const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 120);
const CENTRO = new T.Vector3(LARGO / 2, 1.1, FUNDO / 2);
camera.position.copy(CENTRO).add(new T.Vector3(30, 25.5, 30)); camera.lookAt(CENTRO);

// ---------- peças ----------
const partes = [], brilho = [], m4 = new T.Matrix4(), eul = new T.Euler(), qua = new T.Quaternion(), um = new T.Vector3(1, 1, 1);
function geo(w, h, d, cor, x, y, z, ry = 0, rx = 0, rz = 0) {
  const g = new T.BoxGeometry(w, h, d); g.deleteAttribute('uv');
  m4.compose(new T.Vector3(x, y + h / 2, z), qua.setFromEuler(eul.set(rx, ry, rz)), um); g.applyMatrix4(m4);
  const c = new T.Color(cor), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new T.BufferAttribute(a, 3)); return g;
}
const e = (...a) => partes.push(geo(...a));      // peça fixa
const luz = (...a) => brilho.push(geo(...a));    // peça que brilha
export const obstaculos = [];
const bloqueia = (x0, z0, x1, z1) => obstaculos.push([x0, z0, x1, z1]);
function pintura(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.magFilter = T.NearestFilter; t.generateMipmaps = false; t.minFilter = T.LinearFilter; return t; }
function plano(w, h, mat, x, y, z, ry = 0, rx = 0) { const p = new T.Mesh(new T.PlaneGeometry(w, h), mat); p.position.set(x, y, z); p.rotation.set(rx, ry, 0); cena.add(p); return p; }

// ---------- sala ----------
const madeira = pintura(640, 416, (g, w, h) => {
  const tons = ['#b9794a', '#c08151', '#b27145', '#c68857'];
  for (let y = 0, n = 0; y < h; y += 13, n++) for (let x = -((n * 47) % 90); x < w; x += 90) { g.fillStyle = tons[(n * 3 + Math.floor(x / 90) + 9) % 4]; g.fillRect(x, y, 90, 13); g.fillStyle = '#8f5835'; g.fillRect(x, y, 1, 13); g.fillRect(x, y + 12, 90, 1); g.fillStyle = '#00000012'; g.fillRect(x + 14, y + 5, 40, 1); }
});
const chao = plano(LARGO, FUNDO, new T.MeshLambertMaterial({ map: madeira }), LARGO / 2, 0, FUNDO / 2, 0, -Math.PI / 2); chao.receiveShadow = true;
e(LARGO + .5, .5, FUNDO + .5, '#5b3626', LARGO / 2, -.52, FUNDO / 2);
const H = 3.3, creme = '#e9dccb', azul = '#33426b';
e(LARGO + .25, H, .25, creme, LARGO / 2 - .12, 0, -.125); e(.25, H, FUNDO, creme, -.125, 0, FUNDO / 2);
e(LARGO + .25, 1, .06, azul, LARGO / 2, 0, .03); e(.06, 1, FUNDO, azul, .03, 0, FUNDO / 2);
e(LARGO, .09, .1, '#E11D2A', LARGO / 2, 1, .05); e(.1, .09, FUNDO, '#E11D2A', .05, 1, FUNDO / 2);
e(LARGO + .5, .12, .35, '#7a5140', LARGO / 2 - .1, H, -.125); e(.35, .12, FUNDO + .1, '#7a5140', -.125, H, FUNDO / 2);
function tapete(x, z, w, d, cor, borda) { e(w, .03, d, borda, x, 0, z); e(w - .24, .035, d - .24, cor, x, 0, z); }
tapete(5.6, 7.7, 10.4, 8.6, '#3a5a8c', '#2c4570'); tapete(3.1, 1.85, 4.6, 3, '#a81a25', '#7c1219'); tapete(16.4, 6.9, 6.2, 4.6, '#2f7d74', '#225c56');
const cidade = pintura(96, 56, (g, w, h) => {
  const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, '#182253'); f.addColorStop(1, '#5a4a8c'); g.fillStyle = f; g.fillRect(0, 0, w, h);
  g.fillStyle = '#ffe9b8'; g.fillRect(74, 8, 7, 7); for (let i = 0; i < 26; i++) { g.fillStyle = '#dfe6ff'; g.fillRect((i * 37) % w, (i * 13) % 26, 1, 1); }
  for (let i = 0; i < 11; i++) { const a = 16 + (i * 17) % 24, x = i * 9 - 2; g.fillStyle = i % 2 ? '#20284f' : '#2a3463'; g.fillRect(x, h - a, 8, a); for (let y = h - a + 2; y < h; y += 3) for (let k = 1; k < 7; k += 2) if ((i * 7 + y * 3 + k) % 5 < 2) { g.fillStyle = '#ffcf7a'; g.fillRect(x + k, y, 1, 1); } }
});
const vidro = new T.MeshBasicMaterial({ map: cidade });
function janela(p, lado) {
  if (lado === 'x') { e(2.7, 1.72, .1, '#4a3a3a', p, 1.3, .04); plano(2.5, 1.5, vidro, p, 2.16, .1); e(.07, 1.5, .06, '#4a3a3a', p, 1.41, .12); e(2.9, .09, .3, '#f3e8da', p, 1.24, .12); }
  else { e(.1, 1.72, 2.7, '#4a3a3a', .04, 1.3, p); plano(2.5, 1.5, vidro, .1, 2.16, p, Math.PI / 2); e(.06, 1.5, .07, '#4a3a3a', .12, 1.41, p); e(.3, .09, 2.9, '#f3e8da', .12, 1.24, p); }
}
janela(5.2, 'z'); janela(8.4, 'z'); janela(11.4, 'z'); janela(18.2, 'x');

// letreiro aceso do canal, relógio e quadros
const letreiro = pintura(1200, 300, (g) => g.scale(3, 3));
const simbolo = new Image(); simbolo.src = 'simbolo.png';
Promise.all([document.fonts.load('800 50px Jakarta'), simbolo.decode()]).catch(() => {}).then(() => { const g = letreiro.image.getContext('2d'); const x = SIMBOLO ? 104 : 14; if (SIMBOLO) { g.fillStyle = '#E11D2A'; g.beginPath(); g.roundRect(4, 8, 84, 84, 16); g.fill(); g.drawImage(simbolo, 14, 18, 64, 64); } g.fillStyle = '#fff6ea'; let corpo = 46; do g.font = `800 ${corpo--}px Jakarta`; while (g.measureText(LETREIRO).width > 392 - x && corpo > 18); g.textBaseline = 'middle'; g.fillText(LETREIRO, x, 52); letreiro.needsUpdate = true; });
e(4.4, 1.25, .1, '#1b2444', 8.3, 1.55, .05); plano(4.1, 1.025, new T.MeshBasicMaterial({ map: letreiro, transparent: true }), 8.3, 2.18, .115); luz(4.4, .05, .05, '#ff6b74', 8.3, 1.5, .1);
e(.72, .72, .08, '#1b1d28', 4.9, 1.9, .04); e(.6, .6, .03, '#f8f3ea', 4.9, 1.96, .09); e(.05, .24, .02, '#1b1d28', 4.9, 2.26, .12); e(.18, .05, .02, '#E11D2A', 4.97, 2.24, .12);
for (const [x, c, d] of [[2.3, '#e9c46a', '#E11D2A'], [3.6, '#3f6fb5', '#f3e8da']]) { e(.95, 1.1, .07, '#5a3527', x, 1.55, .04); e(.8, .95, .03, c, x, 1.62, .08); e(.4, .4, .02, d, x, 1.85, .11, 0, 0, .5); }

// ---------- móveis ----------
function planta(x, z, t = 1) {
  e(.42 * t, .4 * t, .42 * t, '#b8543c', x, 0, z); e(.48 * t, .08 * t, .48 * t, '#d06a4e', x, .38 * t, z);
  for (let i = 0; i < 11; i++) { const a = i * 2.4, r = (.12 + (i % 3) * .1) * t; e(.13 * t, (.55 + (i % 4) * .16) * t, .06 * t, ['#2f8a53', '#3fa567', '#256e43'][i % 3], x + Math.cos(a) * r, .4 * t, z + Math.sin(a) * r, -a, 0, -.35 - (i % 3) * .12); }
  bloqueia(x - .25, z - .25, x + .25, z + .25);
}
function estante(x, z, lado) {
  const cores = ['#E11D2A', '#e9c46a', '#3f6fb5', '#f3e8da', '#2e9e62', '#8c4a9e'];
  const p = (w, h, d, c, a, y, b) => lado === 'x' ? e(w, h, d, c, x + a, y, z + b) : e(d, h, w, c, x + b, y, z + a);
  p(1.7, 2.1, .1, '#5a3527', 0, 0, -.18); p(.09, 2.1, .46, '#6f4433', -.82, 0, 0); p(.09, 2.1, .46, '#6f4433', .82, 0, 0);
  for (let s = 0; s < 5; s++) { p(1.6, .07, .44, '#7f5240', 0, s * .5 + .03, 0); if (s < 4) for (let i = 0, k = -.7; k < .68; i++) { const w = .07 + ((i * 5 + s) % 4) * .022; p(w - .012, .28 + ((i * 3 + s) % 4) * .04, .26, cores[(i * 5 + s * 2) % 6], k, s * .5 + .1, .02); k += w + ((i + s) % 6 === 5 ? .16 : 0); } }
  lado === 'x' ? bloqueia(x - .85, z - .25, x + .85, z + .25) : bloqueia(x - .25, z - .85, x + .25, z + .85);
}
planta(.55, 3.7); planta(7.95, .55); planta(11.3, .6); planta(.55, 12.3, 1.15); planta(11.3, 12.3, 1.1); planta(19.4, 12.3, 1.2); planta(19.4, 3.6);
estante(.35, 1.2, 'z'); estante(13.1, .3, 'x');

export const telas = {};
function monitor(id, x, y, z, ry, w = .82, h = .5) {
  const c = document.createElement('canvas'); c.width = 48; c.height = 30;
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.magFilter = T.NearestFilter;
  const s = Math.sin(ry), k = Math.cos(ry);
  e(w + .08, h + .08, .07, '#1b1d28', x, y + .16, z, ry); e(.1, .2, .08, '#2b2e3c', x - s * .04, y, z - k * .04, ry); e(.34, .03, .2, '#2b2e3c', x, y, z, ry);
  plano(w, h, new T.MeshBasicMaterial({ map: t }), x + s * .042, y + .2 + h / 2, z + k * .042, ry);
  (telas[id] ??= []).push({ g: c.getContext('2d'), t });
}
function cadeira(x, z, ry, cor = '#27304d') {
  const s = Math.sin(ry), k = Math.cos(ry); // ry: para onde a pessoa olha
  e(.5, .04, .1, '#1b1d28', x, .04, z, ry); e(.1, .04, .5, '#1b1d28', x, .04, z, ry); e(.08, .32, .08, '#3b3f52', x, .06, z);
  e(.52, .1, .5, cor, x, .37, z, ry); e(.5, .42, .08, cor, x - s * .29, .5, z - k * .29, ry);
}
export const mesas = {}, luzes = {};
function mesa(id, x, z, telasQtd, cor) {
  // A pessoa senta na frente (z maior) e olha para a tela.
  e(2, .08, .95, '#c07f52', x, .7, z); e(1.94, .3, .06, '#8a5538', x, .4, z - .42); for (const a of [-.93, .93]) e(.08, .7, .85, '#8a5538', x + a, 0, z);
  e(.42, .56, .7, '#a3683f', x + .68, .12, z); luz(.12, .03, .02, '#ffd98a', x + .68, .5, z + .36);
  if (telasQtd === 3) { monitor(id, x - .68, .78, z - .12, .42, .62, .44); monitor(id, x, .78, z - .24, 0, .72, .46); monitor(id, x + .68, .78, z - .12, -.42, .62, .44); }
  else if (telasQtd === 2) { monitor(id, x - .42, .78, z - .2, .16, .72, .46); monitor(id, x + .42, .78, z - .2, -.16, .72, .46); }
  else monitor(id, x, .78, z - .2, 0);
  e(.56, .03, .18, '#e8e3dc', x - .05, .78, z + .24); e(.1, .03, .14, '#e8e3dc', x + .38, .78, z + .24); e(.11, .13, .11, cor, x - .8, .78, z + .22);
  cadeira(x, z + .98, Math.PI); bloqueia(x - 1, z - .5, x + 1, z + .5);
  mesas[id] = { senta: [x, z + .93], acesso: [x, z + 1.62], olha: Math.PI, visita: [x + .95, z + 1.15], papel: [x + .75, z + .1] };
  const l = new T.PointLight('#6fb7ff', 0, 3.4, 1.6); l.position.set(x, 1.35, z + .75); cena.add(l); luzes[id] = l;
}
// Líder: mesa virada para a equipe
e(2.5, .09, 1, '#7a3f2c', 3.1, .7, 1.95); e(2.4, .62, .07, '#63301f', 3.1, .08, 2.38); luz(.3, .3, .02, '#E11D2A', 3.1, .24, 2.43); e(.6, .36, .03, '#c9ced8', 3.1, .8, 2.02, 0, -.22); luz(.12, .1, .01, '#ffffff', 3.1, .92, 2.06, 0, -.22); e(.6, .03, .38, '#aab0bd', 3.1, .79, 1.82); e(.12, .13, .12, '#E11D2A', 2.1, .79, 1.9); e(.4, .05, .3, '#f8f3ea', 4, .79, 1.95);
cadeira(3.1, 1.18, 0, '#3a1d22'); bloqueia(1.85, 1.45, 4.35, 2.45);
mesas.lider = { senta: [3.1, 1.22], acesso: [3.1, .72], olha: 0, visita: [3.1, 2.95], papel: [2.6, 2.05] };
luzes.lider = new T.PointLight('#ffd9a0', 3, 4, 1.6); luzes.lider.position.set(3.1, 2, 1.4); cena.add(luzes.lider);
mesa('ux', 2, 5, 1, '#e0559a'); mesa('designer', 5.5, 5, 2, '#e88b1a'); mesa('redator', 9, 5, 1, '#2f6fde');
mesa('animacao', 2, 9, 3, '#17a2b8'); mesa('frontend', 5.5, 9, 3, '#2e9e62'); mesa('backend', 9, 9, 2, '#c9a227');
// Revisão trabalha em pé, ao lado do quadro
mesa('revisor', 9.4, 1.9, 1, '#7a4fcf');
mesa('mobile', 6.55, 1.9, 1, '#5fbf3a');
// quadro branco na parede
export const lousa = document.createElement('canvas'); lousa.width = 960; lousa.height = 540; lousa.getContext('2d').scale(2, 2);
export const lousaTex = new T.CanvasTexture(lousa); lousaTex.colorSpace = T.SRGBColorSpace;
export const QUADRO = [16, .95];
e(2.95, 1.75, .1, '#9aa2b3', 15.6, 1.18, .06); plano(2.75, 1.55, new T.MeshBasicMaterial({ map: lousaTex }), 15.6, 2.055, .12); e(2.2, .06, .16, '#7c8496', 15.6, 1.12, .16); luz(.2, .05, .06, '#E11D2A', 15, 1.18, .18); luz(.2, .05, .06, '#2e9e62', 15.4, 1.18, .18);
export const lugarQuadro = { senta: [16.35, .95], acesso: [16.35, 1.3], olha: Math.PI };

// ---------- lazer ----------
for (const [z0, z1] of [[3.6, 5.6], [7.3, 11.9]]) { e(.14, .9, z1 - z0, '#33426b', 12.1, 0, (z0 + z1) / 2); e(.2, .07, z1 - z0, '#E11D2A', 12.1, .9, (z0 + z1) / 2); bloqueia(12, z0, 12.2, z1); }
// sofá virado para a sala, com TV e videogame
const sx = 16.4;
e(3.1, .42, .9, '#c8453f', sx, .08, 5.2); e(3.1, .62, .26, '#ad3631', sx, .42, 4.86); for (const a of [-1.55, 1.55]) e(.26, .62, .95, '#ad3631', sx + a, .08, 5.2); e(.5, .34, .14, '#e9c46a', sx - 1.15, .52, 5.08, .2, -.2);
bloqueia(sx - 1.7, 4.72, sx + 1.7, 5.66); e(1.5, .07, .7, '#c07f52', sx, .36, 6.75); e(1.3, .34, .5, '#8a5538', sx, .02, 6.75); e(.4, .04, .28, '#f3e8da', sx - .3, .43, 6.75, .3); e(.26, .07, .16, '#1b1d28', sx + .4, .43, 6.7); bloqueia(sx - .75, 6.4, sx + .75, 7.1);
// fliperama
e(.86, 1.75, .74, '#7a4fcf', 19.3, 0, 5.4); e(.9, .3, .8, '#E11D2A', 19.3, 1.72, 5.4); luz(.7, .16, .02, '#ffe08a', 19.3, 1.79, 5.81); monitor('fliper', 19.3, 1.0, 5.74, 0, .62, .46); e(.8, .1, .3, '#1b1d28', 19.3, .92, 5.88); luz(.08, .08, .08, '#E11D2A', 19.12, 1.02, 5.9); luz(.08, .05, .08, '#ffe08a', 19.4, 1.02, 5.9); bloqueia(18.85, 5, 19.75, 6.05);
// pebolim
e(1.25, .3, 2, '#7a3f2c', 14.2, .5, 9.6); e(1.05, .02, 1.8, '#3fa567', 14.2, .8, 9.6); e(1.05, .021, .04, '#ffffff', 14.2, .8, 9.6); for (const a of [-.52, .52]) for (const b of [-.88, .88]) e(.11, .5, .11, '#4b2a1e', 14.2 + a, 0, 9.6 + b);
for (let i = 0; i < 6; i++) { const z = 8.85 + i * .3; e(1.75, .03, .03, '#c9ced8', 14.2, .93, z); for (const a of [-.3, 0, .3]) e(.09, .16, .07, i % 2 ? '#E11D2A' : '#3f6fb5', 14.2 + a, .84, z); }
bloqueia(13.4, 8.6, 15, 10.6);
// café
e(.7, .95, 2.6, '#8a5538', 19.6, 0, 9.2); e(.8, .08, 2.7, '#f3e8da', 19.6, .95, 9.2); e(.4, .55, .45, '#1b1d28', 19.62, 1.03, 8.5); luz(.02, .06, .1, '#3fe08a', 19.41, 1.4, 8.42); e(.16, .14, .16, '#f8f3ea', 19.45, 1.03, 8.5); for (let i = 0; i < 4; i++) e(.12, .13, .12, ['#E11D2A', '#e9c46a', '#3f6fb5', '#f8f3ea'][i], 19.55, 1.03, 9.1 + i * .22); e(.4, .12, .4, '#e9c46a', 19.55, 1.03, 10.2); bloqueia(19.2, 7.85, 20, 10.55);
// bebedouro e pufes
e(.38, .85, .38, '#dfe5ee', 12.6, 0, 4.2); e(.3, .42, .3, '#6fb7e8', 12.6, .85, 4.2); bloqueia(12.35, 3.95, 12.85, 4.45);
for (const [x, z, c] of [[16.7, 11.3, '#e9c46a'], [18, 11.8, '#3f6fb5']]) { e(.85, .3, .85, c, x, 0, z, .4); e(.66, .16, .66, c, x, .28, z, .4); }
luz(.06, .06, .06, '#ffd9a0', 19.5, 2.1, 7.2);

const LAZER = [
  { pos: [sx - 1.05, 5.32], acesso: [sx - 1.1, 6], olha: 0, pose: 'sofa' }, { pos: [sx, 5.32], acesso: [sx, 6], olha: 0, pose: 'celular' }, { pos: [sx + 1.05, 5.32], acesso: [sx + 1.1, 6], olha: 0, pose: 'sofa' },
  { pos: [19.3, 6.45], acesso: [19.3, 6.6], olha: Math.PI, pose: 'jogar' }, { pos: [13.15, 9.35], acesso: [12.75, 9.35], olha: Math.PI / 2, pose: 'pebolim' }, { pos: [15.25, 9.85], acesso: [15.6, 9.85], olha: -Math.PI / 2, pose: 'pebolim' },
  { pos: [18.9, 8.7], acesso: [18.7, 8.7], olha: Math.PI / 2, pose: 'cafe' }, { pos: [16.7, 11.3], acesso: [16.2, 10.7], olha: .5, pose: 'pufe' }, { pos: [18, 11.8], acesso: [17.6, 11.2], olha: .3, pose: 'pufe' }, { pos: [13.1, 4.4], acesso: [13.2, 4.7], olha: -Math.PI / 2, pose: 'cafe' },
];
// Saída: uma porta na beirada da frente. Quem é demitido some atrás dela.
export const porta = { senta: [8.05, 12.55], acesso: [8.05, 12.1], olha: 0, pose: 'parado', saida: true };
{ const x = 8.05, z = FUNDO + .02; e(1.5, .06, .8, '#E11D2A', x, 0, z - .75); e(.14, 2.45, .16, '#7a5140', x - .72, 0, z); e(.14, 2.45, .16, '#7a5140', x + .72, 0, z); e(1.58, .16, .16, '#7a5140', x, 2.45, z); e(1.3, 2.42, .07, '#8d5b3f', x, 0, z); e(.95, .8, .03, '#7a4a33', x, 1.35, z + .045); e(.95, .8, .03, '#7a4a33', x, .3, z + .045); e(.09, .09, .1, '#ffd166', x + .47, 1.12, z + .06);
  const placa = pintura(300, 90, (q) => { q.fillStyle = '#1f9d55'; q.fillRect(0, 0, 300, 90); q.fillStyle = '#fff'; q.font = '800 58px Jakarta, sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('SAÍDA', 150, 49); }); const m = plano(1, .3, new T.MeshBasicMaterial({ map: placa }), x, 2.8, z + .06, 0, 0); m.castShadow = false; e(1.04, .34, .06, '#14532d', x, 2.63, z); }
export const lugares = LAZER.map((l) => ({ senta: l.pos, acesso: l.acesso, olha: l.olha, pose: l.pose }));

// ---------- luz ----------
cena.add(new T.HemisphereLight('#c6d0ff', '#7a5440', 2.3));
const sol = new T.DirectionalLight('#ffe2bd', 2.7); sol.position.set(16, 22, 20); sol.target.position.copy(CENTRO); sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048);
Object.assign(sol.shadow.camera, { left: -15, right: 15, top: 13, bottom: -13, near: 1, far: 60 }); sol.shadow.bias = -.002; sol.shadow.normalBias = .03; cena.add(sol, sol.target);
for (const [x, y, z, c, i] of [[16.4, 2.6, 6.4, '#ffb765', 9], [19, 2.2, 9.2, '#ffc58a', 5], [.9, 2, 7.6, '#7f8dff', 6]]) { const l = new T.PointLight(c, i, 7, 1.5); l.position.set(x, y, z); cena.add(l); }
const fixo = new T.Mesh(mergeGeometries(partes), new T.MeshLambertMaterial({ vertexColors: true })); fixo.castShadow = fixo.receiveShadow = true; cena.add(fixo);
cena.add(new T.Mesh(mergeGeometries(brilho), new T.MeshBasicMaterial({ vertexColors: true })));

// ---------- bonecos ----------
const mats = new Map(); const mat = (c) => { if (!mats.has(c)) mats.set(c, new T.MeshLambertMaterial({ color: c })); return mats.get(c); };
function caixa(pai, w, h, d, cor, x, y, z) { const b = new T.Mesh(new T.BoxGeometry(w, h, d), mat(cor)); b.position.set(x, y, z); b.castShadow = true; pai.add(b); return b; }
const ROSTOS = {
  normal: (g) => { g.fillRect(4, 7, 2, 3); g.fillRect(10, 7, 2, 3); g.fillRect(6, 13, 4, 1); },
  feliz: (g) => { for (const x of [3, 10]) { g.fillRect(x, 8, 1, 2); g.fillRect(x + 1, 7, 1, 1); g.fillRect(x + 2, 8, 1, 2); } g.fillRect(5, 11, 6, 1); g.fillRect(6, 12, 4, 2); g.fillStyle = '#ef6a72'; g.fillRect(6, 13, 4, 1); },
  bravo: (g) => { g.fillRect(3, 6, 2, 1); g.fillRect(5, 7, 1, 1); g.fillRect(11, 6, 2, 1); g.fillRect(10, 7, 1, 1); g.fillRect(4, 8, 2, 2); g.fillRect(10, 8, 2, 2); g.fillRect(6, 13, 4, 1); g.fillRect(5, 14, 1, 1); g.fillRect(10, 14, 1, 1); },
  pisca: (g) => { g.fillRect(4, 9, 2, 1); g.fillRect(10, 9, 2, 1); g.fillRect(6, 13, 4, 1); },
};
export function boneco(p) {
  const g = new T.Group(), corpo = new T.Group(); g.add(corpo);
  const quadril = new T.Group(); quadril.position.y = .44; corpo.add(quadril);
  caixa(quadril, .5, .46, .3, p.roupa, 0, .23, 0); if (p.camisa) caixa(quadril, .14, .24, .02, p.camisa, 0, .33, .155); if (p.gravata) caixa(quadril, .05, .22, .03, p.gravata, 0, .31, .165);
  const perna = (x) => { const q = new T.Group(); q.position.set(x, .44, 0); caixa(q, .19, .36, .2, p.calca, 0, -.18, 0); caixa(q, .2, .1, .28, '#1b1d28', 0, -.39, .04); corpo.add(q); return q; };
  const braco = (x) => { const q = new T.Group(); q.position.set(x, .42, 0); caixa(q, .14, .34, .17, p.roupa, 0, -.15, 0); caixa(q, .13, .11, .15, p.pele, 0, -.37, 0); quadril.add(q); return q; };
  const pe = perna(-.13), pd = perna(.13), be = braco(-.32), bd = braco(.32);
  const cabeca = new T.Group(); cabeca.position.y = .5; quadril.add(cabeca);
  caixa(cabeca, .54, .5, .5, p.pele, 0, .25, 0); caixa(cabeca, .6, .16, .56, p.cabelo, 0, .5, -.01); caixa(cabeca, .6, .42, .14, p.cabelo, 0, .3, -.24); for (const a of [-.28, .28]) caixa(cabeca, .06, p.longo ? .5 : .26, .34, p.cabelo, a, p.longo ? .22 : .36, -.08);
  if (p.longo) caixa(cabeca, .56, .5, .12, p.cabelo, 0, .06, -.27); if (p.coque) caixa(cabeca, .24, .2, .24, p.cabelo, 0, .64, -.12); if (p.franja) caixa(cabeca, .4, .1, .06, p.cabelo, -.08, .42, .26); if (p.topete) caixa(cabeca, .4, .14, .3, p.cabelo, .04, .62, .08);
  if (p.fone) { for (const a of [-.31, .31]) caixa(cabeca, .08, .22, .22, '#E11D2A', a, .24, 0); caixa(cabeca, .66, .05, .1, '#1b1d28', 0, .6, 0); }
  if (p.barba) caixa(cabeca, .5, .12, .06, p.cabelo, 0, .05, .24);
  if (p.bone) { caixa(cabeca, .62, .14, .6, p.bone, 0, .52, 0); caixa(cabeca, .5, .04, .24, p.bone, 0, .47, .36); }
  const rostos = {}; for (const k in ROSTOS) rostos[k] = new T.MeshLambertMaterial({ transparent: true, alphaTest: .5, map: pintura(16, 16, (q) => { q.fillStyle = '#2a1a1c'; ROSTOS[k](q); if (p.oculos) { q.fillStyle = '#1b1d28'; q.fillRect(2, 6, 5, 1); q.fillRect(9, 6, 5, 1); q.fillRect(7, 7, 2, 1); q.fillRect(2, 10, 5, 1); q.fillRect(9, 10, 5, 1); q.fillRect(2, 6, 1, 5); q.fillRect(13, 6, 1, 5); } }) });
  const rosto = new T.Mesh(new T.PlaneGeometry(.52, .48), rostos.normal); rosto.position.set(0, .25, .256); cabeca.add(rosto);
  const folha = caixa(quadril, .3, .02, .38, '#fffaf0', 0, .14, .38); caixa(folha, .2, .01, .04, p.cor, 0, .015, -.1); folha.visible = false;
  const xicara = caixa(bd, .12, .13, .12, '#f8f3ea', 0, -.42, .1); xicara.visible = false; const caneta = caixa(bd, .04, .04, .2, '#E11D2A', 0, -.42, .12); caneta.visible = false; const cel = caixa(quadril, .14, .02, .22, '#1b1d28', 0, .2, .36); cel.visible = false;
  const mudanca = new T.Group(); mudanca.position.set(0, .06, .46); quadril.add(mudanca); caixa(mudanca, .56, .34, .4, '#c2935a', 0, .1, 0); caixa(mudanca, .57, .05, .1, '#e8d3a8', 0, .2, 0); caixa(mudanca, .12, .12, .12, '#b5522b', -.13, .32, 0); caixa(mudanca, .2, .2, .16, '#2f8f4e', -.13, .46, 0); caixa(mudanca, .16, .2, .03, p.cor, .14, .34, 0); mudanca.visible = false;
  g.scale.setScalar(1.28); cena.add(g);
  return { mudanca, g, corpo, quadril, pe, pd, be, bd, cabeca, folha, xicara, caneta, cel, cara: (k) => { rosto.material = rostos[k] || rostos.normal; } };
}
export function posar(b, pose, t, carga) {
  const s = Math.sin, sentado = ['digitar', 'sofa', 'celular', 'pufe', 'esperar'].includes(pose);
  b.corpo.position.y = sentado ? (pose === 'pufe' ? .02 : .1) : 0; b.corpo.rotation.x = 0; b.quadril.rotation.set(0, 0, 0); b.cabeca.rotation.set(0, 0, 0); b.be.rotation.set(0, 0, 0); b.bd.rotation.set(0, 0, 0);
  b.pe.rotation.x = b.pd.rotation.x = sentado ? -1.45 : 0; b.folha.visible = !!carga; b.xicara.visible = pose === 'cafe'; b.caneta.visible = pose === 'desenhar'; b.cel.visible = pose === 'celular' || pose === 'pufe';
  if (pose === 'andar') { const k = s(t * 11); b.pe.rotation.x = k * .75; b.pd.rotation.x = -k * .75; b.be.rotation.x = -k * .6; b.bd.rotation.x = k * .6; b.corpo.position.y = Math.abs(s(t * 11)) * .05; }
  else if (pose === 'digitar') { b.be.rotation.x = -1.05 + s(t * 17) * .1; b.bd.rotation.x = -1.05 + s(t * 19 + 2) * .1; b.cabeca.rotation.y = s(t * .7) * .12; }
  else if (pose === 'sofa') { b.quadril.rotation.x = -.14; b.be.rotation.x = b.bd.rotation.x = -.35; b.cabeca.rotation.y = s(t * .5 + b.g.position.x) * .5; }
  else if (pose === 'celular' || pose === 'pufe') { b.be.rotation.x = b.bd.rotation.x = -.95; b.cabeca.rotation.x = .28; if (pose === 'pufe') b.quadril.rotation.x = -.2; }
  else if (pose === 'jogar') { b.be.rotation.x = -1.1 + s(t * 14) * .12; b.bd.rotation.x = -1.1 + s(t * 21) * .16; b.corpo.position.x = s(t * 3) * .04; }
  else if (pose === 'pebolim') { b.be.rotation.x = -.9 + s(t * 9 + b.g.position.x) * .3; b.bd.rotation.x = -.9 + s(t * 12) * .35; b.quadril.rotation.x = .16; }
  else if (pose === 'cafe') { b.bd.rotation.x = -.8 - Math.max(0, s(t * .9)) * .9; b.cabeca.rotation.y = s(t * .4) * .3; }
  else if (pose === 'desenhar') { b.bd.rotation.x = -2.1 + s(t * 6) * .28; b.bd.rotation.z = s(t * 4.3) * .4; b.cabeca.rotation.x = -.12; }
  else if (pose === 'festa') { b.corpo.position.y = Math.abs(s(t * 7)) * .36; b.be.rotation.x = b.bd.rotation.x = -2.8 + s(t * 14) * .2; b.be.rotation.z = -.3; b.bd.rotation.z = .3; }
  else if (pose === 'triste') { b.cabeca.rotation.x = .45; b.quadril.rotation.x = .1; }
  if (carga) { b.be.rotation.x = b.bd.rotation.x = -1.1; }
}

// ---------- papéis e confete ----------
const pilha = {}; export function papel(id, n) { const m = mesas[id]; pilha[id] ??= new T.Group(); if (!pilha[id].parent) cena.add(pilha[id]); pilha[id].clear(); for (let i = 0; i < Math.min(n, 5); i++) { const f = caixa(pilha[id], .3, .025, .38, i % 2 ? '#f3e8da' : '#ffffff', m.papel[0], .8 + i * .03, m.papel[1]); f.rotation.y = i * .25; } }
const confetes = []; for (let i = 0; i < 110; i++) { const c = new T.Mesh(new T.BoxGeometry(.1, .1, .03), new T.MeshBasicMaterial({ color: ['#E11D2A', '#ffd166', '#3fe08a', '#6fb7ff', '#ffffff'][i % 5] })); c.visible = false; cena.add(c); confetes.push({ c, v: new T.Vector3() }); }
export function festa(x, z) { for (const p of confetes) { p.c.visible = true; p.c.position.set(x, 1.8, z); p.v.set((Math.random() - .5) * 5, 3 + Math.random() * 4, (Math.random() - .5) * 5); } }
export function moverConfete(dt) { for (const p of confetes) if (p.c.visible) { p.v.y -= 7 * dt; p.v.multiplyScalar(1 - .6 * dt); p.c.position.addScaledVector(p.v, dt); p.c.rotation.x += dt * 9; p.c.rotation.z += dt * 7; if (p.c.position.y < .05) p.c.visible = false; } }

// ---------- telas ----------
// O desenho da tela depende do trabalho: texto, desenho, grade, codigo, dados, lista, celular ou 3d.
const PINTA = { texto: 'redator', desenho: 'designer', grade: 'ux', codigo: 'frontend', dados: 'backend', lista: 'revisor', celular: 'mobile', '3d': 'animacao' };
export function pintarTela(mesa, ligada, n, tela) {
  const id = mesa === 'fliper' ? mesa : PINTA[tela] || 'redator';
  for (const [k, { g, t }] of telas[mesa].entries()) {
    const f = n + k * 5; g.fillStyle = ligada ? '#0d1b33' : '#232838'; g.fillRect(0, 0, 48, 30);
    if (!ligada) { g.fillStyle = '#E11D2A'; g.fillRect(22, 13, 4, 4); }
    else if (id === 'fliper') { g.fillStyle = '#2b1055'; g.fillRect(0, 0, 48, 30); g.fillStyle = '#ffe08a'; g.fillRect((f * 3) % 48, 6 + (f * 2) % 14, 3, 3); g.fillStyle = '#3fe08a'; g.fillRect(18 + Math.round(Math.sin(f / 3) * 12), 25, 10, 2); g.fillStyle = '#E11D2A'; for (let i = 0; i < 5; i++) g.fillRect(4 + i * 9, 2, 7, 2); }
    else if (id === 'designer' || id === 'ux') { g.fillStyle = '#f8f3ea'; g.fillRect(3, 3, 42, 24); const q = f % 26; if (q > 2) { g.fillStyle = id === 'ux' ? '#c9ced8' : '#E11D2A'; g.fillRect(5, 5, 18, 12); } if (q > 7) { g.fillStyle = id === 'ux' ? '#e0559a' : '#e9c46a'; g.fillRect(26, 5, 16, 5); } if (q > 12) { g.fillStyle = id === 'ux' ? '#c9ced8' : '#3f6fb5'; g.fillRect(26, 12, 16, 5); } if (q > 17) { g.fillStyle = id === 'ux' ? '#c9ced8' : '#2e9e62'; g.fillRect(5, 20, 37, 5); } }
    else if (id === 'mobile') { g.fillStyle = '#16321a'; g.fillRect(0, 0, 48, 30); const q = f % 30, deitado = q > 14; g.fillStyle = '#f8f3ea'; deitado ? g.fillRect(9, 7, 30, 16) : g.fillRect(17, 1, 14, 28); g.fillStyle = '#ff6b2c'; deitado ? g.fillRect(24, 9, 12, 12) : g.fillRect(19, 4, 10, 11); g.fillStyle = '#1F2A4A'; for (let i = 0; i < Math.min(4, q % 15); i++) deitado ? g.fillRect(12, 9 + i * 3, 9, 1) : g.fillRect(19, 17 + i * 3, 10 - i, 1); }
    else if (id === 'redator') { g.fillStyle = '#f8f3ea'; g.fillRect(8, 2, 32, 28); for (let i = 0; i < 7; i++) { const w = Math.max(0, Math.min(24 - (i % 3) * 5, (f % 60) * 3 - i * 22)); g.fillStyle = i ? '#7c7480' : '#1F2A4A'; g.fillRect(12, 5 + i * 3 + (i ? 1 : 0), w, i ? 1 : 2); } }
    else if (id === 'animacao') { const a = f / 5; g.strokeStyle = '#4fe3f5'; g.lineWidth = 2; g.beginPath(); g.ellipse(24, 16, 11, 11, 0, Math.PI, 0); g.stroke(); g.fillStyle = '#4fe3f5'; const w = 3 + Math.abs(Math.cos(a)) * 5; g.fillRect(13 - w / 2, 14, w, 10); g.fillRect(35 - w / 2, 14, w, 10); g.fillStyle = '#23486b'; for (let i = 0; i < 6; i++) g.fillRect(i * 9, 28, 7, 1); }
    else if (id === 'revisor') for (let i = 0; i < 5; i++) { const ok = i < f % 8; g.fillStyle = ok ? '#3fe08a' : '#46557a'; g.fillRect(5, 4 + i * 5, 4, 3); g.fillRect(13, 5 + i * 5, 18 + (i * 7) % 12, 1); }
    else for (let i = 0; i < 9; i++) { const q = i + f; g.fillStyle = (id === 'backend' ? ['#ffd166', '#f8f3ea', '#ff9f5a', '#7c8bb5'] : ['#7ee0a1', '#6fb7ff', '#ff8a92', '#ffd166'])[q % 4]; g.fillRect(3 + (q * 5) % 11, 2 + i * 3, 8 + (q * 7) % 22, 1); }
    t.needsUpdate = true;
  }
}

// ---------- imagem ----------
let render; const alvo = { zoom: 1, x: 0, y: 0 }, vista = { zoom: 1, x: 0, y: 0 }, base = camera.position.clone(), dir = new T.Vector3(), cima = new T.Vector3();
export function iniciar(canvas) {
  render = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); render.shadowMap.enabled = true; render.shadowMap.type = T.PCFShadowMap;
  const fino = render.capabilities.getMaxAnisotropy();
  cena.traverse((o) => { const m = o.material?.map; if (m && m.image.width > 64) { m.generateMipmaps = true; m.minFilter = T.LinearMipmapLinearFilter; m.magFilter = T.LinearFilter; m.anisotropy = fino; m.needsUpdate = true; } });
}
export function tamanho(w, h) {
  render.setPixelRatio(Math.min(2, Math.max(1.25, devicePixelRatio || 1))); render.setSize(w, h, false);
  const alto = Math.max(16.2, 24.6 / (w / h)); camera.top = alto / 2; camera.bottom = -alto / 2; camera.left = -alto / 2 * w / h; camera.right = -camera.left; camera.updateProjectionMatrix();
}
// Zoom e arrasto. Os valores de x e y são em metros na tela.
export function mudarVista(z, dx = 0, dy = 0) {
  alvo.zoom = Math.max(1, Math.min(4, alvo.zoom * z)); const f = 1 - 1 / alvo.zoom, k = (camera.top - camera.bottom) / camera.zoom; const lx = 11 * f + .01, ly = 7 * f + .01;
  alvo.x = Math.max(-lx, Math.min(lx, alvo.x - dx * k)); alvo.y = Math.max(-ly, Math.min(ly, alvo.y + dy * k));
}
export const verTudo = () => Object.assign(alvo, { zoom: 1, x: 0, y: 0 });
export function desenhar() {
  for (const c in alvo) vista[c] += (alvo[c] - vista[c]) * .22;
  camera.zoom = vista.zoom; dir.setFromMatrixColumn(camera.matrix, 0); cima.setFromMatrixColumn(camera.matrix, 1);
  camera.position.copy(base).addScaledVector(dir, vista.x).addScaledVector(cima, vista.y); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  render.render(cena, camera);
}
const v = new T.Vector3(); export function naTela(x, y, z) { v.set(x, y, z).project(camera); return [(v.x + 1) / 2, (1 - v.y) / 2]; }
