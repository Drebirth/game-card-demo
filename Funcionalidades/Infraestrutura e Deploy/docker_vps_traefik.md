# Empacotamento Docker para VPS com Traefik

## Objetivo
Encapsular o **Card Duel (Arena Neon)** em uma imagem Docker multi-stage pronta para produção na VPS com **Traefik** (HTTPS automático + proxy transparente de WebSocket `/ws`), conectando ao banco **PostgreSQL** do host e garantindo persistência das faixas opcionais de áudio fora do container.

---

## Regras de Negócio e Arquitetura

### 1. Build Multi-Stage (`Dockerfile`)
- **Stage 1 (`admin-builder`)**: instala as dependências de `admin/` e compila o **Painel Admin React** (`vite build`) para `/app/public/admin`.
- **Stage 2 (`runtime`)**: baseado em `node:22-bookworm-slim` com `openssl` e `ca-certificates` para o Prisma ORM v6, instala as dependências do servidor, gera o `PrismaClient`, copia `src/`, `prisma/`, `public/` (já com `public/admin/`), e configura o `HEALTHCHECK` nativo via `node` + `fetch` em `GET /api/health`.

### 2. Entrypoint Seguro (`docker/entrypoint.sh`)
- Cria o diretório `/app/public/audio` caso não exista.
- Executa `npx prisma db push --skip-generate` (sem flags destrutivas) para sincronizar o schema PostgreSQL sem apagar usuários, cartas, decks ou histórico existentes.
- Inicia o processo Node com `exec node src/server.js`, preservando sinais `SIGTERM`/`SIGINT` para o shutdown gracioso (fechando conexões HTTP/WebSocket e Prisma).
- O startup de `src/server.js` executa automaticamente `seedDatabase(prisma)` de forma idempotente (30 cartas, 3 NPCs, roles `player`/`admin` e usuário `Admin` padrão se ainda não existir).

### 3. Persistência via Bind Mount e Banco PostgreSQL
- O banco de dados é mantido no **PostgreSQL** nativo do host da VPS (`Game_Card` em produção), acessado pelo container via `extra_hosts: ["host.docker.internal:host-gateway"]` (`DATABASE_URL=postgresql://...@host.docker.internal:5432/Game_Card`).
- `./public/audio:/app/public/audio`: permite enviar músicas `.mp3`/`.ogg` personalizadas direto na pasta da VPS sem precisar rebuildar a imagem.

### 4. Integração Traefik (`docker-compose.yml`) e Variáveis de Ambiente
- Não depende de arquivo `.env`: todas as configurações são injetadas diretamente pelas variáveis de ambiente da VPS (ou painel/Portainer/alias de shell) via seção `environment:` e interpolação no `docker-compose.yml`:
  - `PORT` (padrão `3000`), `DATABASE_URL` (padrão `postgresql://Drebirth:troque-a-senha@host.docker.internal:5432/Game_Card`), `JWT_SECRET`, `DEFAULT_ADMIN_PASSWORD`.
  - Traefik: `APP_DOMAIN`, `TRAEFIK_NETWORK` (padrão `traefik`), `TRAEFIK_ENTRYPOINT` (padrão `websecure`), `TRAEFIK_CERT_RESOLVER` (padrão `letsencrypt`).
- Conecta o serviço `card-duel` à rede externa configurada em `TRAEFIK_NETWORK`.
- Roteia o domínio `APP_DOMAIN` via entrypoint `TRAEFIK_ENTRYPOINT` com TLS via `TRAEFIK_CERT_RESOLVER` para a porta interna `3000`, atendendo HTTP, API REST, `/admin` e WebSocket `wss://<APP_DOMAIN>/ws`.
- Para testes locais sem Traefik, utiliza-se `docker-compose.local.yml` expondo `3000:3000`.

---

## Fluxo e Uso

### Deploy na VPS com Traefik
1. Defina as variáveis de ambiente na sessão/servidor/Portainer (ou no alias de deploy): `JWT_SECRET`, `DEFAULT_ADMIN_PASSWORD`, `APP_DOMAIN`, `TRAEFIK_NETWORK`, `TRAEFIK_ENTRYPOINT` e `TRAEFIK_CERT_RESOLVER` (sem necessidade de arquivo `.env`).
2. Garanta que a rede externa do Traefik exista (`docker network ls`).
3. Suba em produção:
   ```bash
   docker compose up -d --build
   ```
4. Verifique saúde e logs:
   ```bash
   docker compose ps
   docker compose logs -f card-duel
   ```

### Atualização de Versão na VPS (sem perder dados)
```bash
git pull
docker compose up -d --build
```

### Deploy Automático via GitHub Actions + Hostinger (`.github/workflows/main.yml`)
- `docker-compose.yml` **não** define `pull_policy: build`, pois o Docker Manager da Hostinger realiza o build completo no clone temporário e, em seguida, executa o deploy em `/docker/card-game-demo` contendo apenas `docker-compose.yml`, `Dockerfile` e `.env` (sem o restante do código-fonte). Já `docker-compose.local.yml` mantém `pull_policy: build` para uso local.
- Em `push` ou `pull_request` para a branch `main` (e manualmente via `workflow_dispatch`), o workflow valida a sintaxe (`docker compose -f ./docker-compose.yml config --quiet`) e o build (`docker compose -f ./docker-compose.yml build`).
- Em `push` na `main` ou acionamento manual (`workflow_dispatch`), realiza o deploy na VPS Hostinger com `hostinger/deploy-on-vps@v2` (`project-name: card-game-demo`, `docker-compose-path: docker-compose.yml`) enviando todas as variáveis de produção via `environment-variables`, o que impede a Hostinger de sobrescrever o `.env` da VPS com o `.env.example` do repositório.
- Configurações necessárias no repositório do GitHub:
  - **Secrets** (*Settings → Secrets and variables → Actions → Repository secrets*): `HOSTINGER_API_KEY`, `DATABASE_URL` (URL PostgreSQL de produção com senha URL-encoded, ex.: `%40` para `@`), `JWT_SECRET` e `DEFAULT_ADMIN_PASSWORD`.
  - **Variables** (*Settings → Secrets and variables → Actions → Variables*): `HOSTINGER_VM_ID`, `APP_DOMAIN` e, opcionalmente, `PORT` (padrão `3000`), `TRAEFIK_NETWORK` (padrão `traefik`), `TRAEFIK_ENTRYPOINT` (padrão `websecure`) e `TRAEFIK_CERT_RESOLVER` (padrão `letsencrypt`).

### Backup do Banco PostgreSQL
```bash
pg_dump -h 127.0.0.1 -U Drebirth -d Game_Card -F c -f backup_game_card.dump
```

### Teste Local sem Traefik
```bash
docker compose -f docker-compose.local.yml up -d --build
```
Acesse `http://localhost:3000` (e `http://localhost:3000/admin`).

---

## Arquivos Impactados
- `src/app.js` (`GET /api/health`)
- `Dockerfile`
- `.dockerignore`
- `docker/entrypoint.sh`
- `docker-compose.yml`
- `docker-compose.local.yml`
- `.env.example`
- `.github/workflows/main.yml`
- `README.md`

---

## Critérios de Verificação
1. `node --check src/app.js` sem erros.
2. `GET /api/health` retornando HTTP `200` com `{ status: "ok", uptime }` quando conectado ao PostgreSQL.
3. Validação da sintaxe dos arquivos Compose (`docker compose -f docker-compose.yml config` e `docker compose -f docker-compose.local.yml config`).
4. Integridade do banco PostgreSQL `Game_Card` (produção) e `Game_Card_Dev` (desenvolvimento) preservada.
