# CRUD de Cartas (Estúdio de Cartas)

## Objetivo
Permitir que qualquer jogador autenticado crie novas cartas para o catálogo global e edite ou exclua cartas existentes de forma segura, mantendo a integridade dos duelos, da engine de combate e dos decks dos NPCs.

## Regras de Negócio
- **Acesso e catálogo global**:
  - Qualquer usuário autenticado pode acessar o **Estúdio de Cartas** pelo Lobby.
  - Cartas criadas via `POST /api/cards` entram apenas no **catálogo global** (o jogador pode conquistá-las como recompensa ao vencer duelos).
  - O `seedDatabase` (`src/db/seed.js`) insere apenas cartas ausentes (`update: {}`), preservando edições feitas pelo CRUD mesmo após reiniciar o servidor ou rodar `npm run seed`.
- **Validações e limites equilibrados**:
  - **Campos comuns**: `name` (2 a 40 caracteres), `type` (`monster`, `spell`, `trap`), `rarity` (`common`, `rare`, `epic`), `icon` (1 a 8 caracteres), `description` (2 a 180 caracteres) e `imageUrl` opcional (apenas `http://`, `https://` ou caminho relativo `/`).
  - **Código (`code`)**: opcional na criação (gerado automaticamente com prefixo `m_`/`s_`/`t_` + slug único); quando informado, deve seguir `^[a-z0-9_]{3,40}$` e ser único (`409` em caso de duplicidade).
  - **Monstros**: `atk` e `def` inteiros entre `0` e `5000`; campos de efeito são zerados/limpos.
  - **Magias**: apenas efeitos suportados pela engine (`buff_atk`, `heal_lp`, `damage_lp`, `destroy_monster`); `needsTarget` é atribuído automaticamente (`ally_monster`, `enemy_monster` ou `null`) e `effectValue` fica entre `1` e `3000` quando o efeito requer valor.
  - **Armadilhas**: apenas efeitos suportados (`negate_and_destroy`, `negate_attack`, `reflect_damage`, `debuff_attacker`), com `triggerType = 'on_opponent_attack'` automático e `effectValue` entre `1` e `3000` quando aplicável.
- **Regras de exclusão (`DELETE /api/cards/:id`)**:
  - **Bloqueada (`409`)** caso a carta esteja em uso no deck de qualquer NPC (`NpcDeckCard`), informando quais duelistas dependem dela.
  - Caso não seja usada por NPCs, a exclusão é permitida e remove em cascata referências em inventários/decks de jogadores (`PlayerCard`, `PlayerDeckCard`), preservando registros de histórico (`DuelHistory.rewardCardId` vira `null`).

## Fluxo e UX
1. No Lobby, o botão **🛠️ Estúdio de Cartas** abre a tela `#view-cards-studio`.
2. O catálogo exibe busca por nome/código, filtro por tipo (`Todas`, `Monstros`, `Magias`, `Armadilhas`) e filtro por raridade.
3. Cartas usadas por NPCs exibem o selo `🔒 Deck de NPC` e têm o botão **Excluir** desabilitado.
4. O painel lateral mostra uma **pré-visualização ao vivo** da carta e um formulário dinâmico que alterna os campos entre atributos de Monstro (`ATK`/`DEF`) e efeitos de Magia/Armadilha.
5. Ao excluir uma carta elegível, um modal de confirmação informa quantos jogadores possuem a carta na coleção antes de confirmar a remoção.
6. Ao clicar em **Voltar ao Lobby**, a coleção e o deck do jogador são recarregados automaticamente para refletir eventuais edições/exclusões.

## Arquivos Impactados
- `src/routes/cards.js` — endpoints `GET /api/cards`, `GET /api/cards/:id`, `POST /api/cards`, `PUT /api/cards/:id`, `DELETE /api/cards/:id` e validações.
- `src/routes/deck.js` — removida rota duplicada `GET /api/cards`.
- `src/app.js` — montagem de `createCardsRouter(prisma)`.
- `src/db/seed.js` — `upsert` com `update: {}` para preservar edições.
- `public/js/api.js` — métodos `getCards`, `createCard`, `updateCard` e `deleteCard`.
- `public/js/ui/cardStudio.js` — controlador da tela Estúdio de Cartas.
- `public/js/ui/lobby.js` e `public/js/main.js` — navegação Lobby ↔ Estúdio de Cartas.
- `public/index.html` e `public/css/styles.css` — marcação HTML e estilos Arena Neon.

## Critérios de Verificação
- Criar Monstro, Magia e Armadilha via `POST /api/cards` validando geração automática de `code`, `needsTarget`/`triggerType` e não inclusão automática na coleção do criador.
- Validar rejeição (`400`) para `ATK`/`DEF > 5000`, efeito inválido e URL insegura, e `409` para código duplicado.
- Editar uma carta existente via `PUT /api/cards/:id`, executar `seedDatabase(prisma)` e confirmar que a alteração foi preservada.
- Tentar excluir uma carta de deck de NPC via `DELETE /api/cards/:id` (deve retornar `409`) e excluir uma carta sem vínculo com NPCs (deve retornar `200`).
