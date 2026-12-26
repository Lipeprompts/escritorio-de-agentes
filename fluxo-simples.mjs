// O FLUXO PADRÃO: cada agente começa quando recebe o trabalho de quem está em "recebe". No fim, o revisor confere.
// Serve para qualquer equipe que entrega texto: canal no YouTube, loja, aulas, blog.
import { promises as fs } from 'node:fs';
import path from 'node:path';

const FORMATO_REVISAO = (ids) => `\n\nCOMO RESPONDER: aponte de 1 a 4 problemas que mais atrapalham, cada um em uma linha, exatamente assim:
PROBLEMA: codigo | título com até 4 palavras | o que está errado e a correção concreta
Códigos possíveis: ${ids.join(', ')}. Se estiver bom para entregar, responda só: APROVADO. Não aponte gosto pessoal nem detalhe opcional.`;

export default function ligar(ctx) {
  const { chamar, emitir, passar, ENTREGAS } = ctx;
  const time = () => {
    const todos = ctx.equipe.agentes, fora = new Set(ctx.demitidos), revisor = Object.keys(todos).find((x) => todos[x].revisor);
    // Quem recebia de alguém demitido passa a receber de quem vinha antes.
    const fontes = (x) => [...new Set((todos[x].recebe || []).flatMap((d) => (fora.has(d) ? fontes(d) : [d])))];
    return { todos, revisor, fontes, ids: Object.keys(todos).filter((x) => !fora.has(x) && x !== revisor) };
  };
  const material = (t, saidas, x) => t.fontes(x).map((d) => `\n\n${t.todos[d].nome.toUpperCase()} ENTREGOU:\n${saidas[d]}`).join('');

  async function trabalhar(pedido) {
    const t = time(), saidas = {}, prontas = {};
    const fazer = (x) => (prontas[x] ??= (async () => {
      await Promise.all(t.fontes(x).map(fazer));
      saidas[x] = await chamar(x, t.todos[x].acao || 'Trabalhando', `PEDIDO:\n${pedido}${material(t, saidas, x)}`);
      const para = t.ids.filter((o) => t.fontes(o).includes(x));
      for (const o of para.length ? para : t.revisor ? [t.revisor] : []) passar(x, o, t.todos[x].entrega || 'trabalho');
    })());
    await Promise.all(t.ids.map(fazer));
    await finalizar(pedido, t, saidas);
  }

  // O cliente pediu uma mudança: o primeiro da lista escolhe quem mexe, e só esses trabalham.
  async function ajustar(ajuste, antiga) {
    const d = JSON.parse(await fs.readFile(path.join(ENTREGAS, `${antiga}.json`), 'utf8')), t = time(), saidas = {};
    for (const x of t.ids) saidas[x] = d.saidas[x] || '(ainda não fez)';
    const escolha = await chamar(t.ids[0], 'Escolhendo quem ajusta', `Um cliente viu o trabalho pronto e pediu:\n${ajuste}\n\nQuem precisa mexer? ${t.ids.map((x) => `${x} (${t.todos[x].funcao})`).join(', ')}. Responda só com os códigos necessários, separados por vírgula.`);
    const ditos = escolha.toLowerCase().split(/[^a-z0-9-]+/), quem = t.ids.filter((x) => ditos.includes(x)); if (!quem.length) quem.push(t.ids.at(-1));
    for (const x of quem) if (x !== t.ids[0]) passar(t.ids[0], x, 'ajuste');
    await refazer(t, saidas, quem, d.pedido, 'Ajustando', () => `O CLIENTE PEDIU ESTA MUDANÇA:\n${ajuste}`);
    await finalizar(`${d.pedido}\nAjuste pedido: ${ajuste}`, t, saidas, quem);
  }

  // Refaz na ordem do trabalho: quem depende de outro que também mudou espera por ele.
  async function refazer(t, saidas, quem, pedido, acao, motivo) {
    const prontas = {};
    const depende = (x, y) => t.fontes(x).some((d) => d === y || depende(d, y));
    const fazer = (x) => (prontas[x] ??= (async () => {
      await Promise.all(quem.filter((y) => y !== x && depende(x, y)).map(fazer));
      saidas[x] = await chamar(x, acao, `PEDIDO:\n${pedido}${material(t, saidas, x)}\n\nSEU TRABALHO ATUAL:\n${saidas[x]}\n\n${motivo(x)}\n\nMude só o necessário e devolva o seu trabalho inteiro, já corrigido.`);
    })());
    await Promise.all(quem.map(fazer));
  }

  async function finalizar(pedido, t, saidas, ultimos = t.ids) {
    const nome = ctx.novoNome(), revisoes = []; let problemas = [], consertos = 0;
    while (t.revisor) {
      if (consertos || ultimos !== t.ids) for (const x of ultimos) passar(x, t.revisor, 'conserto');
      const antes = problemas.length ? `\n\nVocê já tinha apontado:\n${problemas.map((p) => `- ${p.titulo}: ${p.detalhe}`).join('\n')}\nConfira se foi resolvido. Só aponte algo novo se for grave.` : '';
      const r = await chamar(t.revisor, consertos ? 'Conferindo o conserto' : 'Conferindo tudo', `PEDIDO:\n${pedido}\n\n${t.ids.map((x) => `=== ${t.todos[x].nome} (código ${x}) ===\n${saidas[x]}`).join('\n\n')}${antes}${FORMATO_REVISAO(t.ids)}`);
      problemas = [...r.matchAll(/PROBLEMA:\s*([a-z0-9-]+)\s*\|\s*([^|\n]+)\|\s*([^\n]+)/gi)].map((m) => ({ area: m[1].toLowerCase(), titulo: m[2].replace(/[*`]/g, '').trim().slice(0, 40), detalhe: m[3].trim() })).filter((p) => t.ids.includes(p.area)).slice(0, 4);
      if (!problemas.length && !/APROVADO/i.test(r)) problemas = [{ area: t.ids.at(-1), titulo: 'Ver a revisão', detalhe: r.slice(0, 600) }];
      revisoes.push(r); emitir('revisao', { ok: !problemas.length, problemas, conserto: consertos });
      if (!problemas.length || consertos === 2) break;
      consertos++; ultimos = t.ids.filter((x) => problemas.some((p) => p.area === x));
      await refazer(t, saidas, ultimos, pedido, 'Consertando', (x) => `A REVISÃO APONTOU:\n${problemas.filter((p) => p.area === x).map((p) => `- ${p.titulo}: ${p.detalhe}`).join('\n')}`);
    }
    const partes = t.ids.filter((x) => t.todos[x].mostrar !== false).map((x) => ({ id: x, nome: t.todos[x].titulo || t.todos[x].nome, cor: t.todos[x].cor, texto: saidas[x] }));
    await fs.writeFile(path.join(ENTREGAS, `${nome}.html`), documento(pedido, partes), 'utf8');
    await fs.writeFile(path.join(ENTREGAS, `${nome}.md`), `# ${pedido}\n\n${partes.map((p) => `## ${p.nome}\n\n${p.texto}`).join('\n\n')}\n`, 'utf8');
    emitir('fim', { arquivo: `${nome}.html`, segundos: Math.round((Date.now() - ctx.rodada.inicio) / 1000), tokens: ctx.rodada.tokens, consertos, pendencias: problemas });
    await fs.writeFile(path.join(ENTREGAS, `${nome}.json`), JSON.stringify({ equipe: ctx.equipe.id, pedido, saidas, revisoes, eventos: ctx.rodada.eventos }), 'utf8');
  }
  return { trabalhar, ajustar };
}

// ---------- o documento entregue ----------
const limpo = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function paraHtml(md) {
  const linha = (s) => limpo(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  const sai = []; let lista = '', par = [];
  const fecha = () => { if (par.length) { sai.push(`<p>${par.join('<br>')}</p>`); par = []; } if (lista) { sai.push(`</${lista}>`); lista = ''; } };
  const L = md.replace(/\r/g, '').split('\n');
  for (let i = 0; i < L.length; i++) {
    const s = L[i].trim(); let m;
    if (/^\|.*\|$/.test(s) && /^\|[\s:|-]+\|$/.test((L[i + 1] || '').trim())) {
      fecha(); const cel = (x) => x.trim().slice(1, -1).split('|'); const cab = cel(s); i++; const corpo = [];
      while (/^\|.*\|$/.test((L[i + 1] || '').trim())) corpo.push(cel(L[++i]));
      sai.push(`<div class="rola"><table><tr>${cab.map((c) => `<th>${linha(c.trim())}</th>`).join('')}</tr>${corpo.map((r) => `<tr>${r.map((c) => `<td>${linha(c.trim())}</td>`).join('')}</tr>`).join('')}</table></div>`);
    } else if ((m = s.match(/^#{1,6}\s+(.+)/))) { fecha(); sai.push(`<h3>${linha(m[1])}</h3>`); }
    else if (/^([-*_])\1{2,}$/.test(s)) { fecha(); sai.push('<hr>'); }
    else if ((m = s.match(/^(?:[-*•]|(\d+)[.)])\s+(.+)/))) { const tipo = m[1] ? 'ol' : 'ul'; if (lista !== tipo) { fecha(); lista = tipo; sai.push(m[1] ? `<ol start="${m[1]}">` : '<ul>'); } sai.push(`<li>${linha(m[2])}</li>`); }
    else if (s.startsWith('>')) { fecha(); sai.push(`<blockquote>${linha(s.replace(/^>\s?/, ''))}</blockquote>`); }
    else if (!s) fecha(); else { if (lista) fecha(); par.push(linha(s)); }
  }
  fecha(); return sai.join('\n');
}
function documento(pedido, partes) {
  return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${limpo(pedido.slice(0, 60))}</title>
<style>@font-face{font-family:Jakarta;src:url(/lib/jakarta.ttf);font-weight:200 800}*{box-sizing:border-box;margin:0}body{font:500 17px/1.6 Jakarta,sans-serif;color:#17131a;background:#fff;display:grid;grid-template-columns:240px minmax(0,1fr)}
nav{position:sticky;top:0;height:100vh;padding:28px 18px;background:#0e1428;display:flex;flex-direction:column;gap:4px;overflow:auto}nav a{color:#fff;text-decoration:none;font-weight:700;font-size:15px;padding:10px 12px;border-radius:9px;border-left:5px solid var(--c)}nav a:hover{background:#25305a}
main{padding:44px min(6vw,80px) 120px;max-width:1000px}h1{font-size:clamp(25px,3.4vw,40px);line-height:1.15;letter-spacing:-.03em;margin-bottom:40px;text-wrap:balance}
section{padding:26px 0 40px;border-top:5px solid var(--c)}section>header{display:flex;justify-content:space-between;align-items:center;gap:16px;margin-bottom:18px}h2{font-size:26px;letter-spacing:-.02em}h3{font-size:19px;margin:26px 0 8px}p,ul,ol,blockquote,.rola{margin:0 0 14px}ul,ol{padding-left:24px}li{margin:5px 0}blockquote{padding:12px 18px;background:#f3f4f8;border-radius:9px}hr{border:0;border-top:1px solid #d9dce6;margin:24px 0}code{background:#eef0f6;padding:1px 6px;border-radius:5px;font-size:.92em}.rola{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:15.5px}th,td{text-align:left;vertical-align:top;padding:10px 12px;border-bottom:1px solid #d9dce6}
button{font:700 14px Jakarta,sans-serif;min-height:44px;padding:0 16px;border:0;border-radius:9px;background:#17131a;color:#fff;cursor:pointer}:focus-visible{outline:3px solid #E11D2A;outline-offset:2px}
@media(max-width:760px){body{display:block}nav{position:static;height:auto;flex-direction:row;padding:10px}nav a{white-space:nowrap}main{padding:28px 20px 80px}}</style></head>
<body><nav aria-label="Partes">${partes.map((p) => `<a style="--c:${limpo(p.cor)}" href="#${p.id}">${limpo(p.nome)}</a>`).join('')}</nav><main><h1>${limpo(pedido)}</h1>
${partes.map((p) => `<section id="${p.id}" style="--c:${limpo(p.cor)}"><header><h2>${limpo(p.nome)}</h2><button type="button">Copiar</button></header><div class="texto">${paraHtml(p.texto)}</div></section>`).join('\n')}</main>
<script>document.querySelectorAll('section button').forEach(function(b){b.onclick=function(){var d=b.closest('section').querySelector('.texto');function ok(){b.textContent='Copiado';setTimeout(function(){b.textContent='Copiar'},1600)}function outro(){var s=getSelection(),r=document.createRange();r.selectNodeContents(d);s.removeAllRanges();s.addRange(r);document.execCommand('copy')?ok():b.textContent='Selecionado: Ctrl+C';}
navigator.clipboard?navigator.clipboard.writeText(d.innerText).then(ok,outro):outro()}})</script></body></html>`;
}
