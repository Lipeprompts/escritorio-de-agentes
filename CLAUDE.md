# Escritório de agentes

Motor local (Node, sem dependências) que mostra uma equipe de agentes em um escritório 3D. Quem usa costuma ser iniciante: responda em português simples e faça você mesmo as mudanças nos arquivos.

## Criar uma equipe nova

Só crie arquivos em `equipes/<nome>/`. **Não mexa no motor** (`servidor.mjs`, `fluxo-simples.mjs`, `publico/`) para isso.

1. Leia `equipes/youtube/equipe.mjs` inteiro: ele é o modelo, e o começo explica cada campo.
2. Crie `equipes/<nome>/equipe.mjs`. O nome da pasta só tem letras minúsculas sem acento, números e traço.
3. Confira a equipe com o comando `node conferir-equipe.mjs <nome>`.
4. Diga à pessoa para recarregar a página e escolher a equipe na lista.

Regras de uma boa equipe:

- De 3 a 7 agentes; o máximo é 9. Cada um entrega algo que ninguém mais entrega. Se dois fazem quase a mesma coisa, junte.
- O primeiro transforma o pedido em plano, e os outros recebem dele, direta ou indiretamente.
- `recebe` diz quem precisa terminar antes. Quem não depende um do outro trabalha ao mesmo tempo. Nunca forme um círculo.
- Só um agente com `revisor: true`. Nas instruções dele, diga o que reprova. O formato da resposta o motor acrescenta sozinho.
- Em `instrucoes`: quem é, o que entrega, tamanho máximo, o que evitar, e a ordem de nunca inventar dados.
- Use `sonnet`. Deixe `opus` só para o agente mais difícil, porque gasta mais do plano.
- `pesquisa: true` só em quem precisa buscar na internet.
- Os agentes só entregam texto. Não prometa que eles publicam, gravam, editam vídeo ou mandam mensagem.
- Varie `cor` e `aparencia` para a pessoa reconhecer cada um.

## Outras mudanças comuns

- Nome na parede: `publico/letreiro.js`.
- Jeito de trabalhar de um agente: o texto `instrucoes` dele.
- A equipe `site` tem fluxo próprio (`fluxo.mjs`). Não acrescente agentes nela sem mudar esse arquivo.

## Abrir

`node servidor.mjs` e http://localhost:4171. Os trabalhos usam o plano do Claude da pessoa: não comece um trabalho sem ela pedir.
