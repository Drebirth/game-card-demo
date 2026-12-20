# Pacotes de Cartas (Boosters) e Probabilidades de Drop

## Objetivo
Permitir que administradores controlem com precisão a distribuição de cartas sem precisar alterar código: definindo **elegibilidade e peso de drop PvE** por carta diretamente no Estúdio (`/studio`), além de criar, configurar probabilidades, conceder e permitir a abertura de **Pacotes de Cartas (Boosters)** pelos jogadores no Lobby (`/lobby`).

---

## Regras de Negócio

### 1. Probabilidade de Drop PvE por Carta (`cards.reward_enabled` / `cards.reward_weight`)
- Toda carta possui:
  - `rewardEnabled` (`boolean`, padrão `true`): define se a carta pode sair como prêmio de vitória contra NPCs.
  - `rewardWeight` (`int` de `0` a `1000`, padrão `100`): peso relativo dentro do sorteio ponderado PvE.
- Em `pickRewardCard` (`src/routes/duels.js`):
  - Filtra apenas cartas com `rewardEnabled === true && rewardWeight > 0`.
  - Prioriza cartas ainda abaixo do limite de cópias da raridade (`Comum: 3`, `Rara: 2`, `Épica: 1`).
  - Combina `pesoDaRaridade × rewardWeight × bônusCartaInédita(2x)` com sorteio cumulativo usando `crypto.randomInt`.
- Ao criar uma carta manualmente no Estúdio, o admin pode optar por **não** conceder 1 cópia inicial a todos (`grantToAllUsers: false`), mantendo a carta exclusiva de pacotes ou prêmios PvE.

### 2. Pacotes de Cartas (`card_packs`, `card_pack_items`, `player_packs`)
- Cada pacote define:
  - `name` (`2–50`), `code` (único, opcional auto-gerado), `description` (`2–180`), `icon`, `cardsPerPack` (`1–10`), `isActive`.
  - `items`: lista de cartas do catálogo com peso individual (`weight` inteiro `1–10000`).
- **Cálculo de probabilidade transparente**:
  - `chancePct = Number(((item.weight / totalWeight) * 100).toFixed(2))`.
- **Concessão (Admin)**:
  - `POST /api/admin/packs/:id/grant` envia `quantity` (`1–50`) pacotes para um jogador específico ou para todos os jogadores ativos (`grantToAll: true`).
- **Abertura (Jogador)**:
  - `POST /api/me/packs/:packId/open` executa em transação: valida posse (`quantity >= 1`), decrementa o saldo do pacote (removendo a linha quando chegar a `0`), sorteia `cardsPerPack` cartas ponderadas por `weight` via `crypto.randomInt` e credita automaticamente em `player_cards`.

---

## Fluxo / UX
- **Estúdio de Cartas (`/studio`)**:
  - Abas no topo: **`Cartas`** | **`Pacotes`**.
  - Na aba **Cartas**: seção *"Probabilidade em Prêmio PvE"* com toggle de elegibilidade, input numérico de peso (`0–1000`), estimativa base em `%` ao vivo e opção de concessão inicial apenas na criação.
  - Na aba **Pacotes** (`PackManagerPanel.tsx`): CRUD completo de pacotes, busca de cartas para montar o pool, slider/barra de `%` calculada ao vivo e modal **Conceder Pacote** (jogador único ou todos os ativos).
- **Lobby (`/lobby`)**:
  - Quando o jogador possui pacotes fechados, exibe a seção **Pacotes Disponíveis** com botão **Abrir**.
  - O modal `PackOpenModal.tsx` revela as cartas obtidas (arte, raridade, tipo e stats) e atualiza a coleção imediatamente.

---

## Arquivos Impactados
- `prisma/schema.prisma` (`Card.rewardEnabled`, `Card.rewardWeight`, `CardPack`, `CardPackItem`, `PlayerPack`)
- `src/db/database.js` (`mapCard`)
- `src/routes/cards.js` (validação de `rewardEnabled`, `rewardWeight`, `grantToAllUsers`)
- `src/routes/duels.js` (`pickRewardCard` ponderado)
- `src/routes/packs.js` (endpoints Admin e Jogador)
- `src/app.js` (registro de `createPacksRouter`)
- `client/src/types/game.ts`, `client/src/services/api.ts`
- `client/src/pages/CardStudioPage.tsx`, `client/src/components/Studio/PackManagerPanel.tsx`
- `client/src/pages/LobbyPage.tsx`, `client/src/components/Lobby/PackOpenModal.tsx`

---

## Critérios de Verificação
1. Apenas administradores podem criar/editar/excluir/conceder pacotes (`403` para jogador comum).
2. `POST /api/admin/packs` calcula `chancePct` corretamente somando `100%`.
3. `POST /api/me/packs/:packId/open` reduz a quantidade do pacote, retorna `cardsPerPack` cartas válidas do pool e incrementa `player_cards`.
4. `POST/PUT /api/cards` persistem `rewardEnabled` e `rewardWeight` e respeitam `grantToAllUsers: false`.
5. `pickRewardCard` ignora cartas com `rewardEnabled = false` ou `rewardWeight = 0`.
