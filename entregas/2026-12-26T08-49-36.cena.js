import * as THREE from '/lib/three.module.js';
import { RoomEnvironment } from '/lib/RoomEnvironment.js';
import { RoundedBoxGeometry } from '/lib/RoundedBoxGeometry.js';

const TINTA = '#101B3B';
const TOMATE = '#F0331A';
const AMARELO = '#FFC81E';
const CEU = '#8FD0F5';
const VOLTA = Math.PI * 2;

const limitar = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mistura = (a, b, t) => a + (b - a) * t;
const suave = (a, b, x) => {
  const t = limitar((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/* Poses da história: apresentação, giro, detalhe, peças no ar, remontagem */
const POSES = [
  { p: 0.0, rx: 0.2, ry: -0.58, rz: 0, e: 0, foto: 0, rev: 0, det: 0, iris: 0.09, esc: 1 },
  { p: 0.25, rx: 0.16, ry: -2.55, rz: 0.03, e: 0, foto: 0.5, rev: 0.1, det: 0, iris: 0.09, esc: 1 },
  { p: 0.39, rx: 0.27, ry: -VOLTA - 0.28, rz: -0.05, e: 0, foto: 0, rev: 0, det: 1, iris: 0.035, esc: 1.1 },
  { p: 0.55, rx: 0.27, ry: -VOLTA - 0.28, rz: -0.05, e: 0, foto: 0, rev: 0, det: 1, iris: 0.035, esc: 1.1 },
  { p: 0.75, rx: 0.3, ry: -VOLTA - 0.8, rz: 0, e: 1, foto: 0, rev: 0, det: 0, iris: 0.12, esc: 1 },
  { p: 1.0, rx: 0.14, ry: -VOLTA + 0.55, rz: 0.02, e: 0, foto: 1, rev: 1, det: 0, iris: 0.14, esc: 1 }
];

function poseEm(p) {
  let i = 0;
  while (i < POSES.length - 2 && p > POSES[i + 1].p) i++;
  const a = POSES[i];
  const b = POSES[i + 1];
  const t = suave(a.p, b.p, p);
  const r = {};
  for (const k in a) r[k] = mistura(a[k], b[k], t);
  return r;
}

/* Peças que o close do detalhe sempre mostra inteiras */
const EM_FOCO = new Set(['base', 'foco', 'tubo', 'aro', 'punho', 'disparo']);

/* ---------- Texturas procedurais ---------- */

function sorteio(semente) {
  let s = semente >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ruidoPeriodico(nx, ny, semente) {
  const rnd = sorteio(semente);
  const g = Float32Array.from({ length: nx * ny }, rnd);
  return (u, v) => {
    const x = u * nx;
    const y = v * ny;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const em = (i, j) => g[(((j % ny) + ny) % ny) * nx + (((i % nx) + nx) % nx)];
    return mistura(
      mistura(em(x0, y0), em(x0 + 1, y0), sx),
      mistura(em(x0, y0 + 1), em(x0 + 1, y0 + 1), sx),
      sy
    );
  };
}

function telaDe(n, m = n) {
  const c = document.createElement('canvas');
  c.width = n;
  c.height = m;
  return c;
}

/* Converte uma função de altura em mapa de normais, desenhado em canvas */
function relevo(n, altura, forca, repX = 1, repY = repX) {
  const h = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = altura(x / n, y / n);
  const c = telaDe(n);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(n, n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = h[y * n + ((x + 1) % n)] - h[y * n + ((x + n - 1) % n)];
      const dy = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x];
      const nx = -dx * forca;
      const ny = dy * forca;
      const l = Math.hypot(nx, ny, 1);
      const i = (y * n + x) * 4;
      img.data[i] = (nx / l * 0.5 + 0.5) * 255;
      img.data[i + 1] = (ny / l * 0.5 + 0.5) * 255;
      img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repX, repY);
  t.anisotropy = 8;
  return t;
}

function alturaCouro(celulas, semente) {
  const rnd = sorteio(semente);
  const pts = Array.from({ length: celulas * celulas }, () => [rnd(), rnd()]);
  return (u, v) => {
    const x = u * celulas;
    const y = v * celulas;
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    let f1 = 9;
    let f2 = 9;
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const q = pts[((cy + j + celulas) % celulas) * celulas + ((cx + i + celulas) % celulas)];
        const d = Math.hypot(cx + i + q[0] - x, cy + j + q[1] - y);
        if (d < f1) {
          f2 = f1;
          f1 = d;
        } else if (d < f2) f2 = d;
      }
    }
    return suave(0, 0.38, f2 - f1) * (1 - f1 * 0.25);
  };
}

function texturaTranca() {
  const c = telaDe(64);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#17244c';
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const a = Math.floor(((x + y) / 64) * 2);
      const b = Math.floor(((x - y + 64) / 64) * 2);
      if ((a + b) % 2 === 0 && a % 2 === 0) {
        ctx.fillStyle = '#f3c43a';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(46, 2);
  t.anisotropy = 8;
  return t;
}

function texturaRadial(paradas) {
  const c = telaDe(256);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 127);
  paradas.forEach(([o, cor]) => g.addColorStop(o, cor));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function texturaNome() {
  const c = telaDe(512, 160);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 132px Jakarta, "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('revela', 256, 78, 490);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/* A imagem da foto: balões soltos em um céu de meio-dia */
function texturaFoto() {
  const n = 768;
  const c = telaDe(n);
  const x = c.getContext('2d');
  const ceu = x.createLinearGradient(0, 0, 0, n);
  ceu.addColorStop(0, '#1f7fc9');
  ceu.addColorStop(0.6, '#7cc8f2');
  ceu.addColorStop(1, '#fbe3c0');
  x.fillStyle = ceu;
  x.fillRect(0, 0, n, n);

  const sol = x.createRadialGradient(640, 110, 0, 640, 110, 360);
  sol.addColorStop(0, 'rgba(255,250,225,0.95)');
  sol.addColorStop(0.2, 'rgba(255,240,190,0.45)');
  sol.addColorStop(1, 'rgba(255,240,190,0)');
  x.fillStyle = sol;
  x.fillRect(0, 0, n, n);

  const rnd = sorteio(21);
  [[150, 610, 1], [560, 660, 1.25], [380, 720, 1.4]].forEach(([cx, cy, k]) => {
    for (let i = 0; i < 42; i++) {
      const px = cx + (rnd() - 0.5) * 300 * k;
      const py = cy + (rnd() - 0.5) * 70 * k;
      const r = (24 + rnd() * 52) * k;
      const g = x.createRadialGradient(px, py - r * 0.2, 0, px, py, r);
      g.addColorStop(0, 'rgba(255,255,255,0.38)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g;
      x.fillRect(px - r, py - r, r * 2, r * 2);
    }
  });

  const no = [392, 800];
  const baloes = [
    [235, 250, 92, '#ffd84a', '#d98a00'],
    [520, 215, 98, '#ff8a72', '#b81d12'],
    [385, 165, 96, '#ffffff', '#9db8cf'],
    [300, 390, 100, '#ff6a4e', '#a81408'],
    [480, 385, 104, '#ffe06a', '#dd8f00'],
    [612, 370, 74, '#5a7fe0', '#132a72']
  ];
  x.lineWidth = 2.2;
  x.strokeStyle = 'rgba(30,40,70,0.6)';
  baloes.forEach(([bx, by, r]) => {
    x.beginPath();
    x.moveTo(bx, by + r * 1.25);
    x.quadraticCurveTo(bx + (no[0] - bx) * 0.15, by + 260, no[0], no[1]);
    x.stroke();
  });
  baloes.forEach(([bx, by, r, claro, escuro]) => {
    const g = x.createRadialGradient(bx + r * 0.32, by - r * 0.4, r * 0.08, bx, by, r * 1.25);
    g.addColorStop(0, claro);
    g.addColorStop(0.5, claro);
    g.addColorStop(1, escuro);
    x.fillStyle = g;
    x.beginPath();
    x.moveTo(bx, by + r * 1.2);
    x.bezierCurveTo(bx - r * 0.55, by + r * 0.95, bx - r, by + r * 0.45, bx - r, by - r * 0.08);
    x.bezierCurveTo(bx - r, by - r * 0.72, bx - r * 0.5, by - r * 1.08, bx, by - r * 1.08);
    x.bezierCurveTo(bx + r * 0.5, by - r * 1.08, bx + r, by - r * 0.72, bx + r, by - r * 0.08);
    x.bezierCurveTo(bx + r, by + r * 0.45, bx + r * 0.55, by + r * 0.95, bx, by + r * 1.2);
    x.fill();
    x.fillStyle = escuro;
    x.beginPath();
    x.moveTo(bx, by + r * 1.16);
    x.lineTo(bx - 9, by + r * 1.3);
    x.lineTo(bx + 9, by + r * 1.3);
    x.fill();
    x.save();
    x.translate(bx + r * 0.42, by - r * 0.52);
    x.rotate(0.7);
    x.scale(1, 0.5);
    const b = x.createRadialGradient(0, 0, 0, 0, 0, r * 0.3);
    b.addColorStop(0, 'rgba(255,255,255,0.95)');
    b.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = b;
    x.beginPath();
    x.arc(0, 0, r * 0.3, 0, VOLTA);
    x.fill();
    x.restore();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/* ---------- Geometrias ---------- */

/* Amacia as quinas de um perfil com pequenas curvas */
function arredondar(pts, raio = 0.012, n = 4) {
  const s = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i - 1];
    const [px, py] = pts[i];
    const [bx, by] = pts[i + 1];
    const la = Math.hypot(ax - px, ay - py) || 1;
    const lb = Math.hypot(bx - px, by - py) || 1;
    const da = Math.min(raio, la / 2.2) / la;
    const db = Math.min(raio, lb / 2.2) / lb;
    const a = [px + (ax - px) * da, py + (ay - py) * da];
    const b = [px + (bx - px) * db, py + (by - py) * db];
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const u = 1 - t;
      s.push([
        u * u * a[0] + 2 * u * t * px + t * t * b[0],
        u * u * a[1] + 2 * u * t * py + t * t * b[1]
      ]);
    }
  }
  s.push(pts[pts.length - 1]);
  return s;
}

/* Peça torneada; eixo z por padrão */
function torno(pts, { seg = 112, raio = 0.012, eixo = 'z' } = {}) {
  const perfil = raio ? arredondar(pts, raio) : pts;
  const g = new THREE.LatheGeometry(perfil.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.0001), y)), seg);
  if (eixo === 'z') g.rotateX(Math.PI / 2);
  if (eixo === 'x') g.rotateZ(-Math.PI / 2);
  return g;
}

function contorno(hw, hh, r, n = 14) {
  const raio = limitar(r, 0.001, Math.min(hw, hh));
  const pts = [];
  for (let c = 0; c < 4; c++) {
    const cx = (c === 0 || c === 3 ? 1 : -1) * (hw - raio);
    const cy = (c < 2 ? 1 : -1) * (hh - raio);
    for (let i = 0; i <= n; i++) {
      const a = ((c + i / n) * Math.PI) / 2;
      pts.push([cx + Math.cos(a) * raio, cy + Math.sin(a) * raio]);
    }
  }
  return pts;
}

/* Sólido de contorno arredondado: cada item do perfil é [recuo, z, centro?] */
function perfilado(w, h, r, perfil) {
  const pos = [];
  const uv = [];
  const idx = [];
  let m = 0;
  perfil.forEach(([rec, z, centro]) => {
    const anel = contorno(w / 2 - rec, h / 2 - rec, r - rec);
    m = anel.length;
    anel.forEach(([x, y]) => {
      const k = centro ? 0.0005 : 1;
      pos.push(x * k, y * k, z);
      uv.push(x * k + z, y * k + z);
    });
  });
  for (let k = 0; k < perfil.length - 1; k++) {
    for (let j = 0; j < m; j++) {
      const a = k * m + j;
      const b = k * m + ((j + 1) % m);
      const c = b + m;
      const d = a + m;
      idx.push(a, b, d, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function bloco(w, h, d, r, c = 0.02, n = 5) {
  const perfil = [[c, 0, true], [c, 0]];
  for (let i = 1; i <= n; i++) {
    const a = ((i / n) * Math.PI) / 2;
    perfil.push([c - Math.sin(a) * c, c - Math.cos(a) * c]);
  }
  for (let i = 0; i <= n; i++) {
    const a = ((i / n) * Math.PI) / 2;
    perfil.push([c - Math.cos(a) * c, d - c + Math.sin(a) * c]);
  }
  perfil.push([c, d, true]);
  return perfilado(w, h, r, perfil);
}

/* Metade oca do corpo, com parede, lábio da emenda e borda curva */
function casca(w, h, prof, r, borda, parede) {
  const perfil = [
    [borda, prof - parede, true],
    [borda, prof - parede],
    [parede + 0.03, prof - borda * 0.75],
    [parede, prof - borda],
    [parede, 0.004],
    [parede - 0.004, 0.001],
    [0.018, 0.001],
    [0.006, 0.005],
    [0, 0.016]
  ];
  const n = 12;
  for (let i = 0; i <= n; i++) {
    const a = ((i / n) * Math.PI) / 2;
    perfil.push([borda - Math.cos(a) * borda, prof - borda + Math.sin(a) * borda]);
  }
  perfil.push([borda + 0.02, prof], [borda, prof, true]);
  return perfilado(w, h, r, perfil);
}

function dentada(raio, dentes, esp, furo, { alt = 0.03, vazados = 0, chanfro = 0.004 } = {}) {
  const f = new THREE.Shape();
  const passo = VOLTA / dentes;
  for (let i = 0; i < dentes; i++) {
    [[0, -1], [0.22, 0], [0.5, 0], [0.72, -1]].forEach(([k, n], j) => {
      const a = (i + k) * passo;
      const r = raio + n * alt;
      if (i === 0 && j === 0) f.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else f.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    });
  }
  f.closePath();
  const buraco = new THREE.Path();
  buraco.absarc(0, 0, furo, 0, VOLTA, true);
  f.holes.push(buraco);
  const meio = (raio - alt + furo) / 2;
  for (let i = 0; i < vazados; i++) {
    const a = (i / vazados) * VOLTA;
    const v = new THREE.Path();
    v.absarc(Math.cos(a) * meio, Math.sin(a) * meio, (raio - alt - furo) * 0.28, 0, VOLTA, true);
    f.holes.push(v);
  }
  return new THREE.ExtrudeGeometry(f, {
    depth: esp - chanfro * 2,
    bevelEnabled: true,
    bevelThickness: chanfro,
    bevelSize: chanfro,
    bevelSegments: 2,
    curveSegments: 48
  }).translate(0, 0, chanfro);
}

function calota(raio, flecha, n = 20) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([raio * Math.cos((t * Math.PI) / 2), flecha * Math.sin((t * Math.PI) / 2)]);
  }
  return pts;
}

/* ---------- Materiais ---------- */

function criarMateriais() {
  const M = (o) => new THREE.MeshPhysicalMaterial(o);
  const r1 = ruidoPeriodico(64, 64, 3);
  const r2 = ruidoPeriodico(128, 128, 8);
  const micro = relevo(256, (u, v) => r1(u, v) * 0.6 + r2(u, v) * 0.4, 2.2, 3.2);
  const couro = relevo(256, alturaCouro(15, 5), 2.6, 2.4);
  const riscos = ruidoPeriodico(3, 128, 12);
  const riscos2 = ruidoPeriodico(5, 64, 14);
  const escovado = relevo(256, (u, v) => riscos(u, v) * 0.7 + riscos2(u, v) * 0.3, 1.1, 1, 3);
  const prisma = relevo(64, (u) => 1 - Math.abs(2 * u - 1), 9, 24, 1);
  const trama = relevo(
    64,
    (u, v) => {
      const a = (u + v) * 2;
      const b = (u - v + 1) * 2;
      return Math.abs(Math.sin(Math.PI * ((Math.floor(a) + Math.floor(b)) % 2 ? b : a)));
    },
    4,
    46,
    2
  );
  const vidro = (cor, op, extra = {}) =>
    M({
      color: cor,
      roughness: 0.03,
      metalness: 0,
      ior: 2,
      specularColor: new THREE.Color('#a9f2f4'),
      iridescence: 0.7,
      iridescenceIOR: 1.5,
      iridescenceThicknessRange: [180, 320],
      envMapIntensity: 1.5,
      transparent: true,
      opacity: op,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      ...extra
    });
  const n2 = (v) => new THREE.Vector2(v, v);
  return {
    vidro,
    tomate: M({ color: TOMATE, roughness: 0.43, clearcoat: 0.38, clearcoatRoughness: 0.34, normalMap: micro, normalScale: n2(0.16) }),
    borracha: M({ color: '#16234b', roughness: 0.72, sheen: 0.5, sheenRoughness: 0.5, sheenColor: new THREE.Color('#5f7fc4'), normalMap: couro, normalScale: n2(0.75) }),
    borrachaLisa: M({ color: '#141f42', roughness: 0.6, sheen: 0.4, sheenColor: new THREE.Color('#6b86c4'), sheenRoughness: 0.5 }),
    aluminio: M({ color: '#d5d9de', roughness: 0.3, metalness: 1, normalMap: escovado, normalScale: n2(0.32), anisotropy: 0.5 }),
    polido: M({ color: '#e6e9ed', roughness: 0.13, metalness: 1 }),
    preto: M({ color: '#0b0e16', roughness: 0.5, clearcoat: 0.2, clearcoatRoughness: 0.5 }),
    fosco: M({ color: '#07090e', roughness: 0.86 }),
    chassi: M({ color: '#2a3248', roughness: 0.5, metalness: 0.25, normalMap: micro, normalScale: n2(0.2) }),
    amarelo: M({ color: AMARELO, roughness: 0.27, clearcoat: 0.8, clearcoatRoughness: 0.14 }),
    latao: M({ color: '#d9a441', roughness: 0.3, metalness: 1 }),
    nailon: M({ color: '#eef1ee', roughness: 0.46, clearcoat: 0.2 }),
    placa: M({ color: '#14594d', roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25 }),
    lamina: M({ color: '#6b7480', roughness: 0.34, metalness: 0.9, side: THREE.DoubleSide }),
    papel: M({ color: '#ffffff', roughness: 0.38, clearcoat: 0.35, clearcoatRoughness: 0.25 }),
    refletor: M({ color: '#f4f6fa', roughness: 0.16, metalness: 0.85, normalMap: prisma, normalScale: n2(0.9), emissive: '#fff3cf', emissiveIntensity: 0.05 }),
    alca: M({ map: texturaTranca(), roughness: 0.85, sheen: 0.7, sheenRoughness: 0.6, sheenColor: new THREE.Color('#b9c6ea'), normalMap: trama, normalScale: n2(0.9) }),
    led: M({ color: '#ffb52e', roughness: 0.2, emissive: '#ff8a00', emissiveIntensity: 0.5, clearcoat: 1 })
  };
}

/* ---------- Câmera instantânea ---------- */

function construirRevela() {
  const mat = criarMateriais();
  const corpo = new THREE.Group();
  const partes = [];

  const malha = (geo, m, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = !m.transparent;
    if (m.transparent) o.renderOrder = 3;
    return o;
  };
  /* voo: deslocamento da peça no ar; atraso: ordem de saída */
  const parte = (nome, [x, y, z], voo, atraso = 0) => {
    const g = new THREE.Group();
    g.name = nome;
    g.position.set(x, y, z);
    corpo.add(g);
    const reg = { g, base: g.position.clone(), voo: new THREE.Vector3(...voo), atraso, cantos: [] };
    partes.push(reg);
    return g;
  };
  const paraCima = (geo) => geo.rotateX(-Math.PI / 2);
  const paraTras = (geo) => geo.rotateY(Math.PI);

  /* Metade da frente */
  const frente = parte('frente', [0, 0, 0], [0, 0, 0.85], 0.12);
  const geoCasca = casca(2.5, 2, 0.55, 0.4, 0.17, 0.07);
  frente.add(malha(geoCasca, mat.tomate));
  frente.add(malha(torno([[0.0, 0.004], [0.5, 0.004], [0.5, 0.0], [0.52, -0.01]], { raio: 0 }), mat.preto, -0.3, -0.14, 0.55));
  frente.add(malha(torno([[0.3, 0.004], [0.34, 0.004], [0.34, 0.018], [0.3, 0.018], [0.3, 0.004]], { raio: 0.004 }), mat.latao, -0.3, -0.14, 0.55));
  const nome = malha(
    new THREE.PlaneGeometry(0.42, 0.131),
    new THREE.MeshPhysicalMaterial({ map: texturaNome(), transparent: true, roughness: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    0.77, 0.7, 0.5525
  );
  frente.add(nome);
  frente.add(malha(torno([[0.024, 0], [0.036, 0], [0.036, 0.012], [0.026, 0.016]], { seg: 40, raio: 0.003 }), mat.polido, 0.5, 0.44, 0.55));
  frente.add(malha(torno(calota(0.026, 0.016, 8), { seg: 32, raio: 0 }), mat.led, 0.5, 0.44, 0.552));

  /* Filete escuro da emenda */
  const emenda = parte('emenda', [0, 0, 0], [0, 0, 0], 0);
  emenda.add(malha(perfilado(2.5, 2, 0.4, [[0.066, -0.05], [0.022, -0.02], [0.022, 0.02], [0.066, 0.05]]), mat.fosco));

  /* Visor */
  const visor = parte('visor', [-0.78, 0.755, 0.55], [0, 0.12, 1.05], 0.08);
  visor.add(malha(bloco(0.46, 0.3, 0.05, 0.09, 0.016), mat.preto, 0, 0, -0.012));
  visor.add(malha(bloco(0.37, 0.21, 0.01, 0.055, 0.004), mat.fosco, 0, 0, 0.033));
  visor.add(malha(torno(calota(0.085, 0.03), { seg: 48, raio: 0 }), mat.vidro('#0c3f49', 0.35), 0, 0, 0.043));
  visor.add(malha(bloco(0.38, 0.22, 0.012, 0.06, 0.005), mat.vidro('#06222c', 0.22), 0, 0, 0.04));

  /* Flash com refletor estriado */
  const flash = parte('flash', [0.06, 0.755, 0.55], [0, 0.12, 1.12], 0.06);
  flash.add(malha(bloco(0.78, 0.32, 0.055, 0.1, 0.018), mat.aluminio, 0, 0, -0.012));
  flash.add(malha(bloco(0.7, 0.245, 0.012, 0.065, 0.004), mat.refletor, 0, 0, 0.036));
  flash.add(malha(bloco(0.7, 0.245, 0.022, 0.065, 0.009), mat.vidro('#1a2a30', 0.08, { iridescence: 0.15 }), 0, 0, 0.045));

  /* Empunhadura com relevo de couro */
  const punho = parte('punho', [0.88, -0.14, 0.545], [0.3, -0.05, 1.0], 0.05);
  punho.add(malha(bloco(0.46, 1.32, 0.17, 0.2, 0.09, 9), mat.borracha));
  for (let i = 0; i < 4; i++) {
    punho.add(malha(new THREE.CapsuleGeometry(0.013, 0.2, 6, 14).rotateZ(Math.PI / 2), mat.borrachaLisa, 0, 0.15 - i * 0.1, 0.169));
  }

  /* Metade de trás */
  const tras = parte('tras', [0, 0, 0], [0, 0, -0.75], 0.1);
  tras.add(malha(geoCasca.clone().rotateY(Math.PI), mat.tomate));
  tras.add(malha(paraTras(bloco(2.02, 1.26, 0.03, 0.2, 0.013)), mat.borracha, 0, -0.17, -0.545));
  tras.add(malha(paraTras(bloco(0.4, 0.27, 0.09, 0.1, 0.03)), mat.borrachaLisa, -0.78, 0.7, -0.54));
  tras.add(malha(paraTras(bloco(0.23, 0.13, 0.012, 0.045, 0.004)), mat.fosco, -0.78, 0.7, -0.622));
  tras.add(malha(paraTras(bloco(0.24, 0.14, 0.012, 0.05, 0.005)), mat.vidro('#0a2c36', 0.25), -0.78, 0.7, -0.627));
  tras.add(malha(paraTras(bloco(0.34, 0.13, 0.05, 0.06, 0.02)), mat.aluminio, 0.72, 0.7, -0.54));
  tras.add(malha(paraTras(bloco(0.4, 0.1, 0.02, 0.05, 0.008)), mat.polido, 0, -0.71, -0.565));

  /* Moldura da fenda, com o rolete à mostra */
  const fenda = parte('fenda', [-0.3, 0.985, -0.2], [0, 0.85, 0], 0);
  fenda.add(malha(paraCima(bloco(1.54, 0.24, 0.035, 0.1, 0.013)), mat.aluminio));
  fenda.add(malha(paraCima(bloco(1.42, 0.135, 0.006, 0.05, 0.002)), mat.fosco, 0, 0.0325, 0));
  fenda.add(malha(torno([[0.001, -0.67], [0.02, -0.67], [0.02, 0.67], [0.001, 0.67]], { seg: 28, raio: 0.005, eixo: 'x' }), mat.polido, 0, 0.034, 0.043));

  /* Disparador */
  const disparo = parte('disparo', [0.88, 0.99, 0.13], [0.12, 0.62, 0.1], 0);
  disparo.add(malha(torno([[0.18, 0], [0.25, 0], [0.25, 0.028], [0.232, 0.045], [0.206, 0.045], [0.2, 0.01]], { eixo: 'y', raio: 0.009 }), mat.aluminio));
  const domo = [[0.192, -0.1], [0.192, 0.055]];
  calota(0.192, 0.085).slice(1).forEach(([r, y]) => domo.push([r, y + 0.055]));
  const botao = malha(torno(domo, { eixo: 'y', raio: 0 }), mat.amarelo);
  disparo.add(botao);
  const mola = new THREE.CatmullRomCurve3(
    Array.from({ length: 81 }, (_, i) => {
      const a = (i / 80) * VOLTA * 5;
      return new THREE.Vector3(Math.cos(a) * 0.09, -0.2 + (i / 80) * 0.18, Math.sin(a) * 0.09);
    })
  );
  disparo.add(malha(new THREE.TubeGeometry(mola, 200, 0.009, 8), mat.polido));

  /* Seletor */
  const seletor = parte('seletor', [0.52, 0.99, 0.2], [0.02, 0.42, 0.25], 0.04);
  const disco = malha(paraCima(dentada(0.105, 36, 0.06, 0.02, { alt: 0.007 })), mat.aluminio);
  seletor.add(disco);
  disco.add(malha(torno([[0.001, 0.058], [0.085, 0.058], [0.08, 0.068], [0.001, 0.068]], { eixo: 'y', raio: 0.004 }), mat.borrachaLisa));
  disco.add(malha(new RoundedBoxGeometry(0.016, 0.008, 0.055, 3, 0.003), mat.amarelo, 0, 0.069, -0.045));

  /* ----- Lente, peça por peça ----- */
  const L = [-0.3, -0.14, 0.55];
  const base = parte('base', L, [0, 0, 1.0], 0.1);
  base.add(malha(torno([[0.46, 0], [0.61, 0], [0.61, 0.045], [0.55, 0.075], [0.55, 0.225], [0.46, 0.225], [0.46, 0]]), mat.aluminio));
  base.add(malha(new THREE.TorusGeometry(0.551, 0.006, 10, 112), mat.preto, 0, 0, 0.1));

  const foco = parte('foco', L, [0, 0, 1.42], 0.06);
  const anelFoco = new THREE.Group();
  foco.add(anelFoco);
  anelFoco.add(malha(dentada(0.538, 84, 0.165, 0.462, { alt: 0.016, chanfro: 0.005 }), mat.borrachaLisa, 0, 0, 0.23));
  const marca = malha(new RoundedBoxGeometry(0.03, 0.022, 0.15, 3, 0.008), mat.amarelo, 0, 0.532, 0.312);
  anelFoco.add(marca);

  const irisP = parte('iris', L, [0, 0, 1.17], 0.08);
  irisP.add(malha(torno([[0.235, 0.1], [0.4, 0.1], [0.4, 0.165], [0.235, 0.165], [0.235, 0.1]], { raio: 0.006 }), mat.preto));
  irisP.add(malha(torno([[0.37, 0.166], [0.385, 0.166], [0.385, 0.172], [0.37, 0.172]], { raio: 0.002 }), mat.latao));
  irisP.add(malha(torno([[0.24, 0.06], [0.24, 0.07], ...calota(0.23, 0.04).map(([r, z]) => [r, z + 0.065])], { raio: 0 }),
    new THREE.MeshPhysicalMaterial({ color: '#04161c', roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03, iridescence: 0.8, iridescenceIOR: 1.6 })));
  const formaLamina = new THREE.Shape();
  formaLamina.absarc(0, 0, 0.365, -0.15, 2.65, false);
  formaLamina.absarc(0, 0, 0.2, 2.65, -0.15, true);
  const geoLamina = new THREE.ExtrudeGeometry(formaLamina, { depth: 0.0015, bevelEnabled: true, bevelSize: 0.001, bevelThickness: 0.0007, bevelSegments: 1, curveSegments: 40 }).translate(-0.28, 0, 0);
  const laminas = [];
  for (let i = 0; i < 9; i++) {
    const eixo = new THREE.Group();
    eixo.rotation.z = (i / 9) * VOLTA;
    const l = malha(geoLamina, mat.lamina, 0.28, 0, 0.122 + i * 0.0035);
    l.rotation.x = 0.02;
    eixo.add(l);
    irisP.add(eixo);
    laminas.push(l);
  }

  const lente2 = parte('lente2', L, [0, 0, 1.24], 0.07);
  lente2.add(malha(torno([[0.27, 0.28], [0.3, 0.28], [0.3, 0.32], [0.27, 0.32], [0.27, 0.28]], { raio: 0.005 }), mat.preto));
  lente2.add(malha(torno(calota(0.272, 0.05).map(([r, z]) => [r, z + 0.3]), { raio: 0 }), mat.vidro('#1d1238', 0.12, { specularColor: new THREE.Color('#c9b2ff') })));

  const tubo = parte('tubo', L, [0, 0, 1.66], 0.04);
  tubo.add(malha(torno([[0.41, 0.18], [0.45, 0.18], [0.45, 0.4], [0.512, 0.4], [0.512, 0.5], [0.49, 0.53], [0.41, 0.53], [0.41, 0.18]]), mat.aluminio));
  const degraus = [[0.405, 0.525]];
  for (let i = 0; i < 9; i++) {
    const r = 0.392 - i * 0.0085;
    const z = 0.5 - i * 0.034;
    degraus.push([r, z], [r, z - 0.026]);
  }
  tubo.add(malha(torno(degraus, { raio: 0.002 }), mat.fosco));

  const aro = parte('aro', L, [0, 0, 1.84], 0.02);
  aro.add(malha(torno([[0.375, 0.532], [0.475, 0.532], [0.475, 0.6], [0.45, 0.632], [0.402, 0.628], [0.382, 0.6], [0.375, 0.532]], { raio: 0.01 }), mat.aluminio));
  aro.add(malha(new THREE.TorusGeometry(0.476, 0.005, 10, 112), mat.amarelo, 0, 0, 0.565));

  const vidroF = parte('vidro', L, [0, 0, 2.05], 0);
  vidroF.add(malha(torno([[0.368, 0.5], [0.38, 0.5], [0.38, 0.525], [0.368, 0.525], [0.368, 0.5]], { raio: 0.003 }), mat.polido));
  vidroF.add(malha(torno(calota(0.372, 0.085, 28).map(([r, z]) => [r, z + 0.51]), { raio: 0 }), mat.vidro('#073842', 0.16)));

  /* ----- Interior ----- */
  const chassi = parte('chassi', [0, 0, 0], [0, 0, 0], 0);
  chassi.add(malha(bloco(2.18, 1.62, 0.05, 0.28, 0.015), mat.chassi, 0, -0.02, -0.02));
  chassi.add(malha(torno([[0.3, 0], [0.46, 0], [0.46, 0.2], [0.42, 0.22], [0.34, 0.22], [0.3, 0]]), mat.preto, -0.3, -0.14, 0.03));
  chassi.add(malha(torno([[0.29, 0.2], [0.33, 0.2], [0.33, 0.24], [0.29, 0.24]], { raio: 0.005 }), mat.latao, -0.3, -0.14, 0.03));
  [[-0.97, 0.66], [0.97, 0.66], [-0.97, -0.7], [0.97, -0.7]].forEach(([x, y]) => {
    chassi.add(malha(torno([[0.03, 0], [0.055, 0], [0.055, 0.1], [0.02, 0.1], [0.015, 0.06]], { seg: 32, raio: 0.006 }), mat.polido, x, y, 0.03));
  });

  const trem = parte('engrenagens', [0.62, 0.05, 0.08], [0.72, 0.12, 0.3], 0.03);
  trem.add(malha(bloco(0.62, 1.2, 0.025, 0.1, 0.008), mat.aluminio, 0.06, -0.05, -0.02));
  const rodas = [];
  [
    [0, 0.3, 0.2, 28, mat.latao, 0.03, 6],
    [0.155, 0.0, 0.16, 22, mat.nailon, 0.03, 5],
    [0.0, -0.26, 0.165, 23, mat.latao, 0.03, 5],
    [0.2, -0.42, 0.11, 15, mat.nailon, 0.03, 4]
  ].forEach(([x, y, r, n, m, z, vaz], i) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.add(malha(dentada(r, n, 0.055, 0.028, { alt: 0.026, vazados: vaz }), m));
    g.add(malha(torno([[0.001, -0.03], [0.026, -0.03], [0.026, 0.085], [0.001, 0.085]], { seg: 28, raio: 0.006 }), mat.polido));
    trem.add(g);
    rodas.push({ g, vel: (i % 2 ? -1 : 1) * (0.2 / r) });
  });

  const motor = parte('motor', [0.72, -0.62, 0.17], [0.55, -0.32, 0.25], 0.05);
  motor.add(malha(torno([[0.001, -0.2], [0.09, -0.2], [0.105, -0.18], [0.105, 0.14], [0.09, 0.16], [0.001, 0.16]], { seg: 56, eixo: 'x' }), mat.polido));
  motor.add(malha(torno([[0.001, 0.15], [0.085, 0.15], [0.085, 0.2], [0.03, 0.21], [0.001, 0.21]], { seg: 48, eixo: 'x' }), mat.amarelo));
  motor.add(malha(torno([[0.001, 0.2], [0.014, 0.2], [0.014, 0.3], [0.001, 0.3]], { seg: 20, raio: 0.003, eixo: 'x' }), mat.polido));

  const eletro = parte('placa', [-0.95, 0.2, 0.1], [-0.22, 0.52, 0.32], 0.04);
  eletro.add(malha(bloco(0.36, 1.0, 0.022, 0.04, 0.005), mat.placa));
  [[-0.05, 0.3, 0.16, 0.16], [0.06, 0.02, 0.12, 0.1], [-0.08, -0.16, 0.1, 0.14]].forEach(([x, y, w, h]) => {
    eletro.add(malha(new RoundedBoxGeometry(w, h, 0.035, 3, 0.008), mat.preto, x, y, 0.038));
    for (let i = 0; i < 4; i++) {
      eletro.add(malha(new RoundedBoxGeometry(w + 0.035, 0.01, 0.01, 2, 0.003), mat.polido, x, y - h / 2 + ((i + 0.5) * h) / 4, 0.026));
    }
  });
  eletro.add(malha(torno([[0.001, -0.15], [0.05, -0.15], [0.056, -0.14], [0.056, 0.13], [0.05, 0.15], [0.001, 0.15]], { seg: 40, eixo: 'x' }).rotateZ(Math.PI / 2), mat.borrachaLisa, 0.08, -0.3, 0.08));
  for (let i = 0; i < 6; i++) {
    eletro.add(malha(new RoundedBoxGeometry(0.03, 0.016, 0.016, 2, 0.004), i % 2 ? mat.latao : mat.nailon, 0.11, 0.2 + i * 0.04, 0.03));
  }

  const roletes = parte('roletes', [-0.3, 0.83, -0.2], [0, 0.6, 0], 0.03);
  const cilindros = [0.062, -0.062].map((z, i) => {
    const c = new THREE.Group();
    c.position.z = z;
    c.add(malha(torno([[0.001, -0.68], [0.028, -0.68], [0.028, -0.64], [0.05, -0.635], [0.05, 0.635], [0.028, 0.64], [0.028, 0.68], [0.001, 0.68]], { seg: 40, raio: 0.006, eixo: 'x' }), i ? mat.borrachaLisa : mat.polido));
    const roda = malha(dentada(0.068, 16, 0.045, 0.012, { alt: 0.014 }).rotateY(Math.PI / 2), mat.latao, 0.67, 0, 0);
    c.add(roda);
    roletes.add(c);
    return c;
  });
  [-0.735, 0.735].forEach((x) => roletes.add(malha(new RoundedBoxGeometry(0.03, 0.14, 0.25, 4, 0.012), mat.aluminio, x, 0, 0)));

  const cartucho = parte('cartucho', [-0.3, -0.08, -0.46], [0.42, 0.34, -0.02], 0.06);
  cartucho.add(malha(bloco(1.5, 1.6, 0.17, 0.08, 0.025), mat.preto));
  cartucho.add(malha(bloco(1.28, 1.36, 0.02, 0.03, 0.006), mat.papel, 0, 0.03, 0.166));
  cartucho.add(malha(bloco(1.1, 1.08, 0.006, 0.02, 0.002), new THREE.MeshPhysicalMaterial({ color: '#b9cfd2', roughness: 0.2, clearcoat: 0.8 }), 0, 0.12, 0.185));
  cartucho.add(malha(new RoundedBoxGeometry(0.5, 0.09, 0.15, 4, 0.025), mat.amarelo, 0, -0.81, 0.085));
  [-0.55, 0.55].forEach((x) => cartucho.add(malha(new RoundedBoxGeometry(0.12, 0.05, 0.012, 3, 0.004), mat.latao, x, -0.72, 0.174)));

  /* ----- Foto ----- */
  const foto = parte('foto', [-0.3, -0.1, -0.2], [0, 0.6, 0], 0.03);
  foto.add(malha(bloco(1.3, 1.56, 0.016, 0.035, 0.005), mat.papel, 0, 0, -0.008));
  foto.add(malha(bloco(1.24, 1.5, 0.003, 0.025, 0.001), mat.preto, 0, 0, -0.0105));
  const revelar = { value: 0 };
  const matImagem = new THREE.MeshPhysicalMaterial({ map: texturaFoto(), roughness: 0.24, clearcoat: 0.7, clearcoatRoughness: 0.12 });
  matImagem.onBeforeCompile = (s) => {
    s.uniforms.uRevelar = revelar;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFoto;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFoto = uv;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFoto;\nuniform float uRevelar;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float mancha = sin(vFoto.x * 9.0 + sin(vFoto.y * 7.0) * 1.7) * sin(vFoto.y * 8.0 + 1.3) * 0.5 + 0.5;
          float luz = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
          float t = clamp(uRevelar * 1.9 - mancha * 0.45 - luz * 0.35, 0.0, 1.0);
          vec3 virgem = vec3(0.56, 0.68, 0.70);
          vec3 palida = mix(virgem, luz * vec3(0.78, 0.95, 1.1), 0.6);
          vec3 cor = mix(palida, diffuseColor.rgb, smoothstep(0.3, 1.0, t));
          diffuseColor.rgb = mix(virgem, cor, smoothstep(0.0, 0.5, t));
        }`
      );
  };
  foto.add(malha(new THREE.PlaneGeometry(1.12, 1.12), matImagem, 0, 0.13, 0.0095));

  /* ----- Alça trançada ----- */
  const alca = parte('alca', [1.24, 0.5, -0.02], [0.32, 0.05, -0.1], 0.02);
  alca.add(malha(torno([[0.03, 0], [0.085, 0], [0.085, 0.02], [0.06, 0.035], [0.03, 0.035]], { seg: 48, eixo: 'x', raio: 0.007 }), mat.polido));
  alca.add(malha(new THREE.TorusGeometry(0.055, 0.013, 14, 48), mat.polido, 0.065, 0, 0));
  const laco = new THREE.Group();
  laco.position.set(0.1, -0.04, 0);
  alca.add(laco);
  const curva = new THREE.CatmullRomCurve3(
    [[0, 0.02, 0.012], [0.03, -0.12, 0.02], [0.15, -0.42, 0.08], [0.22, -0.8, 0.15], [0.15, -1.12, 0.17], [0.02, -1.2, 0.12], [-0.03, -1.02, 0.05], [0.01, -0.62, 0], [0.02, -0.26, -0.01], [0.005, -0.11, -0.012], [0, 0.02, -0.012]].map((v) => new THREE.Vector3(...v))
  );
  laco.add(malha(new THREE.TubeGeometry(curva, 220, 0.03, 16), mat.alca));
  laco.add(malha(new RoundedBoxGeometry(0.1, 0.11, 0.09, 5, 0.025), mat.borrachaLisa, 0.015, -0.13, 0.004));

  /* Caixas das peças montadas, usadas no enquadramento */
  corpo.updateMatrixWorld(true);
  const montada = new THREE.Box3();
  const nucleo = new THREE.Box3();
  partes.forEach((q) => {
    const cx = new THREE.Box3().setFromObject(q.g);
    if (q.g.name !== 'foto') montada.union(cx);
    if (q.g.name !== 'foto' && q.g.name !== 'alca') nucleo.union(cx);
    for (let i = 0; i < 8; i++) {
      q.cantos.push(
        new THREE.Vector3(i & 1 ? cx.max.x : cx.min.x, i & 2 ? cx.max.y : cx.min.y, i & 4 ? cx.max.z : cx.min.z).sub(q.base)
      );
    }
  });
  const centro = nucleo.getCenter(new THREE.Vector3());
  corpo.position.copy(centro).negate();

  return { corpo, partes, mat, botao, disco, anelFoco, laminas, rodas, cilindros, foto, revelar, laco, flash, montada, centro };
}

/* ---------- Cena ---------- */

export function criarCena(canvas, { reduzido = false } = {}) {
  const vazia = { progresso() {}, interagir() {}, enquadrar() {}, tamanho() {} };
  try {
    return montarCena(canvas, reduzido);
  } catch (erro) {
    console.warn('Revela: a cena 3D não pôde ser iniciada.', erro);
    return vazia;
  }
}

function montarCena(canvas, reduzido) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const cena = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  cena.environment = pmrem.fromScene(new RoomEnvironment(), 0.035).texture;
  cena.environmentIntensity = 0.8;
  pmrem.dispose();

  /* 50 mm em quadro cheio; o tamanho na tela é controlado pelo zoom */
  const FOV = 27;
  const DIST = 11;
  const tanFov = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 40);
  camera.position.set(0, 0, DIST);

  const principal = new THREE.DirectionalLight('#fff6ea', 2.3);
  principal.position.set(-4.2, 5, 6);
  principal.castShadow = true;
  principal.shadow.mapSize.set(1024, 1024);
  Object.assign(principal.shadow.camera, { left: -3.6, right: 3.6, top: 3.6, bottom: -3.6, near: 1, far: 18 });
  principal.shadow.bias = -0.0004;
  principal.shadow.normalBias = 0.02;
  principal.shadow.radius = 5;
  const recorte = new THREE.DirectionalLight('#ffffff', 2.1);
  recorte.position.set(6, 2.4, -2.5);
  const recorteCeu = new THREE.DirectionalLight(CEU, 2.6);
  recorteCeu.position.set(-5, 2, -5);
  cena.add(principal, recorte, recorteCeu);

  const R = construirRevela();
  const palco = new THREE.Group();
  const giro = new THREE.Group();
  palco.add(giro);
  giro.add(R.corpo);
  cena.add(palco);

  const luzFlash = new THREE.PointLight('#fff2cc', 0, 7, 1.6);
  luzFlash.position.set(0, 0, 0.55);
  R.flash.add(luzFlash);

  const dim = R.montada.getSize(new THREE.Vector3());
  const maior = Math.max(dim.x, dim.y);

  const sombra = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: texturaRadial([[0, 'rgba(16,27,59,0.85)'], [0.35, 'rgba(16,27,59,0.55)'], [0.7, 'rgba(16,27,59,0.13)'], [1, 'rgba(16,27,59,0)']]),
      transparent: true,
      depthWrite: false,
      toneMapped: false
    })
  );
  sombra.renderOrder = -1;
  giro.add(sombra);
  const chaoY = R.montada.min.y - R.centro.y - 0.07;

  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: texturaRadial([[0, 'rgba(255,250,226,1)'], [0.45, 'rgba(255,226,120,0.8)'], [0.75, 'rgba(255,208,46,0.25)'], [1, 'rgba(255,208,46,0)']]),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      toneMapped: false
    })
  );
  halo.position.z = -3;
  halo.renderOrder = -2;
  cena.add(halo);

  /* Estado: alvo recebido da página e valor amortecido */
  const alvo = { p: 0, v: 0, x: 0, y: 0, escala: 1, mx: 0, my: 0, livre: 0, giro: 0 };
  const atual = { ...alvo };
  let largura = 1;
  let altura = 1;
  let iniciou = false;
  let ultimo = 0;
  let tempo = 0;
  let pedido = 0;
  let clarao = 0;
  let tiro = -1;
  let perdido = false;
  const arrasto = { ativo: false, id: -1, x: 0, y: 0, total: 0, a: 0, vel: 0, t: 0 };
  const ponto = new THREE.Vector3();

  function posicionar(pose, v) {
    const e = pose.e;
    const vivo = reduzido ? 0 : 1;
    const saida = Math.max(pose.foto, suave(0.1, 0.62, v) * (1 - e) * (1 - pose.det));
    /* No detalhe, o controle da página gira o anel e abre a íris */
    const anel = mistura(v, Math.max(v, limitar(Math.abs(atual.giro) / 2.5)), pose.det);
    const rev = Math.max(pose.rev, suave(0.42, 1, v));

    /* Em tela em pé, o detalhe inclina a câmera para ela crescer sem perder lente, punho e disparador */
    const emPe = altura > largura ? pose.det : 0;
    palco.rotation.set(pose.rx + atual.my * 0.08 + vivo * Math.sin(tempo * 0.7) * 0.012, 0, pose.rz + emPe * 0.27);
    giro.rotation.y = pose.ry - emPe * 0.54 + atual.mx * 0.21 * (1 - pose.det * 0.5) + arrasto.a + vivo * Math.sin(tempo * 0.5) * 0.025;
    palco.position.y = vivo * Math.sin(tempo * 1.05) * 0.028;

    R.partes.forEach((q) => {
      const k = suave(q.atraso * 2.2, 0.78 + q.atraso * 2, e);
      q.g.position.copy(q.base).addScaledVector(q.voo, k);
      if (e > 0.01) q.g.position.y += vivo * Math.sin(tempo * 1.1 + q.atraso * 60) * 0.012 * k;
    });
    R.foto.position.y += saida * 1.72;
    R.foto.rotation.x = -0.035 * saida;
    R.revelar.value = rev;

    /* A lente avança no detalhe e quando a pessoa interage */
    const avanco = (pose.det * 0.02 + suave(0, 0.35, v) * 0.05 * (1 - pose.det)) * (1 - e);
    R.partes.forEach((q) => {
      if (q.g.name === 'tubo' || q.g.name === 'aro' || q.g.name === 'vidro') q.g.position.z += avanco;
    });
    R.anelFoco.rotation.z = pose.det * 0.6 - anel * mistura(1.1, 2.2, pose.det);
    R.disco.rotation.y = -pose.det * 1.4 - v * 0.8;

    const ciclo = tempo % 4.6;
    const piscada = vivo * (1 - pose.det) * (suave(3.7, 3.86, ciclo) - suave(3.92, 4.25, ciclo));
    let abertura = mistura(pose.iris, 0.195, mistura(suave(0.05, 0.6, v), anel, pose.det));
    abertura = mistura(abertura, 0.03, piscada * 0.9);
    const ang = 2 * Math.asin((0.2 - abertura) / 0.56);
    R.laminas.forEach((l) => (l.rotation.z = ang));

    const aperto = suave(0, 0.07, v) - suave(0.16, 0.34, v);
    const convite = vivo * Math.pow(Math.max(0, Math.sin(tempo * 1.7)), 6) * 0.018 * (1 - e);
    R.botao.position.y = -aperto * 0.065 - convite - pose.det * 0.012;

    const rotacao = saida * 9 + vivo * e * tempo * 0.55 + e * 2;
    R.rodas.forEach((r) => (r.g.rotation.z = rotacao * r.vel));
    R.cilindros[0].rotation.x = -rotacao * 1.6;
    R.cilindros[1].rotation.x = rotacao * 1.6;
    R.laco.rotation.z = vivo * Math.sin(tempo * 0.9) * 0.025 + limitar(arrasto.vel * 0.02, -0.15, 0.15);
    R.laco.rotation.x = vivo * Math.sin(tempo * 0.75 + 1) * 0.03;

    R.mat.refletor.emissiveIntensity = 0.05 + v * 0.35 + clarao * 7;
    R.mat.led.emissiveIntensity = 0.5 + v * 2.2;
    luzFlash.intensity = clarao * 26;
    halo.material.opacity = limitar(v * 0.42 + clarao * 0.6) * (1 - pose.det);
    halo.scale.setScalar(maior * mistura(1.12, 1.3, v) * (1 + 3 / DIST));

    sombra.position.set(0, chaoY - e * 0.12, e * 0.35);
    sombra.scale.set(mistura(3.25, 3.5, e), 1, mistura(2.5, 4.1, e));
    sombra.material.opacity = 0.62 * (1 - e * 0.5) * suave(0.0, 0.1, palco.rotation.x);
  }

  /* x e y seguem o padrão da tela 3D: x cresce para a direita, y cresce para cima */
  function enquadrarCamera(pose) {
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    let fx0 = Infinity;
    let fx1 = -Infinity;
    let fy0 = Infinity;
    let fy1 = -Infinity;
    let lx0 = Infinity;
    let by0 = Infinity;
    let by1 = -Infinity;
    R.partes.forEach((q) => {
      const emFoco = EM_FOCO.has(q.g.name);
      const doCorpo = q.g.name !== 'foto' && q.g.name !== 'alca';
      q.cantos.forEach((c) => {
        ponto.copy(c).applyMatrix4(q.g.matrixWorld);
        const k = 1 / (DIST - ponto.z);
        x0 = Math.min(x0, ponto.x * k);
        x1 = Math.max(x1, ponto.x * k);
        y0 = Math.min(y0, ponto.y * k);
        y1 = Math.max(y1, ponto.y * k);
        if (doCorpo) {
          fx0 = Math.min(fx0, ponto.x * k);
          by0 = Math.min(by0, ponto.y * k);
          by1 = Math.max(by1, ponto.y * k);
        }
        if (emFoco) {
          lx0 = Math.min(lx0, ponto.x * k);
          fx1 = Math.max(fx1, ponto.x * k);
          fy0 = Math.min(fy0, ponto.y * k);
          fy1 = Math.max(fy1, ponto.y * k);
        }
      });
    });
    const menor = Math.min(largura, altura);
    const margem = menor * 0.025;
    const mw = largura / 2 - margem;
    const mh = altura / 2 - margem;
    const px = 0.7 * menor * atual.escala;
    const f0 = (px / maior) * DIST * pose.esc;
    let cx = (atual.x * largura) / 2;
    let cy = (atual.y * altura) / 2;

    const teto = Math.min(f0, (2 * mw) / (x1 - x0), (2 * mh) / (y1 - y0), (px * 1.38) / Math.max(x1 - x0, y1 - y0));
    const noLugar = Math.min((mw - cx) / x1, (mw + cx) / -x0, (mh - cy) / y1, (mh + cy) / -y0);
    const contido = Math.min(teto, Math.max(noLugar, teto * 0.82));
    const livre = Math.max(atual.livre, suave(1.302, 1.45, atual.escala));
    let f = mistura(contido, f0, livre);
    cx = mistura(limitar(cx, -mw - x0 * f, mw - x1 * f), cx, livre);
    cy = mistura(limitar(cy, -mh - y0 * f, mh - y1 * f), cy, livre);

    /* Close do detalhe: lente, disparador e empunhadura inteiros, ao lado do texto */
    const close = pose.det * livre;
    if (close > 0) {
      const lado = largura > altura ? suave(0.05, 0.3, atual.x) : 0;
      const esq = (mistura(0.04, 0.44, lado) - 0.5) * largura;
      const dir = mw;
      let fd = Math.min((dir - esq) / (fx1 - fx0), (2 * mh) / (fy1 - fy0));
      let dx = (esq + dir) / 2 - ((fx0 + fx1) / 2) * fd;
      const dyLivre = limitar((atual.y * altura) / 2, -mh - fy0 * fd, mh - fy1 * fd);
      let dy = mistura(dyLivre, (-(fy0 + fy1) / 2) * fd, lado);
      if (altura > largura) {
        /* Em pé: a altura manda, a lente encosta na margem e o corpo sai pela direita */
        const inicio = largura < 600 ? 0 : largura * 0.42;
        fd = Math.min((0.6 * menor * atual.escala) / (by1 - by0), ((largura - inicio) * 1.08) / (fx1 - lx0));
        dx = inicio - largura / 2 - lx0 * fd;
        dy = (atual.y * altura) / 2 - ((by0 + by1) / 2) * fd;
      }
      f = mistura(f, fd, close);
      cx = mistura(cx, dx, close);
      cy = mistura(cy, dy, close);
    }

    camera.aspect = largura / altura;
    camera.zoom = (f * tanFov) / (altura / 2);
    camera.setViewOffset(largura, altura, -cx, cy, largura, altura);
    camera.updateProjectionMatrix();
  }

  function avancar(dt) {
    if (tiro >= 0) tiro = Math.min(1, tiro + dt / 2.6);
    const vAntes = atual.v;
    const k = reduzido || !iniciou ? 1 : 1 - Math.exp(-dt * 6.5);
    for (const c in alvo) {
      const destino = c === 'v' ? Math.max(alvo.v, tiro) : alvo[c];
      atual[c] += (destino - atual[c]) * k;
      if (Math.abs(destino - atual[c]) < 0.0002) atual[c] = destino;
    }
    if (!reduzido && iniciou && vAntes < 0.07 && atual.v >= 0.07) clarao = 1;
    else clarao *= Math.exp(-dt * 5.5);
    if (clarao < 0.002) clarao = 0;

    if (!arrasto.ativo && (arrasto.a || arrasto.vel)) {
      const repouso = Math.round((arrasto.a + arrasto.vel * 0.18) / VOLTA) * VOLTA;
      const passos = Math.max(1, Math.ceil(dt / 0.012));
      const h = dt / passos;
      for (let i = 0; i < passos; i++) {
        arrasto.vel += (-(arrasto.a - repouso) * 22 - arrasto.vel * 7.5) * h;
        arrasto.a += arrasto.vel * h;
      }
      if (Math.abs(arrasto.a - repouso) < 0.0005 && Math.abs(arrasto.vel) < 0.002) arrasto.a = arrasto.vel = 0;
    }
    iniciou = true;
  }

  function quadro(agora) {
    pedido = 0;
    if (perdido || document.hidden) return;
    const dt = ultimo ? limitar((agora - ultimo) / 1000, 0, 1) : 0.016;
    ultimo = agora;
    if (!reduzido) tempo += Math.min(dt, 0.1);
    avancar(dt);
    const pose = poseEm(atual.p);
    posicionar(pose, atual.v);
    cena.updateMatrixWorld(true);
    enquadrarCamera(pose);
    renderer.render(cena, camera);
    if (!reduzido) pedir();
  }

  function pedir() {
    if (!pedido && !document.hidden && !perdido) pedido = requestAnimationFrame(quadro);
  }

  function tamanho() {
    const w = Math.max(1, canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, canvas.clientHeight || window.innerHeight);
    largura = w;
    altura = h;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Math.min(w, h) < 600 ? 1.5 : 1.75));
    renderer.setSize(w, h, false);
    pedir();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelAnimationFrame(pedido);
      pedido = 0;
    } else {
      ultimo = 0;
      pedir();
    }
  });
  canvas.addEventListener('webglcontextlost', (ev) => {
    ev.preventDefault();
    perdido = true;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    perdido = false;
    ultimo = 0;
    pedir();
  });

  /* Cursor, arrasto com inércia e clique no disparador */
  const mira = new THREE.Raycaster();
  const seta = new THREE.Vector2();
  const noBotao = (ev) => {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    seta.set(((ev.clientX - r.left) / r.width) * 2 - 1, 1 - ((ev.clientY - r.top) / r.height) * 2);
    mira.setFromCamera(seta, camera);
    const alvoDoRaio = mira.intersectObject(R.corpo, true)[0];
    return !!alvoDoRaio && alvoDoRaio.object === R.botao;
  };

  if (!canvas.style.touchAction) canvas.style.touchAction = 'pan-y';

  if (!reduzido) {
    window.addEventListener('pointermove', (ev) => {
      if (ev.pointerType !== 'touch') {
        alvo.mx = limitar((ev.clientX / window.innerWidth) * 2 - 1, -1, 1);
        alvo.my = limitar((ev.clientY / window.innerHeight) * 2 - 1, -1, 1);
      }
      if (!arrasto.ativo || ev.pointerId !== arrasto.id) return;
      const dx = ev.clientX - arrasto.x;
      const dt = Math.max(0.008, (ev.timeStamp - arrasto.t) / 1000);
      arrasto.total += Math.abs(dx) + Math.abs(ev.clientY - arrasto.y);
      arrasto.a += dx * 0.0095;
      arrasto.vel = limitar(mistura(arrasto.vel, (dx * 0.0095) / dt, 0.4), -14, 14);
      arrasto.x = ev.clientX;
      arrasto.y = ev.clientY;
      arrasto.t = ev.timeStamp;
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => {
      alvo.mx = alvo.my = 0;
    });
  }

  canvas.addEventListener('pointerdown', (ev) => {
    Object.assign(arrasto, { ativo: true, id: ev.pointerId, x: ev.clientX, y: ev.clientY, t: ev.timeStamp, total: 0, vel: 0 });
  });
  const soltar = (ev) => {
    if (!arrasto.ativo || ev.pointerId !== arrasto.id) return;
    arrasto.ativo = false;
    if (ev.timeStamp - arrasto.t > 90) arrasto.vel = 0;
    if (ev.type === 'pointerup' && arrasto.total < 7 && noBotao(ev)) {
      tiro = reduzido ? 1 : 0;
      pedir();
    }
  };
  window.addEventListener('pointerup', soltar);
  window.addEventListener('pointercancel', soltar);

  tamanho();

  const numero = (v, padrao) => (Number.isFinite(v) ? v : padrao);

  return {
    progresso(p) {
      alvo.p = limitar(numero(p, 0));
      pedir();
    },
    interagir(v) {
      alvo.v = limitar(numero(v, 0));
      tiro = -1;
      pedir();
    },
    enquadrar({ x, y, escala, livre, giro: volta } = {}) {
      alvo.livre = limitar(numero(livre, 0));
      alvo.giro = numero(volta, 0);
      alvo.x = limitar(numero(x, alvo.x), -1, 1);
      alvo.y = limitar(numero(y, alvo.y), -1, 1);
      alvo.escala = Math.max(0.05, numero(escala, alvo.escala));
      pedir();
    },
    tamanho
  };
}