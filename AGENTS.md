# AGENTS.md — Guia de Desenvolvimento do Card Duel (Arena Neon)

Este documento define a arquitetura, os princípios de design, o fluxo de criação de funcionalidades, as regras de documentação e as restrições que qualquer agente de IA (ou desenvolvedor) deve seguir ao trabalhar neste repositório.

---

## 1. Visão Geral e Stack

- **Backend**: Node.js (ESM `"type": "module"`), Express 5, JWT (`jsonwebtoken`), `bcryptjs`, Prisma ORM v6 + SQLite (`data/card_duel.db`).
- **Frontend**: HTML5, CSS3 e JavaScript Vanilla (IIFEs sob o namespace `window.CardDuel`), sem bundler ou framework externo.
- **Idioma padrão**: Toda a interface do usuário, logs de duelo, mensagens de erro da API, comentários relevantes e documentação do projeto devem ser escritos em **português (PT-BR)**.

---

## 2. Mapa da Arquitetura

| Camada | Caminho | Responsabilidade |
| :--- | :--- | :--- |
| **Schema & Banco** | `prisma/schema.prisma` | Modelos relacionais (`User`, `Card`, `PlayerCard`, `PlayerDeckCard`, `Npc`, `NpcDeckCard`, `DuelHistory`) mapeados para SQLite. |
| **Cliente Prisma & Mappers** | `src/db/database.js` | Instancia `PrismaClient` (`createPrismaClient`) e expõe mappers/helpers (`mapCard`, `sanitizeUser`, `sortCards`). |
| **Seed Idempotente** | `src/db/seed.js` | Catálogo oficial de cartas (`SEED_CARDS`), NPCs (`SEED_NPCS`), decks dos NPCs e pacote inicial (`grantStarterPack`). |
| **Middleware Auth** | `src/middleware/auth.js` | Emissão e validação de tokens JWT (`signToken`, `requireAuth`). |
| **Rotas da API** | `src/routes/{auth,deck,duels}.js` | Endpoints REST separados por domínio: autenticação, coleção/deck e progressão/duelos. |
| **Bootstrap Servidor** | `src/app.js`, `src/server.js` | Montagem do Express (`createApp(prisma)`), inicialização, seed automático e shutdown gracioso. |
| **Cliente HTTP** | `public/js/api.js` | Chamadas `fetch` para `/api/*` e gestão do token no `localStorage`. |
| **Dados Demo / Instância** | `public/js/data/cards.js` | Criação de instâncias mutáveis de cartas (`createCardInstance`, `buildDeckInstances`) e dados demo offline. |
| **Estado do Duelo** | `public/js/engine/gameState.js` | Constantes (`PHASES`, `TWIST_OPTIONS`, `TWIST_INTERVAL`) e criação do estado inicial (`createInitialState`). |
| **Regras Puras** | `public/js/engine/rules.js` | Toda a lógica de regras, combate, armadilhas, Reviravolta e vitória/derrota (sem acesso ao DOM). |
| **Inteligência Artificial** | `public/js/engine/npcAI.js` | Decisões do NPC por perfil (`balanced`, `tactical`, `aggressive`), escolha de cartas, armadilhas e Reviravolta. |
| **UI Lobby & Deck** | `public/js/ui/lobby.js` | Login/cadastro, coleção, construtor de deck e seleção/desbloqueio de oponentes NPC. |
| **Renderização da Arena** | `public/js/ui/renderer.js` | Atualização do DOM da mesa, zonas, mãos, HUDs, inspetor e histórico. |
| **Efeitos Visuais** | `public/js/ui/vfx.js` | Animações de ataque, magia, armadilha, invocação e Reviravolta. |
| **Orquestração UI** | `public/js/main.js` | Eventos de clique/hover/mouseout, modais e integração entre engine, VFX, renderer e API. |
| **Estilos & Marcação** | `public/index.html`, `public/css/styles.css` | Estrutura HTML das telas e tema visual **Arena Neon**. |

---

## 3. Princípios Arquiteturais e SOLID

Todas as novas implementações e refatorações devem respeitar os princípios **SOLID** adaptados à arquitetura JavaScript/Node do projeto:

1. **S — Princípio da Responsabilidade Única (SRP)**
   - Cada módulo possui um papel único e bem delimitado:
     - `rules.js` contém apenas regras e transições de estado (nunca manipula `document` ou `window.alert`).
     - `npcAI.js` apenas lê o estado visível e decide ações/slots (nunca aplica mutações de combate diretamente).
     - `renderer.js` apenas projeta o estado atual no DOM; `vfx.js` cuida apenas de efeitos visuais transitórios; `main.js` coordena interações e modais.
     - No backend, `src/routes/auth.js`, `src/routes/deck.js` e `src/routes/duels.js` são separados por contexto de negócio.

2. **O — Princípio Aberto/Fechado (OCP)**
   - Novas cartas, efeitos, opções de Reviravolta ou duelistas devem ser adicionados preferencialmente por extensão de estruturas declarativas e tabelas de despacho (ex.: `SEED_CARDS`, `SEED_NPCS`, `TWIST_OPTIONS`, perfis em `aiProfile`, pesos de recompensa por nível), evitando espalhar `if/else` rígidos pelo código.

3. **L — Princípio da Substituição de Liskov (LSP)**
   - Entidades de um mesmo contrato devem ser intercambiáveis:
     - Todas as cartas (vindas da API via `mapCard` ou de `cards.js`) devem obedecer ao mesmo formato de propriedades (`id`, `code`, `name`, `type`, `rarity`, `icon`, `desc`, etc.).
     - Todos os NPCs devem seguir o mesmo contrato de perfil (`id`, `code`, `name`, `title`, `avatar`, `level`, `aiProfile`, `startingLp`, `deck`).
     - Funções de banco que recebem `tx` (como `grantStarterPack`) devem funcionar de forma equivalente com `prisma` ou com o client transacional `prisma.$transaction`.

4. **I — Princípio da Segregação de Interfaces (ISP)**
   - Evite interfaces inchadas:
     - `runNpcTurn(state, callbacks)` aceita apenas os callbacks necessários ao chamador (permitindo execução headless em testes Node sem fornecer callbacks de VFX/DOM).
     - Endpoints da API devem retornar apenas os campos necessários ao fluxo da tela (sem vazar `passwordHash` ou detalhes internos do oponente antes do permitido).

5. **D — Princípio da Inversão de Dependência (DIP)**
   - Módulos de alto nível não devem instanciar dependências concretas de infraestrutura internamente:
     - `createApp(prisma)` e `create*Router(prisma)` recebem o cliente Prisma injetado por parâmetro, permitindo rodar testes automatizados com um banco SQLite isolado e temporário.
     - Módulos do frontend comunicam-se pelas interfaces registradas em `root.CardDuel.*` e injeção de callbacks, em vez de acoplamento rígido entre UI e engine.

---

## 4. Fluxo de Criação de Funcionalidades (Adaptativo)

O agente deve adaptar o processo conforme a complexidade do pedido:

### A. Ajustes Simples e Correções Pontuais
Para correções de bug claras, ajustes visuais simples ou pequenas melhorias sem ambiguidade:
- Investigue os arquivos afetados, aplique a correção respeitando o padrão existente e execute a verificação adequada.

### B. Novas Funcionalidades e Mecânicas (Estilo `/grill-me`)
Para qualquer nova funcionalidade, regra de batalha, tipo de carta, progressão ou recurso de interface:
1. **Explorar primeiro**: leia os arquivos relevantes do projeto antes de fazer perguntas cujas respostas já estão no código.
2. **Alinhar requisitos (uma pergunta por vez)**: esclareça todas as ramificações de design, regras de negócio, casos de borda e experiência visual usando perguntas objetivas, sempre indicando uma **opção recomendada**.
3. **Confirmar especificação**: antes de editar o código, apresente um resumo objetivo do que será construído e peça confirmação ao usuário.
4. **Implementar em camadas**:
   - Banco/Schema (`prisma/schema.prisma`, `src/db/seed.js`) → API (`src/routes/`) → Engine (`gameState.js`, `rules.js`, `npcAI.js`) → Interface (`index.html`, `renderer.js`, `vfx.js`, `main.js`, `lobby.js`, `styles.css`).
5. **Documentar na pasta `Funcionalidades/`**: crie/atualize o arquivo Markdown da funcionalidade (regra obrigatória abaixo).
6. **Verificar**: rode checagem de sintaxe e testes automatizados antes de concluir.

---

## 5. Documentação Obrigatória na Pasta `Funcionalidades/`

**Regra obrigatória:** Toda nova funcionalidade criada no projeto **deve** ser documentada dentro da pasta `Funcionalidades/` na raiz do repositório, organizada por **subdomínio**, no formato:

```text
Funcionalidades/<Subdominio>/<nome_funcionalidade>.md
```

**Exemplos:**
- `Funcionalidades/Regras da batalha/regra_a.md`
- `Funcionalidades/Regras da batalha/modo_defesa_oculto.md`
- `Funcionalidades/Regras da batalha/reviravolta_d10.md`
- `Funcionalidades/Duelistas e IA/duelistas_niveis_e_desbloqueio.md`
- `Funcionalidades/Cartas e Deck/construtor_de_deck.md`
- `Funcionalidades/Autenticacao e Progresso/login_e_recompensas.md`
- `Funcionalidades/Interface e VFX/efeitos_de_combate.md`

### Estrutura recomendada para cada arquivo `.md`
Cada arquivo de funcionalidade deve conter:
1. **Objetivo**: resumo claro do que a funcionalidade faz e por que existe.
2. **Regras de Negócio**: condições, limites, cálculos, probabilidades e casos de borda.
3. **Fluxo / UX**: como o jogador interage na tela (modais, botões, feedbacks, logs).
4. **Arquivos Impactados**: lista de módulos do backend/frontend/schema que implementam a funcionalidade.
5. **Critérios de Verificação**: cenários que devem ser testados para garantir que a funcionalidade continua funcionando.

Se um subdomínio adequado ainda não existir, crie a subpasta correspondente dentro de `Funcionalidades/` mantendo nomes claros em português.

---

## 6. Regras para Mecânicas de Jogo e UI

- **Engine pura e testável**: `public/js/engine/rules.js` e `public/js/engine/gameState.js` devem rodar tanto no navegador quanto em ambiente Node (`vm`) sem depender de DOM.
- **IA justa (anti-trapaça)**: `npcAI.js` **não pode** ler `atk`/`def`/nome de monstros com `faceDown === true` nem cartas da mão do jogador quando `Rules.isHandRevealed(state, 'player')` for `false`.
- **Integração completa de cartas e efeitos**: toda nova carta ou efeito adicionado em `src/db/seed.js` deve possuir suporte correspondente em `rules.js`, `vfx.js`, `npcAI.js` e UI (sem efeitos "mortos").
- **Consistência visual**: siga o tema **Arena Neon** em `public/css/styles.css` (variáveis de cor existentes para Monstros, Magias, Armadilhas e destaques).

---

## 7. Regras de Banco de Dados (Prisma + SQLite) e Restrições

- **Proibido sem aprovação explícita do usuário**:
  - Executar comandos destrutivos contra `data/card_duel.db` (como `npx prisma db push --force-reset`, `npx prisma migrate reset`, `DROP TABLE` ou remoção de colunas com dados existentes).
- **Mudanças de schema seguras**:
  - Novos campos em `prisma/schema.prisma` devem ter valores padrão (`@default(...)`) ou estratégia de migração que preserve usuários, inventários, decks e histórico de duelos existentes.
- **Seed idempotente**:
  - `src/db/seed.js` deve sempre usar `upsert` e verificações seguras para poder ser executado repetidamente (`npm run seed` ou startup do servidor) sem duplicar cartas, NPCs ou sobrescrever decks configurados.
- **Isolamento de testes**:
  - Testes automatizados de API devem rodar exclusivamente contra bancos SQLite temporários (ex.: `data/test_*.db`), removendo o arquivo temporário ao final da execução.

---

## 8. Checklist Obrigatório de Verificação

Antes de considerar qualquer tarefa concluída, verifique todos os itens aplicáveis:

- [ ] **Sintaxe JS**: executar `node --check` em todos os arquivos `.js` modificados.
- [ ] **Prisma & Seed** (se houve alteração em schema ou catálogo): executar `npx prisma db push`, `npx prisma generate` e `npm run seed`, conferindo integridade de `data/card_duel.db`.
- [ ] **Testes de Regras e IA**: executar testes automatizados em Node validando a nova mecânica e garantindo ausência de regressão nas regras existentes.
- [ ] **Testes de API** (se houve alteração de rota/banco): validar endpoints em banco temporário isolado e limpar arquivos temporários depois.
- [ ] **Documentação**: para novas funcionalidades, criar/atualizar o respectivo arquivo em `Funcionalidades/<Subdominio>/<nome_funcionalidade>.md`.
- [ ] **Controle de Versão (Git)**: após concluir e verificar a implementação, executar `git add .` e `git commit -m "<descrição objetiva em PT-BR>"` para registrar o histórico no repositório.

---

## 9. Controle de Versão (Git)

- **Commit obrigatório após implementação**: após concluir qualquer implementação e passar por todo o checklist de verificação acima, execute:
  - `git add .`
  - `git commit -m "<tipo>: <descrição clara em PT-BR>"` (ex.: `feat:`, `fix:`, `docs:`, `refactor:`)
- **Higiene antes do commit**: confira previamente com `git status` que nenhum arquivo temporário de teste (como bancos `data/test_*.db`) ou dado sensível fora do `.gitignore` está sendo incluído.
- **Push apenas sob demanda (padrão)**: não execute `git push` automaticamente, salvo quando o usuário solicitar explicitamente — com exceção da regra do Gemini CLI abaixo.
- **Push automático no Gemini CLI**: caso esteja utilizando o **Gemini CLI**, após o commit obrigatório, efetue automaticamente `git push origin main` (`git push main`).
