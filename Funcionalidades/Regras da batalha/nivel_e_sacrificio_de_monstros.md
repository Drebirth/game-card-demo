# Nível de Monstros (1–3) e Invocação por Sacrifício

## 1. Objetivo

Introduzir progressão tática na invocação de monstros dividindo-os em **3 níveis** representados por estrelas (`★`, `★★`, `★★★`), exigindo preparação de campo para colocar monstros raros e épicos na arena.

---

## 2. Regras de Negócio

- **Nível 1 (`★`) — Invocação Livre**:
  - Invocado diretamente da mão sem exigir sacrifícios.
- **Nível 2 (`★★`) — Invocação por Sacrifício**:
  - Exige o sacrifício de **1 monstro aliado** em campo (em qualquer posição: `ATK` ou `DEF` Oculta).
- **Nível 3 (`★★★`) — Invocação por Regra Elemental**:
  - Exige o sacrifício de **2 monstros aliados** em campo (em `ATK` ou `DEF` Oculta), obedecendo à compatibilidade elemental:
    - Monstro sacrificado **Neutro** (`neutral`) funciona como **coringa** para qualquer monstro de Nível 3 (inclusive `Neutro + Neutro`).
    - Monstro sacrificado de **outro elemento** só pode ser utilizado se tiver o **mesmo elemento** do monstro Nível 3 invocado (ex.: um monstro de Fogo só pode ser sacrificado para um Nível 3 de Fogo).
- **Regras comuns (Níveis 2 e 3)**:
  - Consomem a **1 invocação normal por turno** (`hasSummonedThisTurn`).
  - Podem ser invocados em **Ataque (`ATK`)** ou baixados em **Defesa Oculta (`DEF`)**.
  - Liberam os espaços dos monstros sacrificados, permitindo invocar mesmo com o campo cheio (5/5).
  - Magias de Equipamento vinculadas aos monstros sacrificados são destruídas e enviadas ao Cemitério (`destroyAttachedEquips`).
  - Sacrifício é custo de invocação (envia ao Cemitério) e **não** dispara efeitos `on_destroy`.
- **Classificação do catálogo oficial (`SEED_CARDS`)**:
  - **Nível 1 (7 Comuns)**: `m_swift_drone`, `m_neon_guardian`, `m_titanium_golem`, `m_optic_sentinel`, `m_photon_mage`, `m_shadow_blade`, `m_plasma_knight`.
  - **Nível 2 (6 Raros)**: `m_digital_phoenix`, `m_alpha_predator`, `m_cyber_dragon`, `m_voltaic_specter`, `m_crystal_colossus`, `m_prism_valkyrie`.
  - **Nível 3 (4 Épicos)**: `m_quantum_titan` (⚡), `m_omega_dragon` (🔥), `m_aegis_sentinel` (💧), `m_nova_emperor` (✨).
- **Decks dos NPCs**:
  - `NPC_PRISM_DECK_RECIPE` (Nv. 2) e `NPC_OMEGA_DECK_RECIPE` (Nv. 3) foram reequilibrados com monstros Nível 1 compatíveis (`m_neon_guardian`, `m_plasma_knight`, `m_photon_mage`, `m_titanium_golem`, `m_optic_sentinel`).

---

## 3. Fluxo / UX

1. As estrelas do nível (`★`, `★★`, `★★★`) aparecem nas cartas da arena (`CardView`), na Carta em Foco mobile (`MobileHandFocusCard`), no Spotlight (`CardSpotlightInner`), no Inspetor (`SidebarPanels`), no Construtor de Deck (`CardTile` e lista) e no Estúdio de Cartas (`CardStudioPage` + `CardPreview`).
2. Ao escolher **Invocar em Ataque** ou **Invocar em Defesa** para um monstro Nv. 2 ou Nv. 3 no `#action-modal`, se houver sacrifícios elegíveis suficientes, o duelo entra em modo `pendingTributeSummon`:
   - Os monstros aliados elegíveis pulsam com destaque âmbar (`.is-tribute-target`).
   - Os monstros já marcados exibem borda rosa e o selo `SACRIFÍCIO ✓` (`.is-tribute-selected`).
   - A barra de ações exibe o progresso (ex.: `Sacrifício para Dragão Ômega (1/2): selecione 2 monstros 🔥 Fogo ou ⚪ Neutro.`) e o botão **Cancelar**.
   - Ao completar a contagem exigida, a invocação é executada imediatamente (PvE e PvP).
3. Se não houver monstros elegíveis suficientes no campo, os botões de invocação aparecem desabilitados com a explicação do requisito.
4. No **Estúdio de Cartas**, administradores podem definir e editar o nível (`1`, `2` ou `3`) de qualquer carta do tipo **Monstro**.

---

## 4. Arquivos Impactados

- `prisma/schema.prisma`, `src/db/database.js`, `src/db/seed.js`, `src/routes/cards.js`, `src/ws/pvpSession.js`
- `public/js/data/cards.js`, `public/js/engine/gameState.js`, `public/js/engine/rules.js`, `public/js/engine/npcAI.js`
- `client/src/types/{game,duel}.ts`, `client/src/constants/cardsMeta.ts`, `client/src/services/duelEngineLoader.ts`
- `client/src/pages/{DuelPage,DeckBuilderPage,CardStudioPage}.tsx`
- `client/src/components/Duel/{CardView,MobileHandFocusCard,DuelModals,SidebarPanels,Battlefield,ControlBar}.tsx`
- `client/src/components/Cards/CardTile.tsx`, `client/src/components/Studio/CardPreview.tsx`
- `public/css/styles.css`, `public/css/mobile/arena.css`
- `tests/engine/monster-levels.test.mjs`, `tests/api/routes.test.mjs`, `tests/e2e/inMemoryPrisma.mjs`

---

## 5. Critérios de Verificação

- [ ] `npx prisma db push`, `npx prisma generate` e `npm run seed` executam sem perda de dados.
- [ ] `node --check` em todos os arquivos `.js` modificados sem erros.
- [ ] `npm run client:build` compila TypeScript e Vite sem erros.
- [ ] `npm run test:engine` valida Nível 1, Nível 2 (campo cheio, equipamento, sem `on_destroy`), Nível 3 (mesmo elemento e Neutro coringa) e decisões da IA.
- [ ] `npm run test:routes` valida persistência/validação de `level` em `/api/cards`.
- [ ] `npm run test:e2e` passa sem regressões em Desktop, Mobile e PvP.
