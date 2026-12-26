// Lê a equipe, completa o que falta e explica os erros em português.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const EQUIPES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'equipes');
const MESAS = ['lider', 'ux', 'designer', 'redator', 'animacao', 'frontend', 'backend', 'mobile', 'revisor'];
const CORES = ['#E11D2A', '#e0559a', '#e88b1a', '#2f6fde', '#17a2b8', '#2e9e62', '#c9a227', '#5fbf3a', '#7a4fcf'];

export async function lerEquipe(id) {
  const url = pathToFileURL(path.join(EQUIPES, id, 'equipe.mjs')).href;
  const e = (await import(`${url}?v=${Date.now()}`)).default, ids = Object.keys(e?.agentes || {}), erro = (m) => { throw new Error(`Equipe "${id}": ${m}`); };
  if (!ids.length) erro('não tem agentes');
  if (ids.length > MESAS.length) erro(`tem ${ids.length} agentes, e a sala só tem ${MESAS.length} mesas`);
  const livres = MESAS.filter((m) => !ids.some((x) => e.agentes[x].mesa === m)), usadas = new Set();
  for (const [i, x] of ids.entries()) {
    const a = e.agentes[x];
    if (!/^[a-z0-9-]{1,20}$/.test(x)) erro(`o código "${x}" só pode ter letras minúsculas sem acento, números e traço`);
    if (!a.instrucoes) erro(`"${x}" está sem instruções`);
    if (!/^[a-z0-9.-]{1,40}$/.test(a.modelo ??= 'sonnet')) erro(`"${x}" tem um modelo inválido`);
    a.nome ??= x; a.funcao ??= ''; a.cor ??= CORES[i]; a.tela ??= a.revisor ? 'lista' : 'texto'; a.aparencia ??= { roupa: a.cor, calca: '#2b2f3d', pele: ['#c98a63', '#7a4a33', '#f0c3a0', '#8a5a3f'][i % 4], cabelo: '#2b1a17' };
    a.mesa ??= (a.revisor && livres.includes('revisor')) ? livres.splice(livres.indexOf('revisor'), 1)[0] : livres.shift();
    if (!MESAS.includes(a.mesa) || usadas.has(a.mesa)) erro(`a mesa de "${x}" não existe ou está repetida`); usadas.add(a.mesa);
    for (const d of a.recebe || []) if (!e.agentes[d]) erro(`"${x}" recebe de "${d}", que não existe`);
  }
  if (ids.filter((x) => e.agentes[x].revisor).length > 1) erro('só pode ter um revisor');
  // Ninguém pode esperar por si mesmo, nem em círculo.
  const visto = {}; const anda = (x, trilha) => { if (trilha.includes(x)) erro(`${[...trilha, x].join(' → ')} é um círculo: ninguém começaria`); if (visto[x]) return; for (const d of e.agentes[x].recebe || []) anda(d, [...trilha, x]); visto[x] = 1; }; ids.forEach((x) => anda(x, []));
  return { ...e, id, nome: e.nome || id };
}
