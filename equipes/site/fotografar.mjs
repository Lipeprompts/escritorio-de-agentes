// Abre a página em um navegador invisível, tira fotos e anota erros. Usa o Chrome ou o Edge já instalado.
import { spawn } from 'node:child_process';
import { existsSync, promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const NAVEGADORES = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'];
// nome, largura, altura, máximo de fotos
export const TELAS = [['computador', 1366, 768, 8], ['celular', 390, 844, 6]];
export const TELAS_MOVEIS = [['celular pequeno', 360, 640, 5], ['celular', 390, 844, 5], ['celular deitado', 844, 390, 5], ['tablet', 768, 1024, 5], ['janela quadrada', 780, 695, 5]];
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

// Em computador lento ou ocupado, a foto pode falhar: tenta até 3 vezes, com uma pausa maior a cada vez.
export async function fotografar(url, opcoes) {
  for (let i = 1; ; i++) try { return await tentar(url, opcoes); } catch (e) { if (i === 3) throw e; await dormir(4000 * i); }
}
async function tentar(url, { telas = TELAS } = {}) {
  const exe = NAVEGADORES.find(existsSync);
  if (!exe) throw new Error('Não achei o Chrome nem o Edge');
  const perfil = await fs.mkdtemp(path.join(os.tmpdir(), 'escritorio-foto-'));
  const p = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${perfil}`, '--no-first-run', '--mute-audio', '--hide-scrollbars', '--enable-unsafe-swiftshader', 'about:blank'], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
  let ws;
  try {
    const ponta = await new Promise((ok, falha) => {
      let s = ''; const lim = setTimeout(() => falha(new Error('O navegador não abriu')), 20000);
      p.on('error', falha);
      p.stderr.on('data', (d) => { s += d; const m = s.match(/ws:\/\/[^\s]+/); if (m) { clearTimeout(lim); ok(m[0]); } });
    });
    const abas = await (await fetch(`http://${new URL(ponta).host}/json`)).json();
    ws = new WebSocket(abas.find((a) => a.type === 'page').webSocketDebuggerUrl);
    await new Promise((ok, falha) => { ws.onopen = ok; ws.onerror = () => falha(new Error('Sem conexão com o navegador')); });
    let n = 0; const espera = new Map(), erros = [];
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.id) { const e = espera.get(d.id); espera.delete(d.id); d.error ? e?.[1](new Error(d.error.message)) : e?.[0](d.result); }
      else if (d.method === 'Runtime.exceptionThrown') erros.push(d.params.exceptionDetails.exception?.description?.split('\n').slice(0, 2).join(' ') || d.params.exceptionDetails.text);
      else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') erros.push(d.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 300));
      else if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') erros.push(d.params.entry.text.slice(0, 300));
    };
    const cdp = (method, params = {}) => new Promise((ok, falha) => {
      const id = ++n; const lim = setTimeout(() => { if (espera.delete(id)) falha(new Error(`O navegador demorou em ${method}`)); }, 45000);
      espera.set(id, [(r) => { clearTimeout(lim); ok(r); }, (e) => { clearTimeout(lim); falha(e); }]); ws.send(JSON.stringify({ id, method, params }));
    });
    const js = async (expression) => (await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value;
    for (const d of ['Page', 'Runtime', 'Log']) await cdp(`${d}.enable`);
    const fotos = [], avisos = [];
    for (const [nome, width, height, qtd] of telas) {
      await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: /celular|tablet/.test(nome) });
      await cdp('Page.navigate', { url }); await dormir(4500);
      const m = await js('({alto: document.documentElement.scrollHeight, largo: document.documentElement.scrollWidth, texto: document.body.innerText.length})');
      if (m.largo > width + 2) avisos.push(`${nome}: a página passa ${m.largo - width}px da largura da tela`);
      const alturaTitulo = await js(`(() => { const h = document.querySelector('h1'); return h ? h.getBoundingClientRect().top / innerHeight : 0; })()`);
      if (alturaTitulo > .45) avisos.push(`${nome}: composição proibida, o título da abertura começa na metade de baixo da tela`);
      if (m.texto < 20) avisos.push(`${nome}: a página quase não tem texto visível`);
      const fim = Math.max(0, m.alto - height);
      // Uma foto por seção, com ela centralizada como a pessoa vê. Seção muito alta ganha três.
      let pontos = await js(`(() => { const l = [...document.querySelectorAll('section, main > footer, body > footer')].filter((e) => !e.parentElement.closest('section') && e.offsetHeight > 150); const r = []; for (const e of l) { const y = e.getBoundingClientRect().top + scrollY, h = e.offsetHeight; if (h > innerHeight * 1.6) r.push(y, y + (h - innerHeight) / 2, y + h - innerHeight); else r.push(y + (h - innerHeight) / 2); } return r; })()`);
      pontos = [...new Set((pontos.length ? pontos : Array.from({ length: qtd }, (_, i) => fim * i / (qtd - 1))).map((y) => Math.round(Math.max(0, Math.min(fim, y)))))].sort((a, b) => a - b).filter((y, i, l) => !i || y - l[i - 1] > height * .3);
      if (pontos[0] > 40) pontos.unshift(0);
      while (pontos.length > qtd) pontos.splice(Math.floor(pontos.length / 2), 1);
      for (const [i, y] of pontos.entries()) {
        await js(`window.scrollTo({top:${y},behavior:'instant'})`); await dormir(i ? 1500 : 300);
        const f = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 72 });
        fotos.push({ nome: `${nome}, parte ${i + 1} de ${pontos.length}`, dados: f.data });
      }
    }
    return { fotos, avisos, erros: [...new Set(erros)].slice(0, 6) };
  } finally {
    try { ws?.close(); } catch {}
    p.kill(); await dormir(400);
    await fs.rm(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
  }
}
