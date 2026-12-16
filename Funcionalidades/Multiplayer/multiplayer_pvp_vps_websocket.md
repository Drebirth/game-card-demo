# Multiplayer PvP em VPS (WebSocket Autoritativo)

> **Status**: Implementado (Servidor WebSocket Autoritativo via `ws` + Cliente PvP no Lobby/Arena)

---

## 1. Objetivo

Habilitar duelos **PvP 1 vs 1 em tempo real** entre dois jogadores conectados a uma **VPS** utilizando **Servidor Autoritativo via WebSocket (`ws`)**, reaproveitando a engine pura já existente do projeto (`public/js/engine/gameState.js` e `public/js/engine/rules.js`) diretamente no Node.js.

---

## 2. Comparativo Técnico: P2P (WebRTC) vs WebSocket Autoritativo na VPS

Como um jogo de cartas em turnos troca mensagens pequenas em intervalos de segundos, uma VPS básica (**1 vCPU / 1 GB RAM**) comporta centenas de partidas simultâneas (~20–40 KB de RAM por sala), tornando o modelo **WebSocket Autoritativo** superior ao P2P:

| Critério | P2P (WebRTC) | WebSocket Autoritativo na VPS |
| :--- | :--- | :--- |
| **Conectividade (4G / Wi-Fi corporativo)** | Pode falhar em ~15–20% das redes (NAT simétrico) sem servidor TURN pago | **Funciona em ~99,9%** via HTTPS/WSS na porta 443 padrão |
| **Anti-cheat e cartas ocultas** | O navegador do Host detém o estado completo na memória (vulnerável a DevTools) | **100% seguro**: apenas a VPS conhece mão, baralho e cartas `faceDown` |
| **Ranking, histórico e recompensas** | Inseguro (Host pode forjar resultado) | **Confiável**: a VPS valida todas as jogadas e grava no banco Prisma |
| **Queda / Reconexão (F5 ou troca de rede)** | Queda do Host encerra o duelo | Jogador reconecta com o JWT e retoma o estado salvo em RAM |
| **Matchmaking (fila aleatória)** | Exige servidor coordenador de qualquer forma | Nativo por fila em memória na própria VPS |
| **Consumo e complexidade** | Alta (SDP Offer/Answer, ICE, STUN/TURN, eleição de Host) | **Baixa** (1 pacote `ws` compartilhando o mesmo servidor HTTP do Express) |

---

## 3. Arquitetura e Regras de Negócio

### Fluxo de Comunicação

```mermaid
sequenceDiagram
    participant A as Jogador A (Navegador)
    participant VPS as VPS (Express + ws + rules.js + Prisma)
    participant B as Jogador B (Navegador)

    A->>VPS: WSS /ws (JWT) - Criar sala ou entrar na fila
    B->>VPS: WSS /ws (JWT) - Entrar por codigo ou parear
    VPS->>VPS: Carrega decks no Prisma e inicia State + Rules
    VPS-->>A: STATE_SYNC (visao sanitizada do Jogador A)
    VPS-->>B: STATE_SYNC (visao sanitizada do Jogador B)
    A->>VPS: Acao (ex: DECLARE_ATTACK slot 0 -> slot 1)
    VPS-->>B: TRAP_PROMPT (se B tiver armadilha pronta, timer 20s)
    B->>VPS: TRAP_DECISION (slot ou pular)
    VPS->>VPS: Valida e executa Rules.resolveAttack
    VPS-->>A: STATE_SYNC + VFX_EVENT
    VPS-->>B: STATE_SYNC + VFX_EVENT
```

### Regras Principais

1. **Autenticação no Handshake WebSocket (`/ws`)**:
   - O cliente conecta enviando o token **JWT** já emitido por `/api/auth/login` ou `/api/auth/register`.
   - Conexões sem token válido são rejeitadas imediatamente (`401`/fechamento do socket).
   - Impede que o mesmo usuário entre contra si mesmo na mesma sala.

2. **Modos de Entrada**:
   - **Sala Privada com Código**: Host cria uma sala e recebe código curto de **6 caracteres** (ex.: `A7K9P2`), com expiração automática (TTL de inatividade, ex.: 5 minutos) caso ninguém entre.
   - **Fila de Matchmaking (opcional)**: pareamento automático entre jogadores aguardando duelo PvP.

3. **Visão Espelhada e Sanitizada por Jogador (`buildPlayerView`)**:
   - A arena atual (`renderer.js` e `vfx.js`) renderiza sempre `players.player` embaixo (jogador local) e `players.npc` em cima (oponente).
   - Para o Jogador A (`player`), o servidor envia a visão direta; para o Jogador B (`npc`), o servidor **espelha** `player` ↔ `npc`.
   - **Sanitização rigorosa (anti-trapaça)**:
     - Mão do oponente é enviada apenas como quantidade/placeholders (a menos que `Rules.isHandRevealed(state, ownerKey)` seja verdadeiro);
     - Monstros em Defesa oculta (`faceDown === true`) e cartas baixadas na zona de Magia/Armadilha do oponente são enviadas sem `name`, `atk`, `def`, `effectType`, `specialEffect` ou `desc`;
     - O baralho envia apenas o tamanho (`deckCount` / array de placeholders de mesmo comprimento) para manter o contador visual sem vazar a ordem das cartas.

4. **Fluxo Assíncrono de Armadilhas**:
   - Quando um jogador declara ataque e o defensor possui armadilhas prontas (`Rules.getReadyTraps`), a sala entra em estado de espera (`awaitingTrap`) e envia `TRAP_PROMPT` ao defensor com prazo configurável (recomendado: **20 segundos**).
   - O atacante visualiza status `"Aguardando resposta do oponente..."`.
   - Se o defensor escolher uma armadilha ou recusar — ou se o timer expirar — o servidor executa `Rules.resolveAttack` e envia `STATE_SYNC` + `VFX_EVENT` espelhados para os dois clientes.

5. **Reviravolta (d10) e Efeitos Especiais**:
   - O sorteio do d10 (`Rules.resolveTwist`) e o disparo de efeitos especiais (`specialEvents`) acontecem exclusivamente na VPS.
   - Caso a vantagem `recover_graveyard` exija escolha do jogador beneficiado, o servidor envia o prompt de escolha de cemitério ao beneficiado e aguarda `TWIST_GRAVEYARD_PICK` antes de liberar o turno.
   - Os dois jogadores recebem o mesmo resultado do dado e pacotes `VFX_EVENT` para animar em sincronia.

6. **Desconexão, Reconexão e W.O.**:
   - Heartbeat periódico (`PING` / `PONG`) detecta quedas de rede.
   - Ao desconectar em meio a um duelo, a sala permanece ativa em RAM por uma **janela de reconexão** (ex.: **30 segundos**).
   - Se o jogador reconectar com seu JWT antes do prazo, recebe imediatamente o `STATE_SYNC` atual e continua a partida; se não retornar (ou clicar em *Render-se*), o adversário vence por W.O.

7. **Persistência e Proteção Contra Farm**:
   - Duelos em andamento vivem apenas na **RAM da VPS** (`Map` de salas).
   - No início da partida, a VPS lê e valida os decks salvos de ambos os jogadores no SQLite via Prisma (15–20 cartas).
   - Ao fim da partida, grava resultado/estatísticas conforme a política de recompensas definida (recomendado: duelo amistoso ou placar PvP separado sem farm de cartas entre contas).

---

## 4. Fluxo e UX

- **No Lobby (`view-lobby`)**:
  - Card/botão **Duelo PvP (Online 1v1)** abrindo modal com as opções:
    - **Criar Sala**: gera código de 6 caracteres com botão *Copiar Código* e indicador *Aguardando oponente...*.
    - **Entrar com Código**: campo para digitar o código da sala e conectar.
    - *(Opcional)* **Buscar Partida Aleatória**: entra na fila de pareamento.
- **Na Arena (`view-arena`)**:
  - Rótulos dinâmicos para `mode === 'p2p'`: `"TURNO DO OPONENTE"` no lugar de `"TURNO DO NPC"`, avatar/nome do oponente real, badge de sala/conexão e timer regressivo no modal de Armadilha.
  - Ações do jogador bloqueadas fora do próprio turno ou enquanto `awaitingTrap` estiver ativo.
  - Ao término do duelo: opção de **Pedir Revanche** (com aceite do oponente) ou **Voltar ao Lobby**.

---

## 5. Arquivos Impactados (Plano por Camadas — SOLID)

### Backend
- **`src/ws/engineHost.js` *(Novo)***: carrega os módulos puros do frontend (`public/js/data/cards.js`, `public/js/engine/gameState.js`, `public/js/engine/rules.js`) em contexto isolado Node (`vm`) para execução autoritativa sem duplicar regras.
- **`src/ws/pvpSession.js` *(Novo)***: máquina de estados da partida PvP (handshake de decks, turnos, `buildPlayerView`, timeout de armadilhas, Reviravolta, reconexão, revanche e W.O.).
- **`src/ws/pvpServer.js` *(Novo)***: servidor `ws` anexado ao servidor HTTP, autenticação JWT no upgrade, gerência de salas em memória (`Map`), fila opcional de matchmaking e heartbeat.
- **`src/server.js` *(Modificar)***: inicializar `attachPvpWebSocketServer(server, prisma)` compartilhando a mesma porta HTTP do Express e encerramento gracioso no shutdown.
- **`prisma/schema.prisma` *(Opcional / Modificar)***: caso haja registro de histórico PvP (`pvpWins`, `pvpLosses` ou relação opcional em `DuelHistory`).

### Frontend
- **`public/js/net/pvpClient.js` *(Novo)***: cliente WebSocket (`/ws`) com reconexão automática, envio de comandos tipados, heartbeat e despacho de eventos para a UI.
- **`public/js/engine/gameState.js` *(Modificar)***: adicionar `mode: 'pve' | 'p2p'`, `startingPlayer` e metadados de sessão PvP no estado inicial.
- **`public/js/ui/lobby.js` e `public/index.html` *(Modificar)***: adicionar modal e controles de sala PvP (*Criar Sala*, *Entrar com Código*, status de espera).
- **`public/js/ui/renderer.js` e `public/css/styles.css` *(Modificar)***: adaptar textos de turno, indicador de status/conexão, timer de armadilha e estilos do modal PvP no tema Arena Neon.
- **`public/js/main.js` *(Modificar)***: rotear ações da arena por `state.mode` (`pve` local vs `p2p` enviando comandos ao servidor e reproduzindo `STATE_SYNC` + `VFX_EVENT`), bloqueando *Novo Duelo* solo e habilitando revanche/rendição.

---

## 6. Infraestrutura Recomendada na VPS

- **Proxy Reverso (HTTPS / WSS na porta 443)**:
  - **Caddy** (SSL/TLS automático com Let's Encrypt e suporte nativo a WebSocket) ou **Nginx** com `Upgrade` / `Connection: upgrade` encaminhando `/` e `/ws` para `127.0.0.1:3000`.
- **Gerenciador de Processo**: **PM2** ou **systemd** executando `node src/server.js` (instância única, já que as salas ficam na RAM do processo).
- **Banco de Dados**: SQLite atual com `PRAGMA journal_mode = WAL;` atende centenas de jogadores concorrentes com folga; caso escale para múltiplas instâncias, migrar o `datasource` do Prisma para PostgreSQL e adicionar adapter Redis para salas.

---

## 7. Decisões Aplicadas

1. **Modos de pareamento**: implementados **ambos** — **Salas Privadas por Código (6 caracteres)** e **Fila Aleatória (Matchmaking)**.
2. **Recompensas PvP**: duelos PvP são **amistosos** com suporte a **Revanche rápida** entre os participantes (evitando farm indevido de cartas).
3. **Timeouts**: aplicado limite de **20 segundos** para decisão no modal de Armadilha e janela de **30 segundos** para reconexão após queda antes de declarar W.O.

---

## 8. Critérios de Verificação

1. **Sintaxe JS**: `node --check` em todos os arquivos novos e modificados do backend e frontend.
2. **Testes Unitários de Sanitização (`pvpSession.js`)**: comprovar que `buildPlayerView` nunca expõe cartas da mão oculta, cartas `faceDown` ou ordem do baralho do adversário.
3. **Testes de Integração WebSocket em Node**: simular dois clientes reais (`ws`) em servidor de teste com banco SQLite temporário executando handshake JWT, criação/entrada de sala, invocação, defesa oculta, ataque com `TRAP_PROMPT` / `TRAP_DECISION`, Reviravolta d10, efeito especial, reconexão após queda e vitória por W.O.
4. **Regressão PvE**: validar que todos os testes existentes de campanha contra NPCs, CRUD de cartas e regras puras continuam passando integralmente.
5. **Verificação Manual**: abrir duas sessões distintas no navegador (duas contas), duelar ponta a ponta via `/ws` e confirmar sincronia visual e sonora dos efeitos.
