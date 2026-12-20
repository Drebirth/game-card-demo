# Condições de Vitória e Baralho Vazio

## Objetivo
Definir as condições oficiais de encerramento de duelo no **Card Duel (Arena Neon)** após a remoção da derrota automática por *Deck-Out*, permitindo que os duelistas continuem jogando com as cartas restantes na mão, no campo e no cemitério quando o baralho principal se esgota.

---

## Regras de Negócio

### 1. Baralho Vazio na Compra de Turno (`drawCard` / `endTurn`)
- Ao iniciar um turno com `useDeckRules = true`, o jogador ativo tenta comprar 1 carta via `Rules.drawCard(state, state.activePlayer)`.
- Se `player.deck` estiver vazio (`length === 0`):
  - **Não** ocorre derrota automática por *Deck-Out*.
  - Nenhuma marcação de derrota por compra é registrada no estado do duelista.
  - `drawCard` registra um log informativo com categoria `'info'` (`"<Jogador> está sem cartas no baralho para comprar."`), executa `checkGameOver(state)` e retorna `{ ok: false, emptyDeck: true }`.
  - O duelo prossegue normalmente caso ainda haja recursos em jogo.

### 2. Condições de Fim de Duelo (`checkGameOver`)
Um duelo é encerrado exclusivamente quando ocorre uma das situações abaixo (além de rendição ou desconexão no PvP):

1. **Pontos de Vida (PV) zerados:**
   - Se ambos os duelistas chegarem a `0 PV` simultaneamente: **Empate** (`winner = 'draw'`).
   - Se o oponente chegar a `0 PV`: **Vitória do jogador** (`winner = 'player'`).
   - Se o jogador chegar a `0 PV`: **Vitória do oponente** (`winner = 'npc'`).
2. **Esgotamento total de recursos:**
   - Quando **ambos** os duelistas ficam simultaneamente sem cartas no baralho (`deck.length === 0`), sem cartas na mão (`hand.length === 0`), sem monstros em campo e sem magias utilizáveis na zona de Magias/Armadilhas:
     - Vence quem tiver **mais PV**.
     - Se os PV estiverem iguais, o duelo termina em **Empate** (`winner = 'draw'`).
3. **Empate Técnico (Duelo Travado):**
   - Quando ambos estão sem baralho, mão e magias utilizáveis, mas **ainda existem monstros em ambos os campos** sem possibilidade de superação (considerando Campo, Equipamentos, vantagem elemental e posição atual), vence quem tiver **mais PV** (ou **Empate** se os PV forem iguais). Detalhes completos em [empate_tecnico_duelo_travado.md](./empate_tecnico_duelo_travado.md).

---

## Fluxo e UX
- Quando o baralho de um duelista chega a `0`, a pilha visual do baralho exibe `0` e o histórico do duelo registra uma mensagem informativa neutra sempre que uma compra de turno é tentada sem cartas disponíveis.
- Não há disparo de animação de compra (`drawnBy = null`) nem abertura do modal de fim de duelo por falta de cartas para comprar.
- No modo PvP (`pvpSession.js`), `buildPlayerView` projeta o estado atualizado sem campo `deckOut`.

---

## Arquivos Impactados
- `public/js/engine/gameState.js` (`createPlayerState`)
- `public/js/engine/rules.js` (`drawCard`, `checkGameOver`)
- `src/ws/pvpSession.js` (`buildPlayerView`)
- `public/index.html` (cache-busting `?v=20261217-2` para `gameState.js` e `rules.js`)

---

## Critérios de Verificação
1. `node --check` em `public/js/engine/gameState.js`, `public/js/engine/rules.js` e `src/ws/pvpSession.js` sem erros.
2. `Rules.endTurn(state)` com o baralho do próximo jogador vazio e cartas na mão/campo não encerra o duelo (`state.winner === null`, `gameOver === false`, `drawnBy === null`).
3. `Rules.drawCard(state, 'player')` com `deck = []` e mão não vazia retorna `{ ok: false, emptyDeck: true }`, gera log com categoria `'info'` e mantém `state.winner === null`.
4. `Rules.checkGameOver(state)` encerra o duelo corretamente por PV zerados ou quando ambos os jogadores estão totalmente sem recursos (baralho, mão, monstros e magias em campo).
5. `buildPlayerView(state, 'player', Rules)` funciona normalmente sem a propriedade `deckOut`.
