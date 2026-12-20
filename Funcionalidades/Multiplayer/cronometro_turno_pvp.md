# Cronômetro de Turno no Modo PvP

## Objetivo
Garantir ritmo competitivo e evitar partidas travadas por inatividade (AFK) no modo **PvP online**, aplicando um limite autoritativo de **60 segundos por turno** no servidor WebSocket com pausa justa durante decisões de resposta e derrota por W.O. após inatividade repetida.

---

## Regras de Negócio

1. **Duração e reset por turno**:
   - Cada turno PvP possui **60 segundos** (`turnTimeoutMs = 60000`, configurável em testes).
   - Ao iniciar a partida ou passar a vez (manualmente via `END_TURN` ou automaticamente por timeout), o cronômetro é **resetado para 60s cheios** para o novo jogador ativo.
2. **Autoridade no servidor (`src/ws/pvpSession.js`)**:
   - O relógio oficial roda exclusivamente no servidor e envia `state.pvp.turnTimer` em todo `MATCH_START`, `STATE_SYNC` e `ROOM_REJOINED`:
     - `durationMs`, `remainingMs`, `paused`, `pauseReason`, `activeSeat`, `consecutiveTimeouts`, `maxConsecutiveTimeouts`.
3. **Pausa automática durante decisões bloqueantes**:
   - Quando um ataque abre janela de **Armadilha** (`pendingTrap`, 20s), o cronômetro do turno pausa com `pauseReason = 'trap'` e retoma com o tempo restante após a decisão ou timeout da armadilha.
   - Quando uma Reviravolta abre escolha de **Cemitério** (`pendingGraveyard`, 20s), o cronômetro pausa com `pauseReason = 'graveyard'` e a seleção possui timeout próprio de 20s; ao expirar, o servidor resgata automaticamente a melhor carta (`pickBestGraveyardCardIndex`) e retoma o relógio do turno.
4. **Timeout e proteção anti-AFK (W.O.)**:
   - Quando o tempo expira sem ação, o turno passa automaticamente (`Rules.endTurn`), é emitido o evento `TURN_TIMEOUT` para ambos os clientes e o log registra a passagem automática com contagem (`1/3`, `2/3`...).
   - Qualquer ação manual válida do jogador ativo zera seu contador de timeouts consecutivos.
   - Ao atingir **3 timeouts consecutivos sem nenhuma ação manual** (`maxConsecutiveTimeouts = 3`), o duelo encerra por **W.O.** com vitória do oponente.

---

## Fluxo / UX
- Na `.control-bar` (visível tanto no **Desktop** quanto no **Mobile**), o badge `#pvp-turn-timer` é exibido ao lado de `#turn-status-pill` (`SEU TURNO` / `TURNO OPONENTE`):
  - Normal: `⏱ 45s`
  - Pausado: `⏸ 38s` (destaque âmbar com tooltip do motivo)
  - Aviso (`15s` a `11s`): destaque âmbar
  - Crítico (`≤ 10s`): destaque vermelho pulsante
- Nos últimos `5s` do turno do próprio jogador, toca um bipe discreto (`SFX.playTimerTick`).
- Ao ocorrer timeout, toca sinal sonoro descendente (`SFX.playTurnTimeout`), fecha modais transitórios de ação/Reviravolta e exibe aviso temporário na barra de controle.
- O modal de Cemitério (`#graveyard-modal`) exibe o contador regressivo `#graveyard-modal-timer` no PvP.

---

## Arquivos Impactados
- `src/ws/pvpServer.js` (repassa `turnTimeoutMs`, `graveyardTimeoutMs`, `maxConsecutiveTimeouts`)
- `src/ws/pvpSession.js` (lógica autoritativa de início, reset, pausa, retomada, timeout, W.O. e auto-escolha de cemitério)
- `public/js/ui/sfx.js` (`playTimerTick`, `playTurnTimeout`)
- `client/src/types/duel.ts` (`PvpTurnTimer`, campos em `PvpMeta` e `SFX`)
- `client/src/components/duel/ControlBar.tsx` (renderização e contagem suave de `#pvp-turn-timer`)
- `client/src/components/duel/DuelModals.tsx` (`#graveyard-modal-timer`)
- `client/src/pages/DuelPage.tsx` (listener `TURN_TIMEOUT`, fechamento de modais obsoletos no `STATE_SYNC` e `timeoutMs` no `GRAVEYARD_PROMPT`)
- `public/css/styles.css` e `public/css/mobile/arena.css` (estilos de `.turn-timer-pill` e `@keyframes timerPulse`)
- `client/src/services/duelEngineLoader.ts` (cache-busting)

---

## Critérios de Verificação
1. `MATCH_START` entrega `state.pvp.turnTimer` com `durationMs` configurado e `paused: false`.
2. Timeout passa a vez automaticamente, reseta o cronômetro do novo jogador e emite `TURN_TIMEOUT`.
3. Ação manual válida zera `consecutiveTimeouts`.
4. 3 timeouts consecutivos do mesmo jogador encerram a partida por W.O. (`winner = oponente`).
5. Janelas de Armadilha e Cemitério pausam o cronômetro e o retomam após resolução/timeout.
6. Build React (`npm run client:build`), testes de engine/rotas (`npm test`) e E2E PvP (`npm run test:e2e`) passam sem regressão.
