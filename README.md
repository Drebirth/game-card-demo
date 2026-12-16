# Card Duel — Arena Neon

Jogo web de duelo de cartas estratégicas 1v1 com visual **Arena Neon**, backend em **Node.js + Express + Prisma ORM + SQLite** e frontend em **HTML5, CSS3 e JavaScript Vanilla** (`window.CardDuel`, sem bundler).

---

## Principais Funcionalidades

- **Autenticação, Coleção e Construtor de Deck**
  - Cadastro e login de jogadores com senha criptografada (`bcryptjs`) e sessão via **JWT**.
  - Pacote inicial concedido no cadastro, coleção pessoal de cartas e construtor de deck (**15 a 20 cartas**, limite de **3 cópias** por carta).
  - Recompensas em cartas escalonadas conforme a vitória e o nível do oponente.
- **Catálogo e Estúdio de Cartas (CRUD)**
  - Catálogo inicial com **30 cartas** divididas entre **Monstros**, **Magias** e **Armadilhas** nas raridades **Comum**, **Rara** e **Épica**.
  - **Estúdio de Cartas** integrado à interface para criar, editar e excluir cartas do catálogo global, com proteção contra exclusão de cartas utilizadas em decks de NPCs (`409 Conflict`).
- **Duelistas NPC Progressivos e IA Justa**
  - Todos os duelistas iniciam com **4000 PV**:
    - **Nível 1 — Duelista Virtual** (`balanced`, deck de 15 cartas)
    - **Nível 2 — Estrategista Prisma** (`tactical`, deck de 18 cartas — desbloqueado ao vencer o Nível 1)
    - **Nível 3 — Soberano Ômega** (`aggressive`, deck de 20 cartas — desbloqueado ao vencer o Nível 2)
  - A IA lê apenas informações visíveis no estado do duelo, sem trapacear lendo cartas ocultas.
- **Modo de Defesa Oculto**
  - Monstros invocados em modo de defesa ficam virados para baixo na mesa.
  - Apenas o dono visualiza os detalhes da própria carta oculta ao passar o mouse (`hover-peek`); para o oponente e a IA os atributos permanecem ocultos até a revelação.
- **Mecânica de Reviravolta (d10)**
  - A cada **5 turnos**, o jogador ativo escolhe uma entre **5 opções** de efeito e rola um dado de **1 a 10**:
    1. Comprar +3 cartas
    2. Recuperar 1000 PV
    3. Destruir o monstro mais forte em campo
    4. Escolher uma carta do cemitério para a mão
    5. Revelar a mão do oponente
  - **6 a 10**: vantagem ativada para quem rolou; **5**: efeito anulado; **1 a 4**: a vantagem reverte para o oponente.
- **Experiência Visual e Sonora da Arena**
  - **Baralho visual** na mesa para ambos os participantes com pilha em camadas e contador de cartas restantes em tempo real.
  - **Animação 3D de compra** (voo em arco do baralho até a mão + flip 3D + som de carta).
  - **Combate híbrido CSS/SVG + Canvas 2D**: *dash*, *hitstop*, *slash*, flip 3D de revelação, escudo no recuo, estilhaçamento (*shatter*), contagem animada de PV e controle de velocidade (`1x` / `2x`).
  - **Áudio procedural (`SFX`)** via Web Audio API e **música de combate híbrida (`BGM`)** em Synthwave gerada ao vivo com suporte opcional a faixas próprias `.mp3`/`.ogg`.

---

## Stack Tecnológica

- **Backend**: Node.js (ESM `"type": "module"`), Express 5, Prisma ORM v6, SQLite (`data/card_duel.db`), `jsonwebtoken`, `bcryptjs`, `dotenv`.
- **Frontend**: HTML5, CSS3 (tema **Arena Neon**), JavaScript Vanilla (IIFEs sob `window.CardDuel`), Canvas 2D e Web Audio API.

---

## Pré-requisitos e Execução Local

### Pré-requisitos
- **Node.js 18+** (testado com **Node.js v22**) e **npm**.

### Passo a passo

1. **Instale as dependências:**
   ```bash
   npm install
   ```

2. **Configure as variáveis de ambiente:**
   Copie o arquivo `.env.example` para `.env` na raiz do projeto:
   ```bash
   # Exemplo no Windows PowerShell:
   Copy-Item .env.example .env
   ```
   Conteúdo padrão do `.env.example`:
   ```env
   PORT=3000
   JWT_SECRET=troque-este-segredo-em-producao
   DATABASE_URL="file:../data/card_duel.db"
   ```
   > **Observação:** o caminho em `DATABASE_URL` é relativo à pasta `prisma/`, apontando para `data/card_duel.db` na raiz.

3. **Gere o cliente Prisma, crie o banco SQLite e execute o seed inicial:**
   ```bash
   npm run prisma:generate
   npm run prisma:push
   npm run seed
   ```

4. **Inicie o servidor:**
   ```bash
   npm run dev
   # ou em modo normal:
   npm start
   ```

5. **Acesse no navegador:**
   Abra `http://localhost:3000`.
   > A inicialização do servidor (`src/server.js`) também executa o seed idempotente automaticamente para garantir o catálogo e os NPCs sem sobrescrever edições já feitas nas cartas.

---

## Deploy com Docker (VPS + Traefik)

O projeto inclui `Dockerfile` multi-stage (já compila o Painel Admin React em `public/admin`), `docker/entrypoint.sh` seguro (`prisma db push --skip-generate`) e bind mounts persistentes para `./data` e `./public/audio`.

- **Na VPS com Traefik** (configurado por variáveis de ambiente do host/Portainer/alias, sem exigir arquivo `.env`):
  1. Exporte/configure `JWT_SECRET`, `DEFAULT_ADMIN_PASSWORD`, `APP_DOMAIN`, `TRAEFIK_NETWORK`, `TRAEFIK_ENTRYPOINT` e `TRAEFIK_CERT_RESOLVER`.
  2. Suba o serviço conectado à rede do Traefik (cobre HTTP/HTTPS e WebSocket `wss://.../ws`):
     ```bash
     docker compose up -d --build
     ```
- **Teste local sem Traefik (expondo porta `3000`)**:
  ```bash
  docker compose -f docker-compose.local.yml up -d --build
  ```

Veja todos os detalhes e comandos de atualização/backup em [Empacotamento Docker para VPS com Traefik](Funcionalidades/Infraestrutura%20e%20Deploy/docker_vps_traefik.md).

---

## Scripts Disponíveis (`package.json`)

| Script | Comando | Descrição |
| :--- | :--- | :--- |
| `npm start` | `node src/server.js` | Inicia o servidor em produção/uso padrão. |
| `npm run dev` | `node --watch src/server.js` | Inicia o servidor com reinício automático ao editar arquivos do backend. |
| `npm run seed` | `node src/db/seed.js` | Executa o seed idempotente de cartas e NPCs no banco SQLite. |
| `npm run prisma:generate` | `prisma generate` | Gera o `PrismaClient` a partir de `prisma/schema.prisma`. |
| `npm run prisma:push` | `prisma db push` | Sincroniza o schema Prisma com o banco SQLite. |
| `npm run prisma:studio` | `prisma studio` | Abre a interface visual do Prisma para inspecionar os dados do banco. |

---

## Músicas Personalizadas (Opcional)

O jogo já inclui uma trilha **Synthwave Neon** gerada ao vivo via Web Audio API, sem depender de arquivos externos. Se quiser substituí-la por faixas gratuitas próprias em `.mp3` ou `.ogg`, adicione os arquivos na pasta `public/audio/`:

- `battle.mp3` (ou `battle.ogg`) — faixa padrão para qualquer duelo sem tema específico;
- `battle_lv1.mp3` (ou `.ogg`) — tema exclusivo do Duelista Nível 1;
- `battle_lv2.mp3` (ou `.ogg`) — tema exclusivo do Duelista Nível 2;
- `battle_lv3.mp3` (ou `.ogg`) — tema exclusivo do Duelista Nível 3.

Consulte mais detalhes e recomendações de fontes gratuitas em [`public/audio/README.txt`](public/audio/README.txt).

---

## Arquitetura e Estrutura de Pastas

```text
Card-Game-Demo/
├── prisma/
│   └── schema.prisma            # Schema relacional SQLite (User, Card, PlayerCard, PlayerDeckCard, Npc, NpcDeckCard, DuelHistory)
├── src/
│   ├── app.js                   # Configuração do Express, rotas /api e arquivos estáticos
│   ├── server.js                # Bootstrap, execução do seed idempotente e shutdown gracioso
│   ├── db/
│   │   ├── database.js          # Instância do PrismaClient e helpers/mappers
│   │   └── seed.js              # Catálogo inicial (30 cartas), 3 NPCs e pacote inicial
│   ├── middleware/
│   │   └── auth.js              # Assinatura e verificação JWT
│   └── routes/
│       ├── auth.js              # Registro, login e perfil autenticado
│       ├── cards.js             # CRUD completo de cartas (Estúdio de Cartas)
│       ├── deck.js              # Coleção pessoal e salvamento de deck
│       └── duels.js             # Listagem de NPCs, setup de duelo e registro de resultados/recompensas
├── public/
│   ├── index.html               # Marcação das telas (Login, Lobby/Deck, Estúdio e Arena)
│   ├── css/styles.css           # Tema visual Arena Neon e animações 3D/HUD
│   ├── audio/                   # Guia e faixas opcionais (.mp3 / .ogg) para BGM
│   └── js/
│       ├── api.js               # Cliente HTTP para /api/* e gerenciamento de token JWT
│       ├── main.js              # Orquestração da UI, eventos, modais e fluxo de turno
│       ├── data/cards.js        # Instâncias mutáveis de cartas em duelo e modo demo offline
│       ├── engine/
│       │   ├── gameState.js     # Constantes de fases, Reviravolta e estado inicial
│       │   ├── rules.js         # Regras puras do duelo (combate, armadilhas, Reviravolta, vitória)
│       │   └── npcAI.js         # Decisões da IA por perfil (balanced, tactical, aggressive)
│       └── ui/
│           ├── lobby.js         # Lobby, coleção, construtor de deck e seleção de NPCs
│           ├── cardStudio.js    # Interface do Estúdio de Cartas (CRUD)
│           ├── renderer.js      # Renderização da mesa, baralhos visuais, zonas, mãos e HUD
│           ├── vfx.js           # Animações de combate (Canvas 2D + CSS/SVG) e compra 3D
│           ├── sfx.js           # Efeitos sonoros procedurais (Web Audio API)
│           └── bgm.js           # Trilha sonora adaptativa híbrida (Web Audio + HTMLAudioElement)
├── Funcionalidades/             # Documentação por subdomínio das mecânicas e recursos
├── AGENTS.md                    # Guia arquitetural (SOLID), regras de banco e fluxo de desenvolvimento
└── package.json
```

---

## Endpoints da API REST

| Domínio | Método e Rota | Descrição |
| :--- | :--- | :--- |
| **Autenticação** | `POST /api/auth/register` | Cria uma nova conta e entrega o pacote inicial de cartas. |
| **Autenticação** | `POST /api/auth/login` | Autentica o jogador e retorna o token JWT. |
| **Autenticação** | `GET /api/auth/me` | Retorna os dados do jogador autenticado. |
| **Cartas (CRUD)** | `GET /api/cards` | Lista todas as cartas do catálogo global. |
| **Cartas (CRUD)** | `GET /api/cards/:id` | Obtém os detalhes de uma carta específica. |
| **Cartas (CRUD)** | `POST /api/cards` | Cria uma nova carta no catálogo (usuário autenticado). |
| **Cartas (CRUD)** | `PUT /api/cards/:id` | Atualiza uma carta existente (usuário autenticado). |
| **Cartas (CRUD)** | `DELETE /api/cards/:id` | Remove uma carta se não estiver vinculada a decks de NPCs. |
| **Coleção e Deck** | `GET /api/me/collection` | Retorna a coleção e o deck atual do jogador autenticado. |
| **Coleção e Deck** | `PUT /api/me/deck` | Valida (15–20 cartas, máx. 3 cópias) e salva o deck ativo. |
| **Duelos e NPCs** | `GET /api/npcs` | Lista os duelistas NPC com status de desbloqueio e progresso. |
| **Duelos e NPCs** | `GET /api/duels/setup/:npcId` | Carrega o deck do jogador e do NPC escolhido para iniciar o duelo. |
| **Duelos e NPCs** | `POST /api/duels/result` | Registra o resultado do duelo, desbloqueios e recompensas ganhas. |

---

## Documentação Complementar

- **Guia de Desenvolvimento e Arquitetura**: [`AGENTS.md`](AGENTS.md)
- **Índice de Funcionalidades**: [`Funcionalidades/README.md`](Funcionalidades/README.md)
  - [Estúdio de Cartas (CRUD)](Funcionalidades/Cartas%20e%20Deck/crud_de_cartas.md)
  - [Efeitos Especiais de Monstros](Funcionalidades/Regras%20da%20batalha/efeitos_especiais_de_monstros.md)
  - [Painel Admin (React) e Controle de Roles](Funcionalidades/Autenticacao%20e%20Progresso/painel_admin_e_roles.md)
  - [Multiplayer PvP em VPS (WebSocket Autoritativo)](Funcionalidades/Multiplayer/multiplayer_pvp_vps_websocket.md)
  - [Empacotamento Docker para VPS com Traefik](Funcionalidades/Infraestrutura%20e%20Deploy/docker_vps_traefik.md)
  - [Animações de Ataque e Som (Canvas 2D + SFX)](Funcionalidades/Interface%20e%20VFX/animacoes_de_ataque_e_som.md)
  - [Música de Combate (BGM Híbrida)](Funcionalidades/Interface%20e%20VFX/musica_de_combate_bgm.md)
  - [Baralho Visual na Arena](Funcionalidades/Interface%20e%20VFX/baralho_visual_na_arena.md)
  - [Animação de Puxar Cartas](Funcionalidades/Interface%20e%20VFX/animacao_puxar_cartas.md)
