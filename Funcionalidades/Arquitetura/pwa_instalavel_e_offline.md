# PWA — Aplicação Instalável e Suporte Offline

## Objetivo
Transformar o **Card Duel — Arena Neon** em um **Progressive Web App (PWA)** completo, instalável no Android, iOS e Desktop, com identidade visual própria (ícones e splash no tema Arena Neon), carregamento rápido via cache de assets estáticos, tela offline amigável e atualização controlada que nunca interrompe um duelo em andamento.

---

## Regras de Negócio e Estratégia de Cache

### 1. Manifesto Web (`/manifest.webmanifest`)
- Servido na raiz `/` com `Content-Type: application/manifest+json; charset=utf-8` e `Cache-Control: no-cache`.
- Configurações principais:
  - `name`: `Card Duel — Arena Neon`, `short_name`: `Card Duel`, `lang`: `pt-BR`.
  - `start_url`: `/lobby`, `scope`: `/`, `display`: `standalone`, `orientation`: `any`.
  - `background_color` e `theme_color`: `#070b14`.
  - `icons`: `192×192` (`any`), `512×512` (`any`) e `512×512` (`maskable` com safe-zone central).
  - `shortcuts`: **Quartel General** (`/lobby`) e **Meu Deck** (`/deck`).

### 2. Service Worker (`/sw.js`)
- Servido na raiz `/` com `Cache-Control: no-cache` para detecção imediata de novas versões.
- **Rotas nunca cacheadas**: `/api/*`, `/ws`, `/admin/*`, requisições não-`GET` e origens externas.
- **Navegação SPA (`request.mode === 'navigate'`)**: estratégia *Network-First*. Em caso de sucesso, atualiza a cópia de `/app/index.html` no cache `card-duel-shell-v1`. Em caso de falha de rede, entrega `/app/index.html` em cache e, como último recurso, `/offline.html`.
- **Assets estáticos** (`/app/*`, `/css/*`, `/js/*`, `/img/*`, `/icons/*`, `/audio/*`): estratégia *Stale-While-Revalidate* no cache `card-duel-assets-v1` (resposta imediata + atualização em segundo plano).
- **Atualização controlada**: não executa `skipWaiting()` automaticamente no evento `install`. Novas versões ficam aguardando (`waiting`) até o jogador confirmar no banner, quando o cliente envia `{ type: 'SKIP_WAITING' }`.

### 3. Limpeza de caches antigos
- No evento `activate`, remove automaticamente caches com prefixo `card-duel-` de versões anteriores e executa `self.clients.claim()`.

---

## Fluxo / UX
- **Instalação ("Instalar App")**:
  - Botão discreto no cabeçalho (`AppShell.tsx`) e abaixo do formulário de login (`LoginPage.tsx`).
  - Oculta-se automaticamente quando o app já está aberto em modo `standalone`.
  - No Chrome/Edge/Android dispara o prompt nativo `beforeinstallprompt`.
  - No **iOS Safari** abre um guia modal rápido com os 2 passos (*Compartilhar → Adicionar à Tela de Início*).
- **Atualização de versão**:
  - Banner flutuante **"Nova versão disponível — Atualizar / Depois"** exibido **apenas fora de `/duel`**, garantindo que nenhuma partida PvE ou PvP seja recarregada por acidente.
- **Sem conexão**:
  - Banner superior discreto no app quando `navigator.onLine` passa para `false`, com botão **"Recarregar"**.
  - Página `/offline.html` estilizada no tema Arena Neon caso uma navegação completa falhe sem cache, com recarga automática quando o evento `online` dispara.
- **Safe-area**:
  - `viewport-fit=cover` em `client/index.html` com classes utilitárias `.safe-pt` e `.safe-pb` para notch e barra de gestos.

---

## Arquivos Impactados
- `public/icons/icon.svg`, `public/icons/icon-maskable.svg`
- `public/icons/apple-touch-icon.png`, `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/icons/icon-maskable-512.png`
- `public/manifest.webmanifest`
- `public/offline.html`
- `public/sw.js`
- `src/app.js` (headers `Cache-Control: no-cache` para `sw.js` e `Content-Type` para `.webmanifest`)
- `client/vite.config.ts` (proxy de `/icons`, `/manifest.webmanifest`, `/sw.js`, `/offline.html`)
- `client/index.html` (meta tags PWA, iOS, `viewport-fit=cover`, manifest e ícones)
- `client/src/index.css` (`.safe-pt`)
- `client/src/context/PwaContext.tsx`
- `client/src/components/Pwa/PwaInstallButton.tsx`
- `client/src/components/Pwa/PwaOverlay.tsx`
- `client/src/App.tsx`, `client/src/components/Layout/AppShell.tsx`, `client/src/pages/LoginPage.tsx`
- `tests/api/routes.test.mjs`

---

## Critérios de Verificação
1. `GET /manifest.webmanifest` retorna `200`, `application/manifest+json`, JSON válido com `display: "standalone"`, `start_url: "/lobby"`, 3 ícones e 2 shortcuts.
2. `GET /sw.js` retorna `200` com `Cache-Control: no-cache`, exclusão de `/api/` e listener `SKIP_WAITING`.
3. `GET /offline.html` retorna `200` com conteúdo offline em PT-BR.
4. Todos os ícones em `/icons/` retornam `200` com o `Content-Type` correto e dimensões PNG válidas (`180×180`, `192×192`, `512×512`).
5. `GET /lobby` serve HTML compilado contendo `manifest.webmanifest` e `viewport-fit=cover`.
6. `node --check public/sw.js`, `npm run client:build`, `npm test` e `npm run test:e2e` passam sem erros.
