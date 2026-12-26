# Escritório 3D de agentes de IA

Um escritório em 3D onde agentes de IA recebem um pedido, passam o trabalho de mesa em mesa e entregam pronto. Você acompanha tudo ao vivo: quem está escrevendo, quem está esperando e quando a Revisão acha um erro.

**O escritório é o motor. A equipe é sua.** Pode ser de canal no YouTube, de loja, de sites ou do que você precisar.

![O escritório trabalhando: os agentes passam o trabalho de mesa em mesa, a Revisão acha um erro, o erro é corrigido e o trabalho é aprovado](fotos/escritorio.gif)

*Gravação acelerada de um trabalho real da equipe de YouTube.*

Feito no canal **[Lipe Prompts](https://www.youtube.com/@lipeprompts)**, com tutoriais de IA em português. Os vídeos ficam lá: [youtube.com/@lipeprompts](https://www.youtube.com/@lipeprompts).

## O que você precisa

| | Preço |
|---|---|
| Este escritório | Grátis |
| [Node](https://nodejs.org), versão LTS | Grátis |
| [Claude Code](https://claude.com/product/claude-code) | O programa é grátis, mas precisa de um **plano pago** do Claude, como o Pro |
| Google Chrome ou Microsoft Edge, só para a equipe de sites | Grátis |

## Como instalar

**1. Baixe o escritório.** No alto desta página, clique em **Code** e depois em **Download ZIP**. Extraia a pasta: não abra de dentro do zip.

**2. Instale o [Node](https://nodejs.org)**, versão LTS, avançando até o fim.

**3. Instale o Claude Code.**

No Windows, abra o PowerShell, cole e aperte Enter:

```powershell
irm https://claude.ai/install.ps1 | iex
```

No Mac ou no Linux, abra o Terminal, cole e aperte Enter:

```bash
curl -fsSL https://claude.ai/install.sh | bash
```

**4. Entre na sua conta.** Feche a janela, abra outra e digite:

```
claude auth login
```

**5. Abra o escritório.**

- **Windows:** dois cliques em `Abrir escritorio (Windows).bat`. O Windows pode avisar que não conhece o arquivo. Ele é só texto: dá para ler no Bloco de Notas antes.
- **Mac e Linux:** no Terminal, dentro da pasta, digite `bash abrir.sh`.

Ele abre no navegador, em http://localhost:4171. Se faltar alguma coisa, ele avisa.

## Teste sem gastar nada

Clique em **Repetir**. O escritório mostra de novo um trabalho que já foi feito, sem usar a sua conta. Para ir mais rápido, clique em **Acelerar**.

## Crie a sua equipe

**O jeito fácil:** abra o PowerShell ou o Terminal dentro da pasta, digite `claude` e peça. Por exemplo:

> Crie uma equipe para a minha loja de bolos: atendimento, cardápio, fotos, posts e revisão.

O arquivo [CLAUDE.md](CLAUDE.md) já explica ao Claude como fazer. Depois, recarregue o escritório e escolha a equipe nova na lista.

**O jeito manual:** copie a pasta `equipes/youtube`, mude o nome dela e edite o arquivo [equipe.mjs](equipes/youtube/equipe.mjs). Cada agente é um bloco de texto, e o começo do arquivo explica tudo.

Para trocar o nome na parede, edite `publico/letreiro.js`.

## Equipes que já vêm prontas

| Equipe | Agentes | O que entrega |
|---|---|---|
| **Canal no YouTube** | Diretor, Pesquisa, Roteiro, Títulos e SEO, Thumb, Edição e Revisão | Plano, fatos com fonte, roteiro, títulos, ideias de miniatura e plano de edição |
| **Criação de sites** | Líder, UX, Design, Redação, Animação 3D, Front-end, Back-end, Mobile e Revisão | Um site de uma página, com objeto 3D animado |

![A Revisão escreve no quadro o que precisa ser corrigido](fotos/quadro-com-erros.jpg)

## Quanto gasta

Cada trabalho usa uma parte do limite do seu plano do Claude, o mesmo das conversas. **Uma equipe gasta mais do que uma conversa só.** Nos meus testes, com um pedido de cada:

- **YouTube:** pesou perto do dobro de pedir tudo em uma conversa só.
- **Sites:** gasta muito mais. Um site com 3D, feito pelos nove agentes, escreveu cerca de 250 mil tokens.

Se o seu computador tiver a variável `ANTHROPIC_API_KEY`, o Claude Code pode cobrar por uso, fora do plano. O escritório avisa quando ela existir.

## Bom saber

- As equipes de texto entregam texto. Elas não gravam, não editam vídeo e não publicam nada.
- A IA erra. Confira antes de usar, principalmente fatos e números.
- O que a equipe cria fica na pasta `entregas`, no seu computador. O pedido e os textos passam pelo Claude, como em uma conversa normal.
- O escritório só abre no seu computador. Ninguém de fora entra.

## Deu problema?

Abra uma pergunta na aba **Issues**, no alto desta página, ou comente em um vídeo do [canal](https://www.youtube.com/@lipeprompts). Diga se usa Windows, Mac ou Linux e o que apareceu na tela. Não cole senhas nem chaves.

## Licença

[MIT](LICENSE): pode usar, mudar e compartilhar, inclusive em trabalhos pagos, mantendo o aviso de licença. O nome e o símbolo do Lipe Prompts não entram na licença.

Incluídos aqui: [three.js](https://threejs.org), licença MIT, e a fonte Plus Jakarta Sans, SIL Open Font License 1.1. As licenças estão em `publico/lib`.

Este projeto não tem ligação com a Anthropic.
