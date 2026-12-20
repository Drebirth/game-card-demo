# Migração Incremental para React + Vite (`client/`)

> **Status:** Fases 1A, 1B, 2 e 3 concluídas (`Login`, `Lobby` com `PvpModal`, `Deck`, `Estúdio de Cartas`, `Arena de Duelo`, testes Node + Playwright E2E, ajuste `.dockerignore` e remoção do frontend legado).

## Objetivo
Modernizar progressivamente a interface do **Card Duel — Arena Neon** para uma arquitetura SPA modular baseada em **React 18 + Vite 6 + TypeScript + Tailwind CSS** (alinhada ao Design System Arena Neon do Google Stitch), permitindo crescer para novas telas com rotas reais e código tipado **sem reescrever de uma só vez** a Arena de Duelo (VFX, Hologramas 3D, Cenário Dinâmico e PvP WebSocket) nem alterar o Painel Admin (`admin/`).

---

## Estratégia Strangler Fig (Roadmap)

| Fase | Escopo | Status |
| :--- | :--- | :--- |
| **Fase 1A** | Projeto `client/` independente com rotas `/login`, `/lobby` e `/deck`, Bottom Navigation mobile, Topbar desktop, barra fixa de salvamento no Deck e ponte `/arena` para a Arena/Estúdio atuais. | **Concluída** |
| **Fase 1B** | Portar **Estúdio de Cartas (`/studio`)** para React (CRUD completo, prévia ao vivo, efeitos especiais, `vfxPreset` e proteção contra exclusão de cartas de NPC), mantendo `/arena` apenas para duelos PvE e PvP. | **Concluída** |
| **Fase 2** | Portar a **Arena de Duelo (`/duel`)** e o **`PvpModal`** nativo no Lobby para React, reutilizando os motores puros e de efeitos (`rules.js`, `npcAI.js`, `vfx.js`, `fieldBackdrop.js`, `sfx.js`, `bgm.js` e `pvpClient.js`). | **Concluída** |
| **Fase 3** | Validação E2E em Chromium (Desktop, Mobile e PvP), suíte `node:test`, ajuste de `.dockerignore`, desacoplamento de `pvpClient.js`, remoção dos 9 arquivos legados e redirect `302` em `/arena` (ver [fase3_validacao_e2e_e_limpeza_legado.md](./fase3_validacao_e2e_e_limpeza_legado.md)). | **Concluída** |

---

## Regras de Negócio e Rotas

- **Autenticação unificada (SSO local)**:
  - `client/` e a Arena legada (`/arena`) compartilham exatamente a mesma chave `card_duel_token` no `localStorage` e os mesmos endpoints REST (`/api/auth/*`).
  - Se `user.mustChangePassword === true`, o modal obrigatório `<ChangePasswordModal />` bloqueia o uso até que a senha seja redefinida.
- **Roteamento no Express (`src/app.js`)**:
  - `GET /app/*` → assets estáticos compilados em `public/app/`.
  - `GET /admin/*` → Painel Admin independente em `public/admin/`.
  - `GET /arena` e `GET /arena.html` → redirecionam (`302`) para `/studio` (`?view=studio`), `/duel?<params>` (`?npcId` / `?mode`) ou `/lobby` (sem parâmetros).
  - `GET /`, `/login`, `/lobby`, `/deck`, `/studio`, `/duel` (fallback SPA) → serve `public/app/index.html` (retornando `503` orientando a executar `npm run client:build` caso `public/app/index.html` ainda não tenha sido compilado).
  - `express.static(PUBLIC_DIR, { index: false })` impede que `/` sirva o `public/index.html` legado por cima da SPA React.
- **Ponte de parâmetros em `/arena` (`public/js/main.js`)**:
  - `/arena?npcId=<id>` → inicia imediatamente o duelo PvE contra o NPC selecionado.
  - `/arena?mode=pvp` → abre o modal de matchmaking/sala PvP Online (ou reconecta se já houver partida ativa).
  - `/arena?view=studio` → abre o Estúdio de Cartas para usuários com `role === 'admin'`.
  - Ao sair do duelo (*Voltar ao Lobby*), sair do Estúdio ou fechar o modal PvP sem partida ativa em modo ponte, o navegador retorna para `/lobby`.
  - Se não houver token válido ao acessar `/arena`, redireciona para `/login`.
- **Regras de montagem de deck (`/deck`)**:
  - Consome `rules` de `GET /api/me/collection` (padrão: `15–20` cartas, máx. `3` cópias por carta, limitado pela quantidade possuída).
  - Botão **Salvar Deck** habilita apenas quando o tamanho é válido e há alterações não salvas (`isDirty`).

---

## Fluxo / UX

- **Desktop (`>= md` / `>= lg`)**:
  - Topbar fixa com marca `CARD DUEL NEON`, links (`Quartel General`, `Meu Deck`, `Estúdio de Cartas` e `Admin` para admins), chip de perfil com `V/D` e botão **Sair**.
  - Em `/deck`, painel lateral **Meu Deck Ativo** fixo (`sticky top-20`) ao lado da grade da coleção.
- **Mobile (`< md`)**:
  - Cabeçalho enxuto + **Bottom Navigation fixa no rodapé** (`Lobby`, `Deck`, e `Estúdio` para admins) respeitando `safe-area-inset-bottom`.
  - Em `/deck`, busca por nome, filtros em pílulas deslizáveis, grade de 2 colunas e **barra fixa inferior** acima da Bottom Navigation com contador `X / 15-20`, indicador `Não salvo`, botão **Lista** (sheet modal para remover cópias) e botão **Salvar**.

---

## Arquivos Impactados

- **Novo app `client/`**:
  - `client/package.json`, `client/tsconfig.json`, `client/vite.config.ts`, `client/postcss.config.js`, `client/tailwind.config.js`, `client/index.html`
  - `client/src/index.css`, `client/src/main.tsx`, `client/src/App.tsx`
  - `client/src/types/game.ts`, `client/src/constants/cardsMeta.ts`, `client/src/services/api.ts`, `client/src/context/AuthContext.tsx`
  - `client/src/components/Auth/ChangePasswordModal.tsx`, `client/src/components/Layout/AppShell.tsx`, `client/src/components/Cards/CardTile.tsx`
  - `client/src/pages/LoginPage.tsx`, `client/src/pages/LobbyPage.tsx`, `client/src/pages/DeckBuilderPage.tsx`
- **Ponte e infraestrutura**:
  - `src/app.js` — rotas `/app`, `/arena`, `index: false` no static e fallback SPA.
  - `public/js/main.js` — `isArenaBridgeMode()` e suporte a `?npcId`, `?mode=pvp`, `?view=studio`.
  - `public/index.html` — cache-busting `?v=20261220f` em `main.js`.
  - `package.json` — scripts `client:dev` e `client:build`.
  - `Dockerfile` — stage `client-builder` copiando `public/app` para o runtime.
  - `.gitignore` — ignora `client/node_modules/`.
- **Artefato compilado**:
  - `public/app/` (gerado por `npm run client:build`).

---

- **Fase 1B — Estúdio de Cartas (`/studio`, exclusivo para `role === 'admin'`)**:
  - Protegido pelo wrapper `<RequireAdmin>` em `App.tsx` e acessível via `<NavLink to="/studio">` na Topbar desktop e na Bottom Navigation mobile.
  - Catálogo com busca (nome/código), filtros deslizáveis por tipo, filtro de raridade, destaque visual da carta em edição e bloqueio automático de exclusão para cartas em uso por decks de NPC (`🔒 Deck de NPC`).
  - Formulário completo sincronizado com `src/routes/cards.js` (Monstros com `ATK/DEF`, elemento e efeito especial `trigger → action → value`; Magias, Equipamentos, Campos e Armadilhas com efeitos e limites dinâmicos; `vfxPreset` com os 11 presets suportados; URL de imagem opcional e prévia ao vivo em `<CardPreview />`).
  - No mobile, `+ Nova Carta` e `Editar` rolam suavemente até o editor.
- **Novos arquivos da Fase 1B**:
  - `client/src/components/Studio/CardPreview.tsx`
  - `client/src/components/Studio/DeleteCardModal.tsx`
  - `client/src/pages/CardStudioPage.tsx`
- **Fase 2 — Arena de Duelo (`/duel`) e Matchmaking PvP nativo (`PvpModal`)**:
  - **Carregamento sob demanda (`duelEngineLoader.ts`)**: injeta sequencialmente os scripts puros/VFX (`cards.js`, `api.js`, `gameState.js`, `rules.js`, `npcAI.js`, `sfx.js`, `bgm.js`, `elementalDestroyVfx.js`, `vfxEngine.js`, `fieldBackdrop.js`, `vfx.js`, `pvpClient.js`) e monta/desmonta os CSS da Arena (`styles.css`, `arena-stitch.css`, `mobile/base.css`, `mobile/arena.css`, `mobile/modals.css`) com `data-duel-style="true"`, sem vazar estilos para outras rotas.
  - **Matchmaking PvP nativo no Lobby (`PvpModal.tsx` + `pvpSessionStore.ts`)**: criar sala privada, entrar com código, fila aleatória e reconexão automática (`ROOM_REJOINED`), transicionando direto para `/duel?mode=pvp` sem reload.
  - **Componentes React da Arena (`client/src/components/Duel/`)**: `CardView`, `ArenaTopbar`, `DuelistHud`, `Battlefield`, `ControlBar`, `SidebarPanels` e `DuelModals`, preservando exatamente os IDs, `data-*` e classes CSS para compatibilidade integral com VFX, Hologramas 3D (sem elipse base), Cenário Dinâmico dos 8 elementos, Desktop Stitch, Mobile sem topbar com botão `🏳️ Desistir` e trava de retorno (`popstate` + `beforeunload`).
  - A rota legada `/arena` permanece disponível como contingência/ponte.
- **Novos arquivos da Fase 2**:
  - `client/src/types/duel.ts`
  - `client/src/services/duelEngineLoader.ts`
  - `client/src/services/pvpSessionStore.ts`
  - `client/src/components/Lobby/PvpModal.tsx`
  - `client/src/components/Duel/{CardView,ArenaTopbar,DuelistHud,Battlefield,ControlBar,SidebarPanels,DuelModals}.tsx`
  - `client/src/pages/DuelPage.tsx`

---

## Critérios de Verificação

- `npm run client:build` (`tsc --noEmit && vite build`) concluído sem erros de tipo ou build.
- `node --check src/app.js` e `node --check public/js/main.js` sem erros.
- Verificação HTTP em Express (`createApp`):
  - `GET /`, `GET /lobby`, `GET /deck` retornam `200` com `public/app/index.html`.
  - `GET /arena` retorna `200` com `public/index.html` (contendo `view-arena`).
  - `GET /admin` retorna `200` com `public/admin/index.html`.
  - `GET /img/cards/f_volcanic_caldera.jpg` retorna `200`.
