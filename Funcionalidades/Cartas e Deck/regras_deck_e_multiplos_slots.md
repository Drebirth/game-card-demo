# Regras de Deck (20–30) e Múltiplos Slots

## Objetivo
Evoluir o sistema de construção de baralhos do **Card Duel — Arena Neon** para regras mais estratégicas e competitivas, oferecendo até **3 slots de deck nomeados por jogador** com seleção de **Deck Ativo** tanto no Deck Builder (`/deck`) quanto no Lobby (`/lobby`).

---

## Regras de Negócio

### 1. Limites Oficiais (`src/services/deckRules.js`)
- **Tamanho do deck**: mínimo de **20** e máximo de **30** cartas.
- **Cópias por raridade**:
  - **Comum (`common`)**: até **3** cópias por deck.
  - **Rara (`rare`)**: até **2** cópias por deck.
  - **Épica (`epic`)**: até **1** cópia por deck.
- **Mínimo de Monstros**: pelo menos **8** monstros por deck.
- **Máximo de Magias de Campo**: no máximo **2** Magias de Campo por deck.
- **Posse no inventário**: nenhuma carta pode exceder a quantidade possuída pelo jogador em `player_cards`.

### 2. Múltiplos Slots de Deck (`player_decks` / `player_deck_entries`)
- Cada jogador pode manter até **3 decks nomeados** (`2–32` caracteres).
- Exatamente 1 deck é marcado como **Ativo** (`isActive = true`) e sincronizado automaticamente com a tabela legada `player_deck_cards`.
- **Migração automática idempotente**: usuários pré-existentes que possuam apenas registros em `player_deck_cards` recebem automaticamente o 1º slot `"Deck Principal"` (`isActive = true`) preservando exatamente as cartas salvas, sem alterar seu inventário.
- Não é permitido excluir o último deck restante. Ao excluir o deck ativo, o primeiro deck restante é promovido automaticamente.

### 3. Contas Novas vs. Contas Existentes
- **Contas novas** (`grantStarterPack`): recebem 24 cartas no inventário e um `"Deck Principal"` válido com **20 cartas** (12 monstros, 4 magias/equipamentos, 1 magia de campo, 3 armadilhas).
- **Contas existentes**: o inventário (`player_cards`) **não** é alterado; caso o deck legado tenha menos de 20 cartas, o Lobby e o Deck Builder exibem o aviso e o checklist em tempo real indicando o ajuste necessário para duelar.

---

## Fluxo / UX
- **Construtor de Deck (`/deck`)**:
  - Barra superior de **Slots de Deck** (alternar slot, `+ Novo Deck` com opção de clonar o atual, `Ativar`, `Renomear`, `Excluir`).
  - `CardTile` respeita o limite dinâmico por raridade (`0/3`, `0/2`, `0/1`) e bloqueia o botão `+` ao atingir `30` cartas ou `2` Magias de Campo.
  - Checklist visual em tempo real no painel Desktop e no sheet Mobile (`20-30`, `Mon 8+`, `Campo ≤ 2`, `C3/R2/É1`).
- **Lobby (`/lobby`)**:
  - Exibe o nome do **Deck Ativo**, seletor rápido para alternar entre os slots salvos e validação completa antes de habilitar os botões PvE e PvP.

---

## Arquivos Impactados
- `prisma/schema.prisma` (`PlayerDeck`, `PlayerDeckEntry`)
- `src/services/deckRules.js` (`DECK_RULES`, `validateDeckComposition`, `ensureUserDecks`, `loadActiveDeckRows`, `syncLegacyActiveDeck`)
- `src/routes/deck.js` (`GET /api/me/collection`, `POST /api/me/decks`, `PATCH /api/me/decks/:deckId`, `POST /api/me/decks/:deckId/activate`, `PUT /api/me/decks/:deckId/cards`, `DELETE /api/me/decks/:deckId`, `PUT /api/me/deck`)
- `src/routes/duels.js` e `src/ws/pvpServer.js` (validação do deck ativo antes de duelar)
- `src/db/seed.js` (`STARTER_INVENTORY_RECIPE`, `STARTER_DECK_RECIPE`, `grantStarterPack`)
- `client/src/types/game.ts`, `client/src/services/api.ts`
- `client/src/components/Cards/CardTile.tsx`, `client/src/pages/DeckBuilderPage.tsx`, `client/src/pages/LobbyPage.tsx`

---

## Critérios de Verificação
1. Rejeita decks `< 20` ou `> 30` cartas, `< 8` monstros, `> 2` Magias de Campo ou excedendo `Comum: 3 / Rara: 2 / Épica: 1`.
2. Permite criar até 3 slots nomeados, bloqueia o 4º slot, renomeia, clona, ativa, exclui (promovendo outro se era o ativo) e migra automaticamente `player_deck_cards`.
3. Novo usuário inicia com `"Deck Principal"` válido de `20` cartas pronto para PvE e PvP.
4. Build React (`npm run client:build`), testes de API (`npm test`) e E2E (`npm run test:e2e`) passam sem erros.
