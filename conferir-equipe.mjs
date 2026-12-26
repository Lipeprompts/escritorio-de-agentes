// Confere se uma equipe está certa, sem gastar nada. Uso: node conferir-equipe.mjs youtube
import { existsSync } from 'node:fs';
import path from 'node:path';
import { lerEquipe, EQUIPES } from './ler-equipe.mjs';
const id = process.argv[2];
if (!id) { console.log('Diga o nome da pasta. Exemplo: node conferir-equipe.mjs youtube'); process.exit(1); }
try {
  const e = await lerEquipe(id), proprio = existsSync(path.join(EQUIPES, id, 'fluxo.mjs'));
  console.log(`Equipe certa: ${e.nome}, com ${Object.keys(e.agentes).length} agentes.`);
  for (const [x, a] of Object.entries(e.agentes)) console.log(`- ${a.nome} (${x}): ${proprio ? a.funcao : a.revisor ? 'confere tudo no final' : a.recebe?.length ? `recebe de ${a.recebe.join(', ')}` : 'começa logo'}`);
} catch (e) { console.log(e.code === 'ERR_MODULE_NOT_FOUND' ? `Não achei equipes/${id}/equipe.mjs` : e.message); process.exit(1); }
