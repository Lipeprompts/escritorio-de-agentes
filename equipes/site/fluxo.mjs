// Como a equipe de sites passa o trabalho de um para o outro. O motor chama trabalhar(pedido) e ajustar(pedido, entrega anterior).
import { promises as fs } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { CONSERTO_POR_TRECHOS, TROCAS, ASSUME_UX, ASSUME_BACKEND } from './equipe.mjs';
import { fotografar, TELAS, TELAS_MOVEIS } from './fotografar.mjs';

let ctx, chamar, emitir, passar, ENTREGAS, PORTA_SITE;
export default function ligar(c) { ctx = c; ({ chamar, emitir, passar, ENTREGAS, PORTA_SITE } = c); return { trabalhar, ajustar }; }

function soHtml(texto) {
  const i = texto.search(/<!doctype html/i), f = texto.toLowerCase().lastIndexOf('</html>');
  if (i < 0 || f < 0) throw new Error('frontend: a página veio incompleta');
  return texto.slice(i, f + 7);
}

// Confere se o JavaScript da página pelo menos compila, antes de a Revisão olhar.
function soModulo(texto) {
  const c = texto.replace(/^\s*```\w*\n/, '').replace(/\n```\s*$/, '').trim();
  if (!/export\s+function\s+criarCena/.test(c)) throw new Error('animação: a cena veio incompleta');
  return c;
}
function soFormulario(texto) {
  const j = JSON.parse(texto.slice(texto.indexOf('{'), texto.lastIndexOf('}') + 1));
  j.campos = j.campos.slice(0, 3).filter((c) => /^[a-z_]{1,20}$/i.test(c.nome) && ['email', 'texto', 'numero'].includes(c.tipo));
  if (!j.campos.length) throw new Error('back-end: o formulário veio sem campos');
  return j;
}
function testar(html) {
  const falhas = [];
  for (const m of html.matchAll(/<script(?![^>]*type=["'](?:module|application|importmap))[^>]*>([\s\S]*?)<\/script>/gi)) {
    try { new vm.Script(m[1]); } catch (e) { falhas.push(e.message); }
  }
  if (/(?:src|href)=["']https?:/i.test(html)) falhas.push('a página usa arquivo ou link externo');
  if (!html.includes('__API__')) falhas.push('o formulário ligado ao servidor sumiu da página: coloque de volta');
  if (!html.includes('__CENA__')) falhas.push('a cena 3D sumiu da página: coloque de volta');
  if (!/<title>[^<]{10,}<\/title>/i.test(html) || !/<meta[^>]+name=["']description["']/i.test(html)) falhas.push('SEO: falta o título da aba ou a descrição');
  if ((html.match(/<h1[\s>]/gi) || []).length !== 1) falhas.push('SEO: a página precisa ter exatamente um h1');
  return falhas.length ? `FALHOU: ${falhas.join('; ')}` : 'PASSOU: o código compila e não usa arquivos externos';
}
// Aplica as trocas do Mobile. Só vale trecho que existe uma única vez, para nunca estragar o resto.
function trocar(texto, partes) {
  const falhas = []; let feitas = 0;
  for (const m of texto.replace(/\r/g, '').matchAll(/<<<(PAGINA|3D)\n([\s\S]*?)\n===\n([\s\S]*?)\n?>>>/g)) {
    const onde = m[1] === '3D' ? 'cena' : 'html';
    if (partes[onde].split(m[2]).length !== 2) { falhas.push(m[2]); continue; }
    partes[onde] = partes[onde].replace(m[2], () => m[3]); feitas++;
  }
  return { feitas, falhas };
}
// Pede trocas de trechos a um agente. O que não encaixar, ele refaz uma vez.
async function pedirTrocas(id, acao, mensagem, partes, fotos, codigo) {
  const res = trocar(await chamar(id, acao, `${mensagem}${codigo(partes)}`, fotos), partes);
  if (res.falhas.length) trocar(await chamar(id, 'Acertando os trechos', `${id === 'mobile' ? '' : `${TROCAS(id === 'animacao' ? '3D' : 'PAGINA')}\n\n`}Estes trechos não foram achados, ou aparecem mais de uma vez. Refaça só estas trocas, copiando o trecho atual exatamente:\n${res.falhas.join('\n---\n')}${codigo(partes)}`), partes);
  return partes;
}
// Animação 3D e Front-end mexem no que já existe: por trechos ou reescrevendo tudo, conforme equipe.mjs.
async function mexer(id, acao, mensagem, { html, cena }, fotos) {
  const e3d = id === 'animacao', codigo = (p) => (e3d ? `\n\nMÓDULO:\n${p.cena}` : `\n\nPÁGINA:\n${p.html}`);
  if (!CONSERTO_POR_TRECHOS) { const r = await chamar(id, acao, `${mensagem} Devolva o código inteiro.${codigo({ html, cena })}`, fotos); return e3d ? soModulo(r) : soHtml(r); }
  const p = await pedirTrocas(id, acao, `${mensagem}\n\n${TROCAS(e3d ? '3D' : 'PAGINA')}`, { html, cena }, fotos, codigo);
  return e3d ? soModulo(p.cena) : testar(p.html) === testar(html) || /^PASSOU/.test(testar(p.html)) ? p.html : html;
}
function lerRevisao(texto) {
  const lista = [...texto.matchAll(/PROBLEMA:\s*(3D|P[ÁA]GINA|MOBILE)\s*\|\s*([^|\n]+)\|\s*([^\n]+)/gi)].slice(0, 4).map((m) => ({ area: /3D|MOBILE/i.test(m[1]) ? m[1].toUpperCase() : 'PAGINA', titulo: m[2].replace(/[*`]/g, '').trim().slice(0, 40), detalhe: m[3].trim() }));
  if (lista.length) return lista;
  return /APROVADO/i.test(texto) ? [] : [{ area: 'PAGINA', titulo: 'Ver a revisão', detalhe: texto.slice(0, 600) }];
}

async function trabalhar(pedido) {
  const briefing = await chamar('lider', 'Dividindo o trabalho', `PEDIDO DO CLIENTE:\n${pedido}`);
  const base = `PEDIDO:\n${pedido}\n\nBRIEFING:\n${briefing}`;
  const semUx = ctx.demitidos.includes('ux'), semBack = ctx.demitidos.includes('backend');
  if (semUx || semBack) return trabalharEnxuto(pedido, briefing, base, semUx, semBack);
  passar('lider', 'ux', 'briefing'); passar('lider', 'designer', 'briefing');
  const [[ux, textos], design] = await Promise.all([
    chamar('ux', 'Planejando a experiência', base).then(async (r) => {
      passar('ux', 'redator', 'estrutura');
      const x = await chamar('redator', 'Escrevendo os textos', `${base}\n\nESTRUTURA DE UX:\n${r}`);
      passar('redator', 'frontend', 'textos'); return [r, x];
    }),
    chamar('designer', 'Criando o visual', base).then((r) => { passar('designer', 'animacao', 'design'); return r; }),
  ]);
  const arte = `\n\nDIREÇÃO DE ARTE:\n${design}`, plano = `\n\nESTRUTURA DE UX:\n${ux}`;
  const [cena0, form] = await Promise.all([
    chamar('animacao', 'Modelando em 3D', base + plano + arte).then((r) => { passar('animacao', 'frontend', 'cena 3D'); return soModulo(r); }),
    chamar('backend', 'Preparando o servidor', base + plano).then((r) => { passar('backend', 'frontend', 'servidor'); return soFormulario(r); }),
  ]);
  const material = `${base}${plano}\n\nTEXTOS:\n${textos}${arte}\n\nFORMULÁRIO DO BACK-END:\n${JSON.stringify(form)}`;
  const html = soHtml(await chamar('frontend', 'Construindo a página', material));
  await finalizar({ pedido, briefing, ux, textos, design, form, html, cena: cena0 });
}

// A mesma entrega depois das demissões: o Design assume o UX, e o Front-end assume o Back-end.
async function trabalharEnxuto(pedido, briefing, base, semUx, semBack) {
  passar('lider', 'designer', 'briefing'); if (!semUx) passar('lider', 'ux', 'briefing');
  const [ux, design] = await Promise.all([
    semUx ? 'Está dentro da direção de arte.' : chamar('ux', 'Planejando a experiência', base).then((r) => { passar('ux', 'redator', 'estrutura'); return r; }),
    chamar('designer', semUx ? 'Planejando e desenhando' : 'Criando o visual', semUx ? `${base}\n\n${ASSUME_UX}` : base).then((r) => { passar('designer', 'animacao', 'design'); if (semUx) passar('designer', 'redator', 'estrutura'); return r; }),
  ]);
  const arte = `\n\nDIREÇÃO DE ARTE:\n${design}`, plano = semUx ? '' : `\n\nESTRUTURA DE UX:\n${ux}`;
  const [textos, cena, form0] = await Promise.all([
    chamar('redator', 'Escrevendo os textos', `${base}${plano || arte}`).then((r) => { passar('redator', 'frontend', 'textos'); return r; }),
    chamar('animacao', 'Modelando em 3D', base + plano + arte).then((r) => { passar('animacao', 'frontend', 'cena 3D'); return soModulo(r); }),
    semBack ? null : chamar('backend', 'Preparando o servidor', base + (plano || arte)).then((r) => { passar('backend', 'frontend', 'servidor'); return soFormulario(r); }),
  ]);
  const bruto = await chamar('frontend', 'Construindo a página', `${base}${plano}\n\nTEXTOS:\n${textos}${arte}\n\n${semBack ? ASSUME_BACKEND : `FORMULÁRIO DO BACK-END:\n${JSON.stringify(form0)}`}`);
  let form = form0;
  if (semBack) { const m = bruto.match(/<!--\s*FORMULARIO\s*(\{[\s\S]*?\})\s*-->/); if (!m) throw new Error('frontend: o formulário não veio definido'); form = soFormulario(m[1]); }
  await finalizar({ pedido, briefing, ux, textos, design, form, html: soHtml(bruto), cena });
}

// O cliente viu a página pronta e pediu uma mudança: Animação 3D e Front-end mexem, e a Revisão confere.
async function ajustar(ajuste, antiga) {
  const d = JSON.parse(await fs.readFile(path.join(ENTREGAS, `${antiga}.json`), 'utf8'));
  const ler = (f) => fs.readFile(path.join(ENTREGAS, `${antiga}.${f}`), 'utf8');
  const [html, cena, form] = [(await ler('html')).replaceAll(`/entregas/${antiga}.cena.js`, '__CENA__').replaceAll(`/api/${antiga}`, '__API__'), await ler('cena.js'), JSON.parse(await ler('api.json'))];
  // O Líder escolhe quem precisa mexer. O que não precisa mudar não gasta nada.
  const escolha = await chamar('lider', 'Escolhendo quem ajusta', `Um cliente viu a página pronta e pediu este ajuste:\n${ajuste}\n\nQuem precisa trabalhar? mobile (celular, tablet, janela estreita), animacao (objeto 3D, luz, movimento), frontend (página, textos, botões). Responda só com os nomes necessários, separados por vírgula, sem briefing.`);
  const quem = ['mobile', 'animacao', 'frontend'].filter((n) => escolha.toLowerCase().includes(n)); if (!quem.length) quem.push('frontend');
  for (const n of quem) passar('lider', n, 'ajuste');
  const arte = `\n\nDIREÇÃO DE ARTE:\n${d.design}`, base = `O cliente viu a página e pediu:\n${ajuste}\n\nFaça a sua parte, sem estragar o que já funciona, com a outra parte sendo feita por um colega ao mesmo tempo.`;
  let fotos = []; if (quem.some((n) => n !== 'mobile')) try { fotos = (await fotografar(`http://localhost:${PORTA_SITE}/entregas/${antiga}.html?animar`)).fotos; } catch {}
  const [c, h] = await Promise.all([
    !quem.includes('animacao') ? cena : mexer('animacao', 'Ajustando o 3D', `${base}${arte}`, { html, cena }, fotos).then((r) => { passar('animacao', 'frontend', 'cena 3D'); return r; }),
    !quem.includes('frontend') ? html : mexer('frontend', 'Ajustando a página', `${base}${arte}\n\nFORMULÁRIO QUE PRECISA ESTAR NA PÁGINA, enviado para '__API__':\n${JSON.stringify(form)}`, { html, cena }, fotos),
  ]);
  await finalizar({ ...d, pedido: `${d.pedido}\nAjuste pedido: ${ajuste}`, form, html: h, cena: c, paraMobile: quem.includes('mobile') ? ajuste : '' });
}

async function finalizar({ pedido, briefing, ux, textos, design, form, html, cena, paraMobile = '' }) {
  const arte = `\n\nDIREÇÃO DE ARTE:\n${design}`;
  const nome = ctx.novoNome();
  // Revisa vendo a página pronta, conserta e revisa de novo. No máximo 2 consertos.
  let problemas = [], consertos = 0; const revisoes = [];
  const link = `http://localhost:${PORTA_SITE}/entregas/${nome}.html?animar`;
  const gravar = async () => {
    await fs.writeFile(path.join(ENTREGAS, `${nome}.html`), html.replaceAll('__CENA__', `/entregas/${nome}.cena.js`).replaceAll('__API__', `/api/${nome}`), 'utf8');
    await fs.writeFile(path.join(ENTREGAS, `${nome}.cena.js`), cena, 'utf8');
    await fs.writeFile(path.join(ENTREGAS, `${nome}.api.json`), JSON.stringify(form), 'utf8');
  };
  // O Mobile vê a página em cinco telas e troca só os trechos necessários.
  const adaptar = async (acao, pontos) => {
    await gravar(); emitir('fotografando', { agente: 'mobile', texto: 'Abrindo a página em cinco telas: celular pequeno, comum e deitado, tablet e janela quadrada…' });
    let r; try { r = await Promise.all([TELAS_MOVEIS.slice(0, 3), TELAS_MOVEIS.slice(3)].map((telas) => fotografar(link, { telas }))); }
    catch (e) { console.log(`Mobile ficou sem fotos: ${e.message}`); return; } // sem fotos não há o que ajustar, e o trabalho segue
    const avisos = r.flatMap((x) => [...x.avisos, ...x.erros]), partes = { html, cena };
    const base = `${pontos}\n\nTESTE: ${avisos.join('; ') || 'sem erros'}`, codigo = () => `\n\nPÁGINA:\n${partes.html}\n\nMÓDULO 3D:\n${partes.cena}`;
    await pedirTrocas('mobile', acao, base, partes, r.flatMap((x) => x.fotos), codigo);
    if (testar(partes.html) === testar(html) || /^PASSOU/.test(testar(partes.html))) ({ html, cena } = partes);
  };
  passar('frontend', 'mobile', 'página');
  await adaptar(paraMobile ? 'Ajustando no celular' : 'Adaptando ao celular', paraMobile ? `O cliente pediu:\n${paraMobile}` : 'Adapte a página nova às telas pequenas.');
  let ultimo = 'mobile';
  for (;;) {
    passar(ultimo, 'revisor', 'página'); await gravar();
    emitir('fotografando', { agente: 'revisor', texto: 'Abrindo a página no computador e no celular para ver como ficou…' });
    let teste = testar(html), fotos = [];
    try {
      const rs = await Promise.all([TELAS, [TELAS_MOVEIS[0], TELAS_MOVEIS[2], TELAS_MOVEIS[4]].map((t) => [...t.slice(0, 3), 4])].map((telas) => fotografar(link, { telas }))); const r = { erros: [...new Set(rs.flatMap((x) => x.erros))], avisos: rs.flatMap((x) => x.avisos) }; fotos = rs.flatMap((x) => x.fotos);
      const falhas = [...r.erros.map((e) => `erro no navegador: ${e}`), ...r.avisos];
      if (falhas.length) teste = `FALHOU: ${teste.replace(/^PASSOU.*/, '')} ${falhas.join('; ')}`;
      await fs.writeFile(path.join(ENTREGAS, `${nome}.jpg`), Buffer.from(fotos[0].dados, 'base64'));
    } catch (e) { teste += `. Não foi possível fotografar: ${e.message}`; }
    const antes = problemas.length ? `\n\nVocê já tinha apontado:\n${problemas.map((p) => `- ${p.titulo}: ${p.detalhe}`).join('\n')}\nConfira nas fotos novas se foi resolvido. Só aponte algo novo se for grave.` : '';
    const revisao = await chamar('revisor', consertos ? 'Conferindo o conserto' : 'Examinando a página', `PEDIDO:\n${pedido}\n\nTEXTOS APROVADOS:\n${textos}\n\nTAMBÉM APROVADO, do back-end (precisa aparecer na página):\n${JSON.stringify(form)}\n\nTESTE AUTOMÁTICO: ${teste}${antes}`, fotos);
    problemas = lerRevisao(revisao);
    if (/sumiu da página/.test(teste) && !problemas.some((p) => /formul|cena/i.test(p.titulo + p.detalhe))) problemas.push({ area: 'PAGINA', titulo: 'Parte da página sumiu', detalhe: teste });
    if (teste.startsWith('FALHOU') && !problemas.length) problemas = [{ area: 'PAGINA', titulo: 'Erro no teste', detalhe: teste }];
    revisoes.push({ teste, revisao });
    emitir('revisao', { ok: !problemas.length, problemas, conserto: consertos });
    if (!problemas.length || consertos === 2) break;
    consertos++;
    const de3d = problemas.filter((p) => p.area === '3D'), daPagina = problemas.filter((p) => p.area === 'PAGINA'), doMobile = problemas.filter((p) => p.area === 'MOBILE');
    const lista = (l) => l.map((p) => `- ${p.titulo}: ${p.detalhe}`).join('\n');
    const pedir = 'Corrija conforme a revisão, sem estragar o que já funciona. Se faltar um dado real, retire o trecho em vez de inventar.';
    [cena, html] = await Promise.all([
      de3d.length ? mexer('animacao', 'Refinando o 3D', `${pedir}${arte}\n\nTESTE: ${teste}\n\nREVISÃO:\n${lista(de3d)}`, { html, cena }, fotos.filter((f) => f.nome.startsWith('comp'))) : cena,
      daPagina.length ? mexer('frontend', 'Consertando a página', `${pedir}${arte}\n\nTESTE: ${teste}\n\nREVISÃO:\n${lista(daPagina)}\n\nFORMULÁRIO QUE NÃO PODE SAIR DA PÁGINA:\n${JSON.stringify(form)}`, { html, cena }, fotos) : html,
    ]);
    ultimo = daPagina.length ? 'frontend' : 'animacao';
    if (doMobile.length) { await adaptar('Consertando no celular', `A Revisão apontou:\n${lista(doMobile)}`); ultimo = 'mobile'; }
  }
  passar(ultimo, 'lider', 'página final');
  emitir('fim', { arquivo: `${nome}.html`, segundos: Math.round((Date.now() - ctx.rodada.inicio) / 1000), tokens: ctx.rodada.tokens, consertos, pendencias: problemas });
  await fs.writeFile(path.join(ENTREGAS, `${nome}.json`), JSON.stringify({ equipe: 'site', pedido, briefing, ux, textos, design, revisoes, eventos: ctx.rodada.eventos }), 'utf8');
}
