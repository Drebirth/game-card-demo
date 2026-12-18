# Migração de SQLite para PostgreSQL

## Objetivo
Migrar o **Card Duel (Arena Neon)** de SQLite local para **PostgreSQL** hospedado na VPS, separando os dados de produção (`Game_Card`) dos dados de desenvolvimento local (`Game_Card_Dev`) e adaptando o Prisma, a inicialização do servidor e os arquivos Docker/Compose.

---

## Regras de Negócio
- **Provider único PostgreSQL**: [schema.prisma](../../prisma/schema.prisma) utiliza `provider = "postgresql"` e exige `DATABASE_URL` no formato `postgresql://` ou `postgres://`.
- **Validação estrita na inicialização**: `createPrismaClient()` em [database.js](../../src/db/database.js) rejeita URLs vazias ou fora do padrão PostgreSQL (ex.: `file:...`), evitando fallback silencioso para SQLite.
- **Separação de ambientes**:
  - **Produção (VPS / Docker)**: banco `Game_Card`, acessado pelo container via `extra_hosts: ["host.docker.internal:host-gateway"]` (`host.docker.internal:5432/Game_Card`), restrito no `pg_hba.conf` à sub-rede Docker (`172.16.0.0/12`).
  - **Desenvolvimento local (Windows)**: banco `Game_Card_Dev` (clonado de `Game_Card`), acessado via IP público com SSL obrigatório (`hostssl` + `sslmode=require`) e restrito ao IP do desenvolvedor no `pg_hba.conf` e firewall.
- **Codificação de senha na URL**: caracteres especiais como `@` na senha devem ser codificados em URL (`%40`) na `DATABASE_URL`.
- **Sem comandos específicos de SQLite**: o `PRAGMA journal_mode = WAL;` foi removido de [server.js](../../src/server.js) e o volume `./data:/app/data` foi removido dos arquivos Compose e do `Dockerfile`.
- **Preservação de dados e sequences**: os dados históricos migrados do SQLite mantêm seus `id`s originais e têm as sequences `SERIAL` sincronizadas com `setval(...)` nas tabelas `roles`, `users`, `cards`, `npcs` e `duel_history`.

---

## Fluxo e UX
1. **Ambiente local**: defina `DATABASE_URL` no `.env` apontando para `Game_Card_Dev?sslmode=require` e execute `npx prisma generate` seguido de `npm start` ou `npm run dev`.
2. **Ambiente VPS (Docker)**: mantenha `DATABASE_URL` no `/docker/card-game-demo/.env` apontando para `host.docker.internal:5432/Game_Card`. Ao subir o container, [entrypoint.sh](../../docker/entrypoint.sh) roda `npx prisma db push --skip-generate` e inicia o servidor com `exec node src/server.js`.
3. **Verificação de saúde**: `GET /api/health` executa `SELECT 1` via Prisma e retorna `{ status: "ok", uptime }` quando o PostgreSQL está acessível.
4. **Backup**: utilize `pg_dump` em vez de copiar arquivos `.db`.

---

## Arquivos Impactados
- `prisma/schema.prisma`
- `src/db/database.js`
- `src/server.js`
- `package.json`
- `Dockerfile`
- `docker/entrypoint.sh`
- `docker-compose.yml`
- `docker-compose.local.yml`
- `.env.example`
- `Funcionalidades/Infraestrutura e Deploy/docker_vps_traefik.md`
- `Funcionalidades/Infraestrutura e Deploy/migracao_postgresql.md`

---

## Critérios de Verificação
1. `node --check src/db/database.js` e `node --check src/server.js` sem erros.
2. `npx prisma validate` e `npx prisma generate` concluídos com sucesso usando `provider = "postgresql"`.
3. `createPrismaClient('file:../data/card_duel.db')` lança erro explícito de URL inválida para PostgreSQL.
4. Conexão local via Prisma com `Game_Card_Dev?sslmode=require` retornando `current_user`, `current_database()` e contagem de registros (após criação de `Game_Card_Dev` e liberação `hostssl` no `pg_hba.conf` da VPS).
5. Validação da sintaxe de `docker-compose.yml` e `docker-compose.local.yml` via `docker compose config --quiet`.
6. `/docker/card-game-demo/.env` na VPS atualizado com `DATABASE_URL` apontando para `host.docker.internal:5432/Game_Card` (sem expor segredos nos logs).
