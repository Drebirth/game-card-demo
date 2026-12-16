# Animações Avançadas de Ataque e Efeitos Sonoros

## Objetivo
Dar peso visual e feedback sonoro ao combate do Card Duel, combinando animações CSS/SVG com renderização 2D em `<canvas>` sob demanda e síntese de áudio via Web Audio API sem depender de bibliotecas ou arquivos externos.

## Regras de Negócio
- **Velocidade de animação (`1x` / `2x`)**:
  - Controlada por `VFX.getSpeedMultiplier()`, `VFX.toggleSpeed()` e `VFX.scaleMs(ms)`.
  - Preferência persistida em `localStorage` (`card_duel_vfx_speed`).
  - Também acelera as pausas do turno do NPC quando `delay: ms => VFX.wait(ms)` é injetado em `NpcAI.runNpcTurn`.
- **Áudio procedural (`CardDuel.SFX`)**:
  - Sintetizado em tempo real via `AudioContext` (sem assets `.mp3`/`.wav`).
  - Preferência de mudo persistida em `localStorage` (`card_duel_sfx_muted`).
  - Degrada com segurança (no-op silencioso) em ambientes sem `AudioContext` ou `localStorage` (como testes headless em Node).
- **Canvas 2D sob demanda**:
  - O `<canvas class="vfx-canvas">` dentro de `#vfx-layer` mantém `pointer-events: none` e executa `requestAnimationFrame` somente enquanto houver partículas, estilhaços ou raios ativos na fila.
- **Segurança contra interrupção**:
  - Em qualquer cancelamento de duelo (`isStale()` ou `VFX.clearAll()`), clones temporários, animações de PV e classes `.vfx-card-hidden` são limpos imediatamente.

## Fluxo e UX
1. **Avanço (*Dash*) e Raio**: ao iniciar o ataque, um clone da carta atacante recua brevemente, dispara em direção ao alvo acompanhado por um raio elétrico no `<canvas>` e som *whoosh*.
2. **Armadilha (se ativada)**: toca alerta sonoro, exibe o banner da armadilha e dispara os efeitos correspondentes; se o ataque for anulado, o atacante retorna sem golpear.
3. **Flip 3D em Defesa Oculta**: se o alvo estiver em modo Defesa virado para baixo e o ataque não for anulado, um card 3D executa a rotação de revelação (`DEF`) antes do choque.
4. **Hitstop e Impacto**: breve congelamento (`~75ms`) no ponto de impacto seguido de corte diagonal SVG (*Slash*) e explosão de faíscas (com intensidade extra em Ataques Diretos ou monstros com `ATK >= 2400`).
5. **Escudo no Recuo (`ATK < DEF`)**: quando o atacante sofre dano de recuo contra Defesa maior, uma barreira azul surge no defensor e reflete o choque de volta com som metálico.
6. **Estilhaço (*Shatter*) e PV animado**: monstros destruídos exibem efeito de dissolução glitch + estilhaços neon no `<canvas>`; os PV fazem contagem regressiva suave enquanto `.lp-bar-trail` acompanha a queda com atraso.
7. **Controles na barra superior**: botões `⚡ 1x`/`⚡ 2x` e `🔊`/`🔇` ficam acessíveis durante todo o duelo.

## Arquivos Impactados
- `public/js/ui/sfx.js` — módulo de síntese de áudio via Web Audio API.
- `public/js/ui/vfx.js` — motor híbrido CSS/SVG + `<canvas>` 2D, controle de velocidade `1x/2x` e animações de ataque/PV.
- `public/js/ui/renderer.js` — atualização simultânea de `#npc-lp-trail` e `#player-lp-trail`.
- `public/js/engine/npcAI.js` — enriquecimento de `preSnapshot` (`attackerCard`, `targetCard`, `targetWasFaceDown`).
- `public/js/main.js` — passagem de `state` para `playAttackBefore`, injeção de `delay` escalado e botões de velocidade/som.
- `public/index.html` e `public/css/styles.css` — inclusão de `sfx.js`, botões na topbar, trilhas de PV e keyframes de combate.

## Critérios de Verificação
- `node --check` sem erros em todos os módulos JS modificados.
- Testes headless em Node validando `SFX` (`toggleMute`, `isMuted` e chamadas seguras sem `AudioContext`) e `VFX` (`toggleSpeed`, `scaleMs`, `playAttackBefore`/`playAttackAfter`/`clearAll` sem DOM).
- Execução completa das suítes existentes (`test_ai_levels.mjs`, `test_defense_mode.mjs`, `test_twist.mjs`) sem regressões.
