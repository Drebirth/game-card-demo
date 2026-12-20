# Fase 3 — Validação E2E, `.dockerignore` e Limpeza do Frontend Legado

> **Status:** Concluída (`node:test` + Playwright E2E em Chromium, desacoplamento de `pvpClient.js`, ajuste de `.dockerignore`/`.gitignore` e remoção dos 9 arquivos legados com redirect `302` em `/arena`).

## Objetivo
Concluir a transição **Strangler Fig** para o cliente React 18 + Vite 6 + TypeScript + Tailwind CSS (`client/`), validando em navegador real (Desktop, Mobile e PvP multi-sessão) todas as rotas e fluxos críticos, instituindo uma suíte permanente de testes automatizados (`node:test` + `@playwright/test`), ajustando o contexto de build Docker para ignorar `client/node_modules` e `public/app`, e removendo com segurança o HTML/JS/CSS legado obsoleto.

---

## Regras de Negócio

- **Preservação obrigatória de módulos compartilhados**:
  - O servidor WebSocket autoritativo (`src/ws/engineHost.js`) importa diretamente `public/js/data/cards.js`, `public/js/engine/gameState.js` e `public/js/engine/rules.js`.
  - A Arena React (`/duel`, via `client/src/services/duelEngineLoader.ts`) carrega sob demanda esses arquivos junto com `npcAI.js`, `sfx.js`, `bgm.js`, `elementalDestroyVfx.js`, `vfxEngine.js`, `fieldBackdrop.js`, `vfx.js`, `pvpClient.js` e as 5 folhas CSS da Arena (`styles.css`, `arena-stitch.css`, `mobile/base.css`, `mobile/arena.css`, `mobile/modals.css`).
  - Nenhum desses arquivos compartilhados é removido.
- **Desacoplamento de `pvpClient.js`**:
  - `public/js/net/pvpClient.js` deixou de depender exclusivamente de `CardDuel.Api.getToken()`: o helper `getAuthToken()` consulta `CardDuel.Api.getToken()` apenas se disponível e faz fallback direto para `localStorage.getItem('card_duel_token')`, permitindo remover `public/js/api.js`.
- **Compatibilidade de rotas legadas (`src/app.js`)**:
  - `GET /arena` e `GET /arena.html` respondem `302`:
    - `?view=studio` → `/studio`
    - `?npcId=<id>` e/ou `?mode=<mode>` → `/duel?<params>`
    - sem parâmetros → `/lobby`
  - Caso `public/app/index.html` ainda não tenha sido compilado, o fallback SPA retorna `503` orientando a executar `npm run client:build`.
- **Isolamento do build Docker (`.dockerignore`)**:
  - `client/node_modules`, `public/app`, `playwright-report` e `test-results` foram incluídos em `.dockerignore` para impedir o envio de dependências nativas do Windows ou artefatos de build/teste ao estágio `client-builder` do `Dockerfile`.
  - `playwright-report/` e `test-results/` também foram adicionados ao `.gitignore`.

---

## Matriz de Inventário (Removidos vs. Preservados)

| Status | Arquivos | Justificativa |
| :--- | :--- | :--- |
| **Removido** | `public/index.html` | Substituído integralmente por `public/app/index.html`. |
| **Removido** | `public/js/main.js` | Orquestração migrada para `DuelPage.tsx`, `LobbyPage.tsx` e `LoginPage.tsx`. |
| **Removido** | `public/js/api.js` | Substituído por `client/src/services/api.ts` (após desacoplar `pvpClient.js`). |
| **Removido** | `public/js/ui/renderer.js` | Renderização migrada para `client/src/components/Duel/*`. |
| **Removido** | `public/js/ui/lobby.js` | Migrado para `LobbyPage.tsx`, `DeckBuilderPage.tsx` e `PvpModal.tsx`. |
| **Removido** | `public/js/ui/cardStudio.js` | Migrado para `CardStudioPage.tsx` (Fase 1B). |
| **Removido** | `public/css/mobile/{auth,lobby,card-studio}.css` | Telas estilizadas em Tailwind CSS no cliente React. |
| **Preservado** | `public/js/data/cards.js`, `public/js/engine/{gameState,rules,npcAI}.js` | Regras puras e IA compartilhadas entre `/duel` e `src/ws/engineHost.js`. |
| **Preservado** | `public/js/ui/{sfx,bgm,elementalDestroyVfx,vfxEngine,fieldBackdrop,vfx}.js`, `public/js/net/pvpClient.js` | Efeitos, áudio, cenário dinâmico e cliente WebSocket usados por `/duel`. |
| **Preservado** | `public/css/{styles,arena-stitch}.css`, `public/css/mobile/{base,arena,modals}.css` | Estilos carregados sob demanda por `mountDuelStylesheets()` em `/duel`. |

> Nota: a poda interna de regras antigas em `public/css/styles.css` permanece fora deste corte para evitar regressões em seletores compartilhados (`.btn`, `.badge`, `.modal`, tokens `:root`).

---

## Fluxo / UX e Estratégia de Testes

- **Suíte Node nativa (`npm test`)**:
  - `npm run test:engine` (`tests/engine/rules-and-backdrop.test.mjs`): valida `FieldBackdrop` (headless, 8 elementos, restauração de `globalCompositeOperation`, ciclo de vida DOM), ausência de `.vfx-holo-emitter`, regras de Magia de Campo, desistência (`canConcedeDuel`/`concedeDuel`) e IA justa (`npcAI` sem ler `atk`/`def`/`name` de monstros `faceDown` nem mão oculta).
  - `npm run test:routes` (`tests/api/routes.test.mjs`): valida `200` nas rotas da SPA React, redirects `302` de `/arena`, `200` em `/admin`, `/api/health` e assets compartilhados, e confirma ausência física e de MIME JS dos arquivos removidos.
- **Suíte Playwright E2E (`npm run test:e2e`)**:
  - `tests/e2e/inMemoryPrisma.mjs` fornece um adaptador Prisma em memória alimentado por `SEED_CARDS` e `SEED_NPCS` (sem tocar no PostgreSQL nem em `data/card_duel.db`).
  - `tests/e2e/e2eServer.mjs` permanece disponível como utilitário standalone para depuração manual.
  - `tests/e2e/duel-e2e.spec.ts` sobe `createApp` + `attachPvpWebSocketServer` em porta efêmera `0` no `beforeAll` (encerrando com `closeAllConnections()` no `afterAll` para teardown rápido no Windows) e valida 4 fluxos reais no Chromium:
    1. Redirects `302` legados de `/arena` preservando query params.
    2. **Desktop (`1440×900`)**: cadastro em `/login` → `/lobby` → `/deck` (`15 / 15-20`) → `/duel?npcId=1` → encerrar turno e aguardar turno 2 → retornar ao `/lobby` confirmando remoção de `<link data-duel-style="true">`.
    3. **Mobile (`390×844`)**: `header.topbar` oculto, `#btn-mobile-concede` visível em `.control-bar`, `window.history.back()` bloqueado abrindo `#action-modal` (*Desistir do Duelo?*), fechamento em *Continuar Duelando*, e desistência confirmada exibindo `#gameover-modal`.
    4. **PvP Online**: 2 contextos Chromium independentes criam e entram em sala privada pelo `PvpModal`, transitam automaticamente para `/duel?mode=pvp`, e o jogador do turno ativo rende-se pelo `#btn-concede-duel` encerrando a partida em ambos os clientes.

---

## Arquivos Impactados

- **Removidos**: `public/index.html`, `public/js/main.js`, `public/js/api.js`, `public/js/ui/renderer.js`, `public/js/ui/lobby.js`, `public/js/ui/cardStudio.js`, `public/css/mobile/auth.css`, `public/css/mobile/lobby.css`, `public/css/mobile/card-studio.css`
- **Modificados**:
  - `.dockerignore`, `.gitignore`, `Dockerfile`, `package.json`
  - `public/js/net/pvpClient.js`, `client/src/services/duelEngineLoader.ts`, `client/vite.config.ts`
  - `src/app.js`, `src/server.js`
  - `Funcionalidades/Arquitetura/migracao_react_vite_client.md`
- **Criados**:
  - `playwright.config.ts`
  - `tests/engine/rules-and-backdrop.test.mjs`
  - `tests/api/routes.test.mjs`
  - `tests/e2e/inMemoryPrisma.mjs`, `tests/e2e/e2eServer.mjs`, `tests/e2e/duel-e2e.spec.ts`
  - `Funcionalidades/Arquitetura/fase3_validacao_e2e_e_limpeza_legado.md`

---

## Critérios de Verificação

- [x] `node --check` sem erros em `src/app.js`, `src/server.js`, `public/js/net/pvpClient.js`, `tests/e2e/inMemoryPrisma.mjs` e `tests/e2e/e2eServer.mjs`.
- [x] `npm run client:build` (`tsc --noEmit && vite build`) concluído sem erros gerando `public/app/`.
- [x] `npm test` concluído com **10/10** testes aprovados (`6/6` em `tests/engine/` e `4/4` em `tests/api/`).
- [x] `npm run test:e2e` concluído com **4/4** testes aprovados no Chromium (`11.7s`, exit code `0`):
  - Redirects `/arena`: `38ms`
  - Desktop `1440×900`: `6.8s`
  - Mobile `390×844`: `742ms`
  - PvP Online (2 contextos): `1.1s`
