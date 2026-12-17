# CRUD de Cartas (Estúdio de Cartas)

## Objetivo
Permitir que apenas administradores (`role === 'admin'`) criem novas cartas para o catálogo global e editem ou excluam cartas existentes de forma segura, garantindo que toda nova carta criada fique automaticamente disponível na coleção de todos os jogadores (pronta para uso no deck) e preservando a integridade dos duelos e dos decks dos NPCs.

## Regras de Negócio
- **Acesso, permissões e disponibilização global**:
  - Apenas administradores (`role === 'admin'`) têm acesso ao **Estúdio de Cartas** e às rotas de escrita (`POST /api/cards`, `PUT /api/cards/:id` e `DELETE /api/cards/:id`); usuários comuns (`player`) recebem `403 Forbidden`.
  - A leitura do catálogo (`GET /api/cards` e `GET /api/cards/:id`) permanece acessível para consulta.
  - Ao criar uma nova carta via `POST /api/cards`, uma transação no banco cria a carta no catálogo global (`cards`) e concede automaticamente **1 cópia** na coleção (`PlayerCard`) de **todos os usuários cadastrados**, tornando-a imediatamente disponível no Construtor de Deck de cada jogador.
  - Novos usuários que se registrarem posteriormente também recebem automaticamente **1 cópia** de todas as cartas customizadas (cujo `code` não pertence a `SEED_CARDS`) por meio de `grantStarterPack` (`src/db/seed.js`).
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
1. No Lobby, o botão **🛠️ Estúdio de Cartas** fica visível apenas para usuários com `role === 'admin'` e abre a tela `#view-cards-studio`.
2. O catálogo exibe busca por nome/código, filtro por tipo (`Todas`, `Monstros`, `Magias`, `Armadilhas`) e filtro por raridade.
3. Cartas usadas por NPCs exibem o selo `🔒 Deck de NPC` e têm o botão **Excluir** desabilitado.
4. O painel lateral mostra uma **pré-visualização ao vivo** da carta e um formulário dinâmico que alterna os campos entre atributos de Monstro (`ATK`/`DEF`) e efeitos de Magia/Armadilha.
5. Ao criar uma nova carta, o feedback confirma que ela foi disponibilizada com **1 cópia** na coleção de todos os jogadores para uso no deck.
6. Ao excluir uma carta elegível, um modal de confirmação informa quantos jogadores possuem a carta na coleção antes de confirmar a remoção.
7. Ao clicar em **Voltar ao Lobby**, a coleção e o deck do jogador são recarregados automaticamente para refletir a nova carta ou eventuais edições/exclusões.

## Arquivos Impactados
- `src/middleware/auth.js` — middleware `requireAdmin` aplicado às rotas de criação, edição e exclusão.
- `src/routes/cards.js` — endpoints `GET /api/cards`, `GET /api/cards/:id`, `POST /api/cards`, `PUT /api/cards/:id`, `DELETE /api/cards/:id`, validações e concessão transacional para todos os usuários.
- `src/routes/deck.js` — removida rota duplicada `GET /api/cards`.
- `src/app.js` — montagem de `createCardsRouter(prisma)`.
- `src/db/seed.js` — `upsert` com `update: {}` para preservar edições e concessão de cartas customizadas no `grantStarterPack`.
- `public/js/api.js` — métodos `getCards`, `createCard`, `updateCard` e `deleteCard`.
- `public/js/ui/cardStudio.js` — controlador da tela Estúdio de Cartas.
- `public/js/ui/lobby.js` e `public/js/main.js` — controle de acesso admin e navegação Lobby ↔ Estúdio de Cartas.
- `public/index.html` e `public/css/styles.css` — marcação HTML (botão oculto por padrão) e estilos Arena Neon.

## Critérios de Verificação
- Validar que usuários com `role === 'player'` recebem `403` em `POST /api/cards`, `PUT /api/cards/:id` e `DELETE /api/cards/:id`, e não visualizam o botão do Estúdio no Lobby.
- Criar Monstro, Magia e Armadilha como `admin` via `POST /api/cards` validando geração automática de `code`, `needsTarget`/`triggerType`, concessão imediata de **1 cópia** na coleção de todos os usuários existentes e disponibilidade para inclusão no deck (`PUT /api/me/deck`).
- Registrar um novo usuário após a criação da carta e validar que ele também recebe **1 cópia** da carta customizada no inventário inicial.
- Validar rejeição (`400`) para `ATK`/`DEF > 5000`, efeito inválido e URL insegura, e `409` para código duplicado.
- Editar uma carta existente via `PUT /api/cards/:id`, executar `seedDatabase(prisma)` e confirmar que a alteração foi preservada.
- Tentar excluir uma carta de deck de NPC via `DELETE /api/cards/:id` (deve retornar `409`) e excluir uma carta sem vínculo com NPCs (deve retornar `200`).
