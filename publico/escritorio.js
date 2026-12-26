// Quem anda, quem senta, quem descansa: liga os avisos do servidor ao mundo 3D.
import { iniciar, tamanho, mudarVista, verTudo, desenhar, naTela, boneco, posar, papel, festa, moverConfete, pintarTela, telas, luzes, mesas, lugares, lugarQuadro, porta, obstaculos, lousa, lousaTex, LARGO, FUNDO } from './mundo.js';

// A equipe vem do servidor: cada pasta em "equipes" é uma.
const DADOS = await (await fetch('/equipe')).json();

const EQUIPE = DADOS.agentes.map(({ id, nome, funcao, cor, aparencia, mesa, tela, revisor, podeSair }, i) => {
  const l = lugares[i];
  return { id, nome, funcao, cor, mesa, tela, revisor, podeSair, i, b: boneco({ ...aparencia, cor }), estado: 'livre', acao: '', tokens: 0, papeis: 0, x: l.senta[0], z: l.senta[1], ry: l.olha, lugar: l, chegou: true, rota: [], viagens: [], carga: null, espera: 0, desde: 0, texto: '' };
});
const por = Object.fromEntries(EQUIPE.map((a) => [a.id, a])), porMesa = Object.fromEntries(EQUIPE.map((a) => [a.mesa, a])), $ = (id) => document.getElementById(id);
const REVISOR = EQUIPE.find((a) => a.revisor) || EQUIPE[0];
let inicio = 0, correndo = false, repetindo = false, vel = 1, foco = null, fila = [], comemora = 0, lousaIni = 0, erros = null, agora = 0;

for (const a of EQUIPE) {
  a.li = document.createElement('li'); a.li.style.setProperty('--cor', a.cor); a.li.innerHTML = '<i></i><div><strong></strong><small></small></div><em></em>';
  a.li.querySelector('strong').textContent = a.nome; $('equipe').append(a.li);
  if (a.podeSair) { a.bt = document.createElement('button'); a.bt.type = 'button'; a.bt.className = 'demitir'; a.bt.textContent = 'Demitir'; a.li.append(a.bt); a.bt.onclick = async () => { const q = await fetch('/demitir', { method: 'POST', body: JSON.stringify({ id: a.id, sair: !a.demitido }) }).catch(() => null); if (!q?.ok) $('vivo-titulo').textContent = q ? (await q.json()).erro : 'O servidor do escritório está fechado.'; }; }
  a.et = document.createElement('div'); a.et.className = 'etiqueta'; a.et.style.setProperty('--cor', a.cor); a.et.innerHTML = '<div><span></span><b></b></div>';
  a.et.querySelector('b').textContent = a.nome; a.balao = a.et.querySelector('span'); $('etiquetas').append(a.et);
}

// ---------- caminhos: grade de 25 cm, desviando dos móveis ----------
const C = .25, NX = LARGO / C, NZ = FUNDO / C, livre = new Uint8Array(NX * NZ);
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
  const x = (i + .5) * C, z = (j + .5) * C, f = .2;
  livre[j * NX + i] = x > .35 && z > .35 && x < LARGO - .3 && z < FUNDO - .3 && !obstaculos.some(([a, b, c, d]) => x > a - f && x < c + f && z > b - f && z < d + f) ? 1 : 0;
}
function celula(x, z) {
  const i0 = Math.floor(x / C), j0 = Math.floor(z / C); let melhor = -1, dist = 1e9;
  for (let j = Math.max(0, j0 - 5); j <= Math.min(NZ - 1, j0 + 5); j++) for (let i = Math.max(0, i0 - 5); i <= Math.min(NX - 1, i0 + 5); i++) { const d = (i - i0) ** 2 + (j - j0) ** 2; if (livre[j * NX + i] && d < dist) { dist = d; melhor = j * NX + i; } }
  return melhor;
}
function visivel(a, b) {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .1);
  for (let k = 0; k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n; if (!livre[Math.floor(z / C) * NX + Math.floor(x / C)]) return false; }
  return true;
}
function caminho(de, para) {
  const s = celula(...de), f = celula(...para); if (s < 0 || f < 0) return [para];
  const veio = new Int32Array(NX * NZ).fill(-1), q = [s]; veio[s] = s;
  for (let h = 0; h < q.length && veio[f] < 0; h++) { const c = q[h], i = c % NX; for (const [v, ok] of [[c - 1, i > 0], [c + 1, i < NX - 1], [c - NX, c >= NX], [c + NX, c < NX * (NZ - 1)]]) if (ok && livre[v] && veio[v] < 0) { veio[v] = c; q.push(v); } }
  if (veio[f] < 0) return [para];
  const p = []; for (let c = f; c !== s; c = veio[c]) p.push([(c % NX + .5) * C, (Math.floor(c / NX) + .5) * C]); p.push([(s % NX + .5) * C, (Math.floor(s / NX) + .5) * C]); p.reverse();
  const r = [p[0]]; for (let k = 0; k < p.length - 1;) { let m = k + 1; for (let g = p.length - 1; g > k; g--) if (visivel(p[k], p[g])) { m = g; break; } r.push(p[m]); k = m; }
  return r;
}

// ---------- vida de cada um ----------
const mesaDe = (a) => ({ ...mesas[a.mesa], pose: 'digitar', mesa: true });
const sofaDe = (a) => lugares[a.i];
function irPara(a, lugar) {
  if (a.lugar === lugar || (a.lugar?.mesa && lugar.mesa)) return;
  const saida = a.chegou && a.lugar?.acesso ? a.lugar.acesso : [a.x, a.z];
  a.rota = [...caminho(saida, lugar.acesso), lugar.senta]; a.lugar = lugar; a.chegou = false;
}
function decidir(a) {
  if (a.demitido) { if (!a.carga) irPara(a, porta); return; }
  if (a.espera > 0 || a.carga) return;
  if (a.revisor && comemora > agora) { if (a.chegou && a.lugar.mesa) return; }
  if (a.viagens.length && (a.chegou || a.lugar.visita === undefined || !a.lugar.mesa)) {
    if (!a.lugar.mesa && a.estado !== 'trabalhando') { /* já saiu da mesa: leva dali mesmo */ }
    const v = a.viagens.shift(), m = mesas[v.para.mesa], n = EQUIPE.filter((o) => o !== a && o.carga?.para === v.para).length;
    a.carga = v; const alvo = [m.visita[0] + (n % 2) * .55, m.visita[1] + Math.floor(n / 2) * .55];
    irPara(a, { senta: alvo, acesso: alvo, olha: Math.PI, pose: 'parado', entrega: true }); return;
  }
  if (a.estado === 'trabalhando') return irPara(a, mesaDe(a));
  if (a.revisor && erros) return irPara(a, lugarQuadro);
  if (a.lugar.mesa && agora - a.desde < 1.5) return;
  irPara(a, sofaDe(a));
}
function mover(a, dt) {
  if (a.fora) return;
  if (a.espera > 0) { a.espera -= dt; return; }
  decidir(a);
  if (!a.rota.length) return;
  const [x, z] = a.rota[0], dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz), passo = 3.1 * dt * (a.viagens.length || a.estado === 'trabalhando' ? 1.35 : 1);
  if (d > .02) { const alvo = Math.atan2(dx, dz); let g = alvo - a.ry; g = Math.atan2(Math.sin(g), Math.cos(g)); a.ry += g * Math.min(1, dt * 12); }
  if (d > passo) { a.x += dx / d * passo; a.z += dz / d * passo; return; }
  a.x = x; a.z = z; a.rota.shift();
  if (a.rota.length) return;
  a.chegou = true; a.ry = a.lugar.olha;
  if (a.lugar === porta && a.demitido) { a.fora = true; a.b.g.visible = false; return; }
  if (a.lugar === lugarQuadro && erros) { lousaIni = agora; $('quadro').hidden = false; }
  if (a.carga) { const p = a.carga.para; p.papeis++; papel(p.mesa, p.papeis); a.carga = null; a.espera = .5; a.lugar = { senta: [a.x, a.z], acesso: [a.x, a.z], olha: a.ry, pose: 'parado' }; }
}
function vestir(a, t) {
  a.b.mudanca.visible = !!a.demitido && !a.fora;
  const b = a.b, andando = !a.chegou; b.corpo.position.x = 0;
  const alegre = comemora > agora && !andando && !a.lugar.mesa | (a.revisor && comemora > agora && !andando);
  let pose = andando ? 'andar' : a.lugar.pose || (a.lugar === lugarQuadro ? 'desenhar' : 'parado');
  if (pose === 'digitar' && a.estado !== 'trabalhando') pose = 'esperar';
  if (a.lugar === lugarQuadro && !andando && agora - lousaIni > 9) pose = 'triste';
  if (alegre) pose = 'festa';
  let ry = a.ry, z = a.z;
  if (alegre) { ry = Math.PI / 4; if (a.lugar.mesa) z += .75; }
  if (pose === 'triste') ry = .5;
  posar(b, pose, t + a.i * 1.7, a.carga && andando); if (a.demitido) { b.be.rotation.x = b.bd.rotation.x = -1.1; b.cabeca.rotation.x = .4; b.folha.visible = false; }
  b.cara(alegre ? 'feliz' : (a.revisor && erros) ? 'bravo' : (t * .6 + a.i * .37) % 2.4 < .09 ? 'pisca' : a.lugar.pose && a.lugar.pose !== 'digitar' && a.chegou ? 'feliz' : 'normal');
  b.g.position.set(a.x, 0, z); b.g.rotation.y = ry;
}

// ---------- quadro da Revisão ----------
const g = lousa.getContext('2d'); $('quadro').append(lousa);
function rabisco(p, pts, cor, larg = 5) {
  const n = Math.floor(pts.length * Math.max(0, Math.min(1, p))); if (n < 2) return; g.strokeStyle = cor; g.lineWidth = larg; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.slice(0, n).forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke();
}
const linha = (...p) => { const r = []; for (let i = 0; i < p.length - 1; i++) for (let k = 0; k <= 12; k++) r.push([p[i][0] + (p[i + 1][0] - p[i][0]) * k / 12 + Math.sin(k * 2.1 + i) * .8, p[i][1] + (p[i + 1][1] - p[i][1]) * k / 12 + Math.cos(k * 1.7) * .8]); return r; };
const volta = (x, y, a, b) => Array.from({ length: 50 }, (_, k) => [x + Math.cos(k / 46 * 6.4 - 1) * a * (1 + k * .002), y + Math.sin(k / 46 * 6.4 - 1) * b]);
let lousaAntes = '';
function pintarLousa() {
  const s = agora - lousaIni, chave = erros ? 'e' + Math.min(200, Math.floor(s * 20)) + erros.length : comemora ? 'ok' + Math.min(40, Math.floor(s * 20)) : 'nada'; if (chave === lousaAntes) return; lousaAntes = chave;
  g.fillStyle = '#fbfcff'; g.fillRect(0, 0, 480, 270); g.textBaseline = 'middle';
  if (erros) {
    g.font = '800 27px Jakarta'; g.fillStyle = '#E11D2A'; g.fillText('O que corrigir'.slice(0, Math.floor(s * 20)), 22, 32); rabisco(s - .7, linha([22, 52], [218, 50]), '#E11D2A', 4);
    rabisco(s - 1, linha([318, 74], [452, 74], [452, 236], [318, 236], [318, 74]), '#1F2A4A', 5); rabisco(s - 1.6, linha([318, 98], [452, 98]), '#1F2A4A', 4); rabisco(s - 2, linha([336, 124], [400, 124]), '#1F2A4A', 7); rabisco(s - 2.2, linha([336, 142], [382, 142]), '#9aa2b3', 5); rabisco(s - 2.5, linha([336, 218], [336, 172], [434, 172], [434, 218], [336, 218]), '#9aa2b3', 4);
    erros.forEach((e, i) => { const y = 88 + i * 46, q = s - 2.2 - i * 1.5; rabisco(q * 2, linha([26, y - 9], [44, y + 9]), '#E11D2A', 6); rabisco(q * 2 - .5, linha([44, y - 9], [26, y + 9]), '#E11D2A', 6); g.fillStyle = '#150D0F'; g.font = '700 20px Jakarta'; let tx = e.titulo; while (g.measureText(tx).width > 240) tx = tx.slice(0, -2) + '…'; g.fillText(tx.slice(0, Math.max(0, Math.floor((q - .5) * 28))), 58, y); const [cx, cy] = [[385, 194], [368, 132], [440, 88], [400, 226]][i]; rabisco(q - .8, volta(cx, cy, 44 - i * 7, 26 - i * 3), '#E11D2A', 5); });
  } else if (comemora) {
    rabisco(s * 1.6, linha([176, 112], [222, 156], [306, 62]), '#2e9e62', 22); g.font = '800 38px Jakarta'; g.fillStyle = '#1F2A4A'; g.textAlign = 'center'; g.fillText('Aprovado', 240, 218); g.textAlign = 'left';
  } else { g.font = '800 27px Jakarta'; g.fillStyle = '#1F2A4A'; g.fillText('Antes de entregar', 22, 32); (DADOS.quadro || ['Atende ao pedido?', 'Dá para entender?', 'É tudo verdade?', 'Está bom?']).forEach((x, i) => { rabisco(1, linha([26, 78 + i * 46], [46, 78 + i * 46], [46, 98 + i * 46], [26, 98 + i * 46], [26, 78 + i * 46]), '#3f6fb5', 4); g.fillStyle = '#33426b'; g.font = '700 21px Jakarta'; g.fillText(x, 62, 89 + i * 46); }); rabisco(1, volta(392, 140, 44, 44), '#7a4fcf', 7); rabisco(1, linha([424, 172], [456, 206]), '#7a4fcf', 12); }
  lousaTex.needsUpdate = true;
}

// ---------- avisos do servidor ----------
function mostrarVivo() { if (!foco) return; $('vivo-titulo').textContent = `${por[foco].nome}, ao vivo`; $('vivo').textContent = (por[foco].texto || 'Pensando…').slice(-1400).replace(/\*\*|^#+ /gm, ''); }
const tempo = (s) => { $('relogio').textContent = `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; };
const travar = (v) => $('pedido').querySelectorAll('button').forEach((b) => { b.disabled = v; });
const parar = (titulo, texto) => { $('vivo-titulo').textContent = titulo; $('vivo').textContent = texto; travar(false); };
function receber(ev) {
  const a = por[ev.agente];
  if (ev.tipo === 'equipe') { mudarEquipe(ev.demitidos); return; }
  if (ev.tipo === 'inicio') {
    mudarEquipe(ev.demitidos || [], repetindo);
    for (const b of EQUIPE) { Object.assign(b, { estado: 'livre', acao: '', tokens: 0, papeis: 0, viagens: [], texto: '' }); papel(b.mesa, 0); }
    foco = null; erros = null; comemora = 0; lousaAntes = ''; correndo = true; inicio = agora; $('texto').value = ev.pedido; $('quadro').hidden = true; $('vivo').textContent = ''; $('vivo-titulo').textContent = 'Pedido recebido'; travar(true);
  } else if (ev.tipo === 'fotografando') { a.estado = 'trabalhando'; a.acao = 'Fotografando a página'; a.texto = ev.texto || 'Vendo como ficou…'; if (a.revisor) { erros = null; $('quadro').hidden = true; } foco = a.id; mostrarVivo(); }
  else if (ev.tipo === 'trabalhando') { a.estado = 'trabalhando'; a.acao = ev.acao; a.texto = ''; foco = a.id; mostrarVivo(); }
  else if (ev.tipo === 'texto') { a.texto += ev.texto; if (por[foco]?.estado !== 'trabalhando') foco = a.id; mostrarVivo(); }
  else if (ev.tipo === 'terminou') { a.estado = 'pronto'; a.desde = agora; a.tokens += ev.tokens; const o = EQUIPE.find((b) => b.estado === 'trabalhando'); if (foco === a.id && o) { foco = o.id; mostrarVivo(); } }
  else if (ev.tipo === 'entrega') por[ev.de].viagens.push({ para: por[ev.para], oque: ev.oque });
  else if (ev.tipo === 'revisao') { lousaIni = ev.ok ? agora : 1e9; lousaAntes = ''; if (ev.ok) { $('quadro').hidden = false; erros = null; comemora = agora + 9; setTimeout(() => festa(REVISOR.x, REVISOR.z), 300); setTimeout(() => festa(REVISOR.x, REVISOR.z), 3200); } else { erros = ev.problemas; comemora = 0; } }
  else if (ev.tipo === 'fim') { correndo = false; fila = []; tempo(ev.segundos); esperarEntrega(ev, agora); }
  else if (ev.tipo === 'erro') { correndo = repetindo = false; erros = null; $('gravacao').hidden = true; for (const b of EQUIPE) if (b.estado === 'trabalhando') b.estado = 'livre'; parar('O trabalho parou', ev.mensagem); }
}
function esperarEntrega(ev, desde) {
  const parado = EQUIPE.every((a) => a.chegou && !a.viagens.length) && comemora < agora && agora - desde > 2;
  if (parado || agora - desde > 22) abrirEntrega(ev); else setTimeout(() => esperarEntrega(ev, desde), 200);
}
function abrirEntrega(ev) {
  const url = `http://${location.hostname}:${Number(location.port) + 1}/entregas/${ev.arquivo}?animar`, n = ev.pendencias?.length; $('pagina').src = url; $('abrir').href = url;
  $('resumo').textContent = `${EQUIPE.filter((a) => a.tokens).length} agentes, ${Math.floor(ev.segundos / 60)} min ${ev.segundos % 60} s, ${ev.tokens.toLocaleString('pt-BR')} tokens escritos, ${ev.consertos} conserto${ev.consertos === 1 ? '' : 's'}` + (n ? `. A Revisão ainda apontou: ${ev.pendencias.map((p) => p.titulo).join(', ')}` : '');
  travar(false); if (!repetindo) listar(); $('gravacao').hidden = $('quadro').hidden = true; erros = null; if (repetindo) { repetindo = false; mudarEquipe(contrato, true); } $('entrega').showModal();
}
new EventSource('/eventos').onmessage = (m) => {
  if (repetindo) return; const ev = JSON.parse(m.data);
  if (ev.tipo === 'atual') { if (correndo) return; ev.eventos.forEach(receber); inicio = agora - ev.t / 1000; for (const a of EQUIPE) a.viagens = []; } else receber(ev);
};
async function mandar(dados) {
  travar(true); const q = await fetch('/comecar', { method: 'POST', body: JSON.stringify(dados) }).catch(() => null);
  if (!q) parar('Não começou', 'O servidor do escritório está fechado.'); else if (!q.ok) parar('Não começou', (await q.json()).erro);
}
$('pedido').onsubmit = (e) => { e.preventDefault(); mandar({ pedido: $('texto').value }); };
$('ajustar').onsubmit = (e) => { e.preventDefault(); const ajuste = $('ajuste').value; $('ajuste').value = ''; $('fechar').click(); mandar({ ajuste }); };
$('repetir').onclick = async () => {
  const q = await fetch(`/ultima?nome=${$('qual').value}`), d = await q.json(); if (!q.ok) return parar('Nada para repetir', d.erro);
  repetindo = true; vel = 1; $('acelerar').textContent = 'Acelerar'; $('gravacao').hidden = false; fila = d.eventos.slice(); receber(fila.shift());
};
async function listar() {
  const l = await (await fetch('/trabalhos')).json();
  $('qual').replaceChildren(...l.map((t) => new Option(`${t.pedido} (${t.agentes} agentes, ${Math.max(1, Math.round(t.segundos / 60))} min)`, t.nome))); $('repetir').hidden = $('qual').hidden = !l.length;
}
$('acelerar').onclick = () => { vel = vel === 1 ? 6 : 1; $('acelerar').textContent = vel === 1 ? 'Acelerar' : 'Velocidade normal'; };
$('fechar').onclick = () => { $('entrega').close(); $('pagina').src = 'about:blank'; };

// Demissão e contratação. Com jaFora, a pessoa some sem a cena da saída (usado na repetição).
let contrato = [];
function mudarEquipe(lista, jaFora = false) {
  if (!repetindo) contrato = lista;
  for (const a of EQUIPE) {
    const sai = lista.includes(a.id); if (sai === !!a.demitido) continue; a.demitido = sai;
    if (sai && jaFora) { a.fora = true; a.b.g.visible = false; a.rota = []; a.chegou = true; }
    if (!sai) { if (a.fora) { [a.x, a.z] = porta.acesso; a.rota = []; a.chegou = true; a.lugar = { senta: [a.x, a.z], acesso: [a.x, a.z], olha: Math.PI, pose: 'parado' }; } a.fora = false; a.b.g.visible = true; }
    if (a.bt) { a.bt.textContent = sai ? 'Recontratar' : 'Demitir'; a.bt.classList.toggle('volta', sai); }
  }
}
mudarEquipe(DADOS.demitidos, true);
// Escolha da equipe, pedido de exemplo e aviso do que falta instalar.
$('texto').value = DADOS.exemplo || ''; $('h-entrega').textContent = 'Trabalho entregue';
$('equipes').replaceChildren(...DADOS.equipes.map((e) => new Option(e.nome, e.id, false, e.id === DADOS.id)));
$('equipes').onchange = async () => { const q = await fetch('/trocar-equipe', { method: 'POST', body: JSON.stringify({ id: $('equipes').value }) }); if (q.ok) location.reload(); else { $('equipes').value = DADOS.id; $('vivo-titulo').textContent = (await q.json()).erro; } };
listar();
const AVISOS = {
  claude: (w) => ['Falta instalar o Claude Code', w ? 'Abra o PowerShell, cole o comando abaixo e aperte Enter. Depois, feche e abra o escritório de novo.' : 'Abra o Terminal, cole o comando abaixo e aperte Enter. Depois, feche e abra o escritório de novo.', w ? 'irm https://claude.ai/install.ps1 | iex' : 'curl -fsSL https://claude.ai/install.sh | bash'],
  conta: () => ['Falta entrar na sua conta do Claude', 'Abra o PowerShell ou o Terminal, cole o comando abaixo e siga o navegador. É preciso ter um plano pago do Claude: o grátis não inclui o Claude Code. Depois, recarregue esta página.', 'claude auth login'],
  chave: () => ['Atenção: este computador usa uma chave de API', 'Os trabalhos podem ser cobrados por uso, fora do seu plano. Para usar o plano, remova a variável ANTHROPIC_API_KEY e abra o escritório de novo.', ''],
};
fetch('/situacao').then((r) => r.json()).then((x) => {
  const k = x.falta || (x.chave ? 'chave' : ''); if (!k) return; const [t, d, c] = AVISOS[k](x.windows);
  $('aviso-titulo').textContent = t; $('aviso-texto').textContent = d; $('aviso-comando').textContent = c; $('aviso-comando').hidden = !c; $('aviso').hidden = false;
}).catch(() => {});
$('aviso-fechar').onclick = () => { $('aviso').hidden = true; };

// ---------- a cada quadro ----------
function painel() {
  const w = $('sala').clientWidth, h = $('sala').clientHeight;
  for (const a of EQUIPE) {
    const trab = a.estado === 'trabalhando', noQuadro = a.lugar === lugarQuadro, feliz = a.revisor && comemora > agora;
    a.li.className = a.demitido ? 'saiu' : trab ? 'ativo' : ''; if (a.bt) a.bt.hidden = correndo || repetindo;
    a.li.querySelector('small').textContent = a.fora ? 'Demitido' : a.demitido ? 'Indo embora' : trab ? a.acao : noQuadro ? 'Desenhando os erros' : a.chegou && a.lugar === sofaDe(a) ? 'Descansando' : a.funcao;
    a.li.querySelector('em').textContent = a.tokens ? `${a.tokens.toLocaleString('pt-BR')} tokens` : '';
    a.balao.textContent = a.demitido ? 'Fui demitido' : a.carga ? `Levando ${a.carga.oque}` : feliz ? 'Ficou ótimo!' : noQuadro && a.chegou ? 'Achei erro!' : trab ? a.acao : '';
    a.et.className = 'etiqueta' + (a.fora ? ' fora' : trab || a.demitido || a.carga || noQuadro || feliz ? '' : ' folga') + (noQuadro ? ' alerta' : feliz ? ' festa' : '');
    const [px, py] = naTela(a.b.g.position.x, 2.2 + (feliz ? .3 : 0), a.b.g.position.z); a.px = px * w; a.py = py * h; a.et.style.zIndex = Math.round((a.x + a.z) * 10);
  }
  // Etiquetas não ficam uma em cima da outra: a de trás sobe.
  const postas = [];
  for (const a of [...EQUIPE].sort((m, n) => n.py - m.py)) {
    if (!a.et.firstChild.offsetWidth) { a.ey = undefined; continue; }
    const lw = a.et.firstChild.offsetWidth, lh = a.et.firstChild.offsetHeight; let y = a.py;
    for (const p of postas) if (Math.abs(p.x - a.px) < (p.w + lw) / 2 + 3 && y > p.y - p.h - 2 && y - lh < p.y) y = p.y - p.h - 3;
    y = Math.max(lh + 2, y); postas.push({ x: a.px, y, w: lw, h: lh }); const sobe = y - a.py; a.ey = a.ey === undefined ? sobe : a.ey + (sobe - a.ey) * .4; a.et.style.transform = `translate(${a.px}px,${a.py + a.ey}px)`;
  }
}
iniciar($('tela'));
const tela = $('tela'); let dedo = null;
tela.addEventListener('wheel', (e) => { e.preventDefault(); mudarVista(Math.exp(-e.deltaY * .0015)); }, { passive: false });
tela.onpointerdown = (e) => { dedo = [e.clientX, e.clientY]; tela.setPointerCapture(e.pointerId); };
tela.onpointermove = (e) => { if (!dedo) return; mudarVista(1, (e.clientX - dedo[0]) / tela.clientHeight, (e.clientY - dedo[1]) / tela.clientHeight); dedo = [e.clientX, e.clientY]; };
tela.onpointerup = tela.onpointercancel = () => { dedo = null; }; tela.ondblclick = verTudo;
$('mais').onclick = () => mudarVista(1.4); $('menos').onclick = () => mudarVista(1 / 1.4); $('tudo').onclick = verTudo;
new ResizeObserver(() => tamanho($('sala').clientWidth, $('sala').clientHeight)).observe($('sala')); tamanho($('sala').clientWidth, $('sala').clientHeight);
let antes = performance.now(), telaAntes = -1;
function quadroAQuadro(t) {
  requestAnimationFrame(quadroAQuadro); if (t - antes < 30 || $('entrega').open) return;
  let falta = Math.min(3, (t - antes) / 1000); antes = t; if (repetindo) { inicio -= falta * (vel - 1); } agora += falta;
  while (repetindo && fila.length && fila[0].t / 1000 <= agora - inicio) receber(fila.shift());
  if (correndo) tempo(agora - inicio);
  for (; falta > 0; falta -= .03) { const d = Math.min(.03, falta); EQUIPE.forEach((a) => mover(a, d)); moverConfete(d); }
  for (const a of EQUIPE) vestir(a, agora);
  const n = Math.floor(agora * 5); if (n !== telaAntes) { telaAntes = n; for (const id in telas) { const a = porMesa[id], liga = id === 'fliper' || (a?.estado === 'trabalhando' && a.lugar.mesa && a.chegou); pintarTela(id, liga, n, a?.tela); if (luzes[id] && id !== 'lider') luzes[id].intensity = liga ? 7 : 0; } }
  pintarLousa(); desenhar(); painel();
}
document.fonts.load('800 27px Jakarta').finally(() => { lousaAntes = ''; });
requestAnimationFrame(quadroAQuadro);
window.testar = receber;
