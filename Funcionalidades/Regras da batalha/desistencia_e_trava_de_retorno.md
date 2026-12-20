# Desistência na Arena Mobile & Trava de Retorno no Duelo

> **Status:** Implementada.

## Objetivo
Oferecer uma forma clara e segura de **desistir do duelo** diretamente na `div.control-bar` no mobile (já que `header.topbar` é oculto em `<= 900px`) e **impedir o retorno acidental** pelo botão/gesto Voltar ou recarregamento de página durante um duelo em andamento (mobile e desktop).

---

## Regras de Negócio

- **Botão `🏳️ Desistir` exclusivo do mobile (`<= 900px`)**:
  - Renderizado em `.control-bar > .control-actions` (`#btn-mobile-concede`) e oculto no desktop (`> 900px`).
  - Visível enquanto não houver vencedor (`!state.winner`) tanto em **PvE** quanto em **PvP**.
  - **Habilitado apenas no turno do jogador** (`state.activePlayer === 'player' && !state.isBusy && !state.winner`); permanece desabilitado durante o turno do oponente/NPC ou animações.
- **Confirmação obrigatória**:
  - Clicar em `🏳️ Desistir` abre o modal `#action-modal` (*"Desistir do Duelo?"*) com as opções **Confirmar Desistência** e **Continuar Duelando**.
- **Desistência em PvP**:
  - Ao confirmar, envia `CONCEDE` via `PvpClient`. O servidor encerra o duelo concedendo vitória ao oponente e sincroniza o modal de fim de jogo.
- **Desistência em PvE (regras puras)**:
  - `Rules.canConcedeDuel(state, playerKey)` valida duelo ativo, ausência de vencedor e se é o turno do `playerKey`.
  - `Rules.concedeDuel(state, playerKey)` limpa `selectedAttackerSlot` e `pendingSpellAction`, define `state.winner = oppKey`, `state.winReason` em PT-BR e registra entrada `gameover` no histórico.
  - Em seguida, `syncDuelOutcomeIfNeeded()` reporta a derrota ao backend (`POST /api/duels/result`) e exibe o modal `#gameover-modal` (*Jogar Novamente* / *Voltar ao Lobby*).
- **Trava de navegação (`popstate` + `beforeunload`)**:
  - Ativa em **mobile e desktop** sempre que `#view-arena` estiver visível e `state && !state.winner`.
  - Ao armar a trava, insere um estado sentinela via `history.pushState({ cardDuelLock: true }, '', window.location.href)`.
  - Ao acionar Voltar (`popstate`) durante o duelo ativo:
    - Re-insere o estado sentinela para manter o jogador na arena.
    - Se estiver no turno do jogador, livre (`!state.isBusy`) e sem modal bloqueante (`#trap-modal`, `#twist-modal`, `#graveyard-modal`), abre o modal **"Desistir do Duelo?"**.
    - Caso contrário, mantém o jogador na arena sem interromper animações/modais e exibe aviso em `#action-hint` (*"Aguarde seu turno para poder desistir do duelo."*).
  - `beforeunload` aciona o aviso nativo do navegador ao tentar recarregar ou fechar a aba.
  - Ao encerrar o duelo (`state.winner`) ou retornar ao Lobby, a trava é desarmada automaticamente (`replaceState`).
- **Limitação da plataforma Web**: navegadores não permitem impedir o fechamento forçado do aplicativo ou troca de aba do sistema operacional.

---

## Fluxo / UX

1. No mobile, durante o próprio turno, o jogador pode tocar em **🏳️ Desistir** na barra de ações abaixo do tabuleiro.
2. O modal **Desistir do Duelo?** pede confirmação explicando que o duelo será encerrado como derrota.
3. No mobile ou desktop, se o jogador tentar usar o botão/gesto **Voltar**, permanece na arena e vê o mesmo modal (se estiver no seu turno) ou o aviso para aguardar sua vez.
4. Após confirmar desistência ou terminar a partida normalmente, a trava é liberada e o botão Voltar volta a funcionar normalmente.

---

## Arquivos Impactados

- `public/js/engine/rules.js` — funções puras `canConcedeDuel` e `concedeDuel`.
- `public/index.html` — botão `#btn-mobile-concede` dentro de `.control-bar > .control-actions` e atualização de query strings `?v=...`.
- `public/js/ui/renderer.js` — controle de visibilidade e estado `disabled` de `#btn-mobile-concede`.
- `public/js/main.js` — modal de confirmação (`openConcedeConfirmModal`), execução (`executeConcedeDuel`) e trava de navegação (`syncDuelNavigationLock`, `popstate`, `beforeunload`).
- `public/css/styles.css` — ocultação de `.btn-mobile-concede` no desktop.
- `public/css/mobile/arena.css` — estilo do botão `🏳️ Desistir` e estado `:disabled` no mobile.

---

## Critérios de Verificação

- **Sintaxe JS**: `node --check` em `rules.js`, `renderer.js` e `main.js`.
- **Balanceamento CSS**: contagem de `{` e `}` em `styles.css` e `mobile/arena.css`.
- **Testes automatizados em Node (`vm`)**:
  - `canConcedeDuel` recusa `!state`, duelo já encerrado e turno do NPC.
  - `concedeDuel` limpa seleções, define `winner: 'npc'`, `winReason` em PT-BR e adiciona log `gameover`.
  - Segunda chamada de `concedeDuel` retorna `{ ok: false }`.
  - Regressão básica de `npcAI.js` e `rules.js` sem erros.
