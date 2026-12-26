// O MOTOR DO ESCRITÓRIO: a sala, os avisos e as chamadas ao Claude. Ele não sabe o que a equipe faz.
// Cada equipe é uma pasta em "equipes". Uso: node servidor.mjs   (abre em http://localhost:4171)
import http from 'node:http';
import { spawn, exec } from 'node:child_process';
import { promises as fs, mkdirSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fluxoSimples from './fluxo-simples.mjs';
import { lerEquipe, EQUIPES } from './ler-equipe.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const PUBLICO = path.join(AQUI, 'publico'), ENTREGAS = path.join(AQUI, 'entregas');
const PORTA = Number(process.argv[2]) || 4171; // o escritório
const PORTA_SITE = PORTA + 1; // o que a equipe cria abre em outro endereço, separado do escritório
const TRABALHO = path.join(os.tmpdir(), 'escritorio-agentes');
mkdirSync(TRABALHO, { recursive: true }); mkdirSync(ENTREGAS, { recursive: true });

// ---------- equipes ----------
const GUARDA = path.join(AQUI, 'escolhas.json');
let escolhas = { equipe: '', demitidos: {} }; try { escolhas = { ...escolhas, ...JSON.parse(readFileSync(GUARDA, 'utf8')) }; } catch {}
const pastas = () => readdirSync(EQUIPES, { withFileTypes: true }).filter((d) => d.isDirectory() && /^[a-z0-9-]{1,30}$/.test(d.name) && existsSync(path.join(EQUIPES, d.name, 'equipe.mjs'))).map((d) => d.name).sort();
let EQUIPE = null, fluxo = null;

async function abrirEquipe(id) {
  const e = await lerEquipe(id), proprio = path.join(EQUIPES, id, 'fluxo.mjs');
  const criar = existsSync(proprio) ? (await import(pathToFileURL(proprio).href)).default : fluxoSimples;
  EQUIPE = e; escolhas.equipe = id;
  if (!existsSync(proprio)) for (const [i, x] of Object.keys(e.agentes).entries()) e.agentes[x].podeSair ??= i > 0 && !e.agentes[x].revisor;
  fluxo = criar(ctx);
}
const demitidos = () => (escolhas.demitidos[EQUIPE.id] || []).filter((x) => EQUIPE.agentes[x]?.podeSair);

// ---------- avisos e chamadas ----------
let clientes = new Set(), rodada = null;
function emitir(tipo, dados = {}) {
  const ev = { t: Date.now() - rodada.inicio, tipo, ...dados };
  rodada.eventos.push(ev);
  for (const c of clientes) c.write(`data: ${JSON.stringify(ev)}\n\n`);
}
const ctx = {
  chamar, emitir, ENTREGAS, PORTA_SITE, passar: (de, para, oque) => emitir('entrega', { de, para, oque }),
  get rodada() { return rodada; }, get equipe() { return EQUIPE; }, get demitidos() { return demitidos(); },
  novoNome() { const d = new Date(rodada.inicio); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().replace(/[:.]/g, '-').slice(0, 19); },
};

async function chamar(id, acao, mensagem, fotos = []) {
  const a = EQUIPE.agentes[id];
  const arq = `funcao-${id}.txt`;
  await fs.writeFile(path.join(TRABALHO, arq), a.instrucoes, 'utf8');
  emitir('trabalhando', { agente: id, acao });
  // Só argumentos fixos vão na linha de comando. O pedido vai pela entrada padrão.
  const cmd = `claude -p --model ${a.modelo} --tools "${a.pesquisa ? 'WebSearch' : ''}" ${a.pesquisa ? '--allowedTools WebSearch ' : ''}--strict-mcp-config --setting-sources "" --disable-slash-commands ` +
    `--no-session-persistence --system-prompt-file ${arq} --input-format stream-json --output-format stream-json --include-partial-messages --verbose`;
  return new Promise((ok, falha) => {
    const p = spawn(cmd, { cwd: TRABALHO, shell: true, windowsHide: true });
    rodada.processos.add(p);
    let resto = '', final = null, erro = '', pendente = '';
    const soltar = () => { if (pendente) { emitir('texto', { agente: id, texto: pendente }); pendente = ''; } };
    const relogio = setInterval(soltar, 200);
    p.stdout.setEncoding('utf8');
    p.stdout.on('data', (d) => {
      resto += d;
      const linhas = resto.split('\n'); resto = linhas.pop();
      for (const l of linhas) {
        if (!l.trim()) continue;
        let j; try { j = JSON.parse(l); } catch { continue; }
        if (j.type === 'stream_event' && j.event?.delta?.type === 'text_delta') pendente += j.event.delta.text;
        if (j.type === 'result') final = j;
      }
    });
    p.stderr.on('data', (d) => { erro += d; });
    p.on('error', (e) => { clearInterval(relogio); falha(e); });
    p.on('close', (codigo) => {
      clearInterval(relogio); soltar(); rodada.processos.delete(p);
      if (!final || final.is_error || codigo !== 0) {
        return falha(new Error(`${id}: ${(final?.result || erro || 'sem resposta').slice(0, 300)}`));
      }
      const tokens = final.usage?.output_tokens || 0;
      rodada.tokens += tokens;
      // Lidos: o pedido, o material dos colegas e as instruções. "peso" é o valor de referência que o Claude Code calcula; no plano não é cobrado à parte.
      const u = final.usage || {}, lidos = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
      emitir('terminou', { agente: id, tokens, lidos, peso: final.total_cost_usd });
      ok(final.result.trim());
    });
    const content = [{ type: 'text', text: mensagem }];
    for (const f of fotos) content.push({ type: 'text', text: `FOTO: ${f.nome}` }, { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: f.dados } });
    p.stdin.end(JSON.stringify({ type: 'user', message: { role: 'user', content } }) + '\n', 'utf8');
  });
}

// Confere o que falta para a equipe trabalhar: Claude Code instalado, conta conectada, e avisa se há chave que cobra por uso.
const situacao = () => new Promise((ok) => exec('claude auth status', { cwd: TRABALHO, windowsHide: true, timeout: 20000 }, (_, saida) => {
  let j = null; try { j = JSON.parse(saida.slice(saida.indexOf('{'), saida.lastIndexOf('}') + 1)); } catch {}
  if (!j) return ok({ falta: 'claude', windows: process.platform === 'win32' });
  if (!j.loggedIn) return ok({ falta: 'conta' });
  ok({ falta: null, chave: !!process.env.ANTHROPIC_API_KEY });
}));

const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.json': 'application/json; charset=utf-8' };
const enderecos = (p) => [`http://localhost:${p}`, `http://127.0.0.1:${p}`];
const ORIGENS = enderecos(PORTA), SITES = enderecos(PORTA_SITE);

const corpoDe = async (req, max) => { let c = ''; for await (const p of req) { c += p; if (c.length > max) return null; } return JSON.parse(c); };
const lerTrabalho = async (nome) => { const d = JSON.parse(await fs.readFile(path.join(ENTREGAS, `${nome}.json`), 'utf8')); d.equipe ??= 'site'; return d; };
const trabalhos = async () => {
  const lista = [];
  for (const f of (await fs.readdir(ENTREGAS)).filter((f) => /^[\dT-]{19}\.json$/.test(f)).sort().reverse()) try {
    const d = await lerTrabalho(f.slice(0, 19)); if (d.equipe !== EQUIPE.id) continue; const fim = d.eventos.findLast((e) => e.tipo === 'fim');
    lista.push({ nome: f.slice(0, 19), pedido: d.eventos[0].pedido.slice(0, 80), agentes: new Set(d.eventos.filter((e) => e.tipo === 'terminou').map((e) => e.agente)).size, segundos: fim.segundos });
  } catch {}
  return lista;
};
const atender = (site) => async (req, res) => {
  const json = (c, o) => { res.writeHead(c, { 'content-type': TIPOS['.json'] }); res.end(JSON.stringify(o)); };
  try {
    if (!(site ? SITES : ORIGENS).includes(`http://${req.headers.host}`)) return json(403, { erro: 'Acesso só neste computador' });
    const u = new URL(req.url, ORIGENS[0]);
    if (site && !/^\/(lib|api|entregas)\/[\w.-]+$/.test(u.pathname)) return json(404, { erro: 'Não encontrado' });
    if (!site && u.pathname.startsWith('/entregas/')) { res.writeHead(302, { location: SITES[0] + u.pathname + u.search }); return res.end(); }
    if (u.pathname === '/eventos') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
      res.write(': oi\n\n'); if (rodada?.ativa) res.write(`data: ${JSON.stringify({ tipo: 'atual', t: Date.now() - rodada.inicio, eventos: rodada.eventos })}\n\n`); clientes.add(res); req.on('close', () => clientes.delete(res)); return;
    }
    if (!site && req.method === 'GET') {
      if (u.pathname === '/situacao') return json(200, await situacao());
      if (u.pathname === '/trabalhos') return json(200, await trabalhos());
      if (u.pathname === '/equipe') {
        const agentes = Object.entries(EQUIPE.agentes).map(([id, a]) => ({ id, nome: a.nome, funcao: a.funcao, cor: a.cor, aparencia: a.aparencia, mesa: a.mesa, tela: a.tela, revisor: !!a.revisor, podeSair: !!a.podeSair }));
        const equipes = []; for (const id of pastas()) try { equipes.push({ id, nome: (await lerEquipe(id)).nome }); } catch (e) { console.log(e.message); }
        return json(200, { id: EQUIPE.id, exemplo: EQUIPE.exemplo, quadro: EQUIPE.quadro, agentes, demitidos: demitidos(), equipes });
      }
      if (u.pathname === '/ultima') {
        const nome = /^[\dT-]{19}$/.test(u.searchParams.get('nome') || '') ? u.searchParams.get('nome') : (await trabalhos())[0]?.nome;
        return nome ? json(200, await lerTrabalho(nome)) : json(404, { erro: 'Nenhum trabalho gravado ainda' });
      }
    }
    if (!site && req.method === 'POST' && ['/demitir', '/trocar-equipe'].includes(u.pathname)) {
      if (!ORIGENS.includes(req.headers.origin)) return json(403, { erro: 'Origem recusada' });
      if (rodada?.ativa) return json(409, { erro: 'A equipe está trabalhando. Espere terminar.' });
      const c = await corpoDe(req, 300); if (!c) return json(413, { erro: 'Pedido longo demais' });
      if (u.pathname === '/trocar-equipe') { if (!pastas().includes(c.id)) return json(404, { erro: 'Equipe não encontrada' }); try { await abrirEquipe(c.id); } catch (e) { return json(400, { erro: e.message }); } }
      else {
        if (!EQUIPE.agentes[c.id]?.podeSair) return json(400, { erro: 'Este não pode sair' });
        escolhas.demitidos[EQUIPE.id] = demitidos().filter((x) => x !== c.id).concat(c.sair ? [c.id] : []);
        for (const k of clientes) k.write(`data: ${JSON.stringify({ tipo: 'equipe', demitidos: demitidos() })}\n\n`);
      }
      await fs.writeFile(GUARDA, JSON.stringify(escolhas), 'utf8'); return json(200, { demitidos: demitidos() });
    }
    if (u.pathname === '/comecar' && req.method === 'POST') {
      if (!ORIGENS.includes(req.headers.origin)) return json(403, { erro: 'Origem recusada' });
      if (rodada?.ativa) return json(409, { erro: 'A equipe já está trabalhando' });
      const c = await corpoDe(req, 5000); if (!c) return json(413, { erro: 'Pedido longo demais' });
      const ajuste = String(c.ajuste || '').trim(), pedido = String(c.pedido || ajuste).trim();
      if (!pedido) return json(400, { erro: 'Escreva um pedido' });
      const antiga = ajuste && (/^[\dT-]{19}$/.test(c.nome || '') ? c.nome : (await trabalhos())[0]?.nome);
      if (ajuste && !antiga) return json(404, { erro: 'Ainda não há trabalho para ajustar' });
      if (rodada?.ativa) return json(409, { erro: 'A equipe já está trabalhando' });
      rodada = { ativa: true, inicio: Date.now(), eventos: [], tokens: 0, processos: new Set() };
      try { await abrirEquipe(EQUIPE.id); } catch (e) { rodada.ativa = false; return json(400, { erro: e.message }); } // lê de novo os textos da equipe, caso tenham mudado
      emitir('inicio', { pedido, demitidos: demitidos() }); json(200, { ok: true });
      (antiga ? fluxo.ajustar(pedido, antiga) : fluxo.trabalhar(pedido)).catch((e) => { console.error(e); emitir('erro', { mensagem: e.message }); }).finally(() => { rodada.ativa = false; });
      return;
    }
    if (site && u.pathname.startsWith('/api/')) {
      if (!SITES.includes(req.headers.origin)) return json(403, { erro: 'Origem recusada' });
      // Back-end de verdade: guarda os envios em um arquivo neste computador.
      const cors = { 'content-type': TIPOS['.json'] };
      const id = u.pathname.slice(5); if (req.method !== 'POST' || !/^[\dT-]{19}$/.test(id)) { res.writeHead(404, cors); return res.end('{}'); }
      let corpo = ''; for await (const c of req) { corpo += c; if (corpo.length > 2000) break; }
      const form = JSON.parse(await fs.readFile(path.join(ENTREGAS, `${id}.api.json`), 'utf8')), arq = path.join(ENTREGAS, `${id}.envios.json`);
      const responder = (c, ok, mensagem) => { res.writeHead(c, cors); res.end(JSON.stringify({ ok, mensagem })); };
      let dados; try { dados = JSON.parse(corpo); } catch { return responder(400, false, 'Envio inválido'); }
      const limpo = {};
      for (const c of form.campos) {
        const v = String(dados?.[c.nome] ?? '').trim().slice(0, Math.min(c.maximo || 120, 200));
        if (c.obrigatorio && !v) return responder(400, false, `Preencha: ${c.rotulo}`);
        if (v && c.tipo === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return responder(400, false, 'Confira o e-mail');
        if (v && c.tipo === 'numero' && !Number.isFinite(Number(v))) return responder(400, false, `Confira: ${c.rotulo}`);
        limpo[c.nome] = v;
      }
      const ja = await fs.readFile(arq, 'utf8').then(JSON.parse).catch(() => []);
      if (form.unico && ja.some((e) => e[form.unico]?.toLowerCase() === limpo[form.unico]?.toLowerCase())) return responder(200, true, form.repetido || 'Você já está na lista');
      if (ja.length >= 500) return responder(429, false, 'Lista cheia');
      await fs.writeFile(arq, JSON.stringify([...ja, { ...limpo, quando: new Date().toISOString() }], null, 2)); return responder(200, true, form.sucesso || 'Recebido');
    }
    const entrega = u.pathname.startsWith('/entregas/'), lib = u.pathname.startsWith('/lib/');
    const raiz = entrega ? ENTREGAS : lib ? path.join(PUBLICO, 'lib') : PUBLICO;
    const arq = path.join(raiz, path.basename(u.pathname === '/' ? 'index.html' : u.pathname));
    let dados = await fs.readFile(arq);
    // "?animar" liga a animação mesmo quando o Windows está com os efeitos de animação desligados. Sem ele, a página respeita o Windows.
    if (entrega && arq.endsWith('.html') && u.searchParams.has('animar')) dados = dados.toString('utf8').replace(/\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/g, '(prefers-reduced-motion: reduce) and (max-width: 1px)').replace(/\(\s*prefers-reduced-motion\s*:\s*no-preference\s*\)/g, '(min-width: 1px)');
    const cab = { 'content-type': TIPOS[path.extname(arq)] || 'application/octet-stream', 'cache-control': 'no-store' };
    // A página criada pela IA não alcança o escritório, nem a internet, nem os contatos guardados.
    if (entrega && !/\.(html|cena\.js|jpg)$/.test(arq)) return json(404, { erro: 'Não encontrado' });
    if (entrega) cab['content-security-policy'] = `default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline' 'self'; img-src data: blob:; font-src data: 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors ${ORIGENS.join(' ')}`;
    res.writeHead(200, cab); res.end(dados);
  } catch (e) { if (!res.headersSent) json(e.code === 'ENOENT' ? 404 : 500, { erro: e.code === 'ENOENT' ? 'Não encontrado' : 'Falha no servidor' }); }
};
const avisar = (e) => { console.log(e.code === 'EADDRINUSE' ? 'O escritório já está aberto.' : e.message); process.exit(1); };
// Na primeira vez, abre a equipe que já vem com um trabalho gravado e gasta pouco.
const inicial = [escolhas.equipe, 'youtube', ...pastas()].filter((id) => pastas().includes(id));
let aberta = false; for (const id of inicial) { try { await abrirEquipe(id); aberta = true; break; } catch (e) { console.log(e.message); } }
if (!aberta) { console.log('Nenhuma equipe válida na pasta "equipes".'); process.exit(1); }
http.createServer(atender(true)).on('error', avisar).listen(PORTA_SITE, '127.0.0.1');
http.createServer(atender(false)).on('error', avisar).listen(PORTA, '127.0.0.1', () => console.log(`Escritório aberto em http://localhost:${PORTA}`));
