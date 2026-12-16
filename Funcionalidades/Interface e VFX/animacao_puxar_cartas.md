# Animação de Puxar Cartas do Baralho

## Objetivo
Dar fluidez e impacto tátil a todas as compras de cartas do duelo, animando cada carta saindo do baralho visual em trajetória curva com Flip 3D até pousar na mão correspondente, acompanhada por som sintético de carta deslizando.

## Regras de Negócio
- **Momentos animados**:
  1. **Abertura do duelo (`VFX.playOpeningDeal`)**: distribui as 5 cartas iniciais de ambos os duelistas em cadência rápida de *dealer*.
  2. **Compra de turno (`VFX.playDrawAnimation`)**: dispara na virada de turno quando `Rules.endTurn(state)` retorna `drawnBy` (tanto na vez do NPC quanto na vez do Jogador).
  3. **Reviravolta (+3 Cartas)**: dispara em sequência curta (`draw_3`) para cada carta comprada (`result.effectData.drawnCount`).
- **Visibilidade e anti-spoiler**:
  - Cartas compradas pelo **Jogador** (ou pelo **NPC** quando a mão do NPC está revelada) executam Flip 3D (`rotateY(0deg -> 180deg)`) revelando a frente ao pousar na mão.
  - Cartas compradas pelo **NPC** com mão oculta voam viradas para baixo sem revelar a frente.
- **Velocidade e interrupção segura**:
  - Toda duração usa `VFX.scaleMs`, respeitando `1x` e `2x`.
  - Blocos `finally` e `VFX.clearAll()` garantem a remoção de `.vfx-card-hidden` e clones voadores mesmo se o jogador reiniciar o duelo ou sair para o Lobby no meio da animação.

## Fluxo e UX
1. A carta recém-comprada é renderizada no slot da mão já oculta (`.vfx-card-hidden`) para reservar sua posição exata.
2. Um clone 3D (`.vfx-draw-card`) parte de `#player-deck-pile` ou `#npc-deck-pile` com som `SFX.playCardDraw()`.
3. O clone percorre uma curva quadrática suave até o slot de destino, ajustando tamanho e girando em 3D quando revelável.
4. Ao pousar, o clone é removido e a carta real aparece com pulso suave (`.vfx-card-landed`).

## Arquivos Impactados
- `public/js/ui/sfx.js` — efeito sonoro `playCardDraw()`.
- `public/js/engine/rules.js` — retorno de `drawnBy` e `drawnCard` em `endTurn`.
- `public/js/engine/npcAI.js` — callback opcional `onAfterDraw` ao encerrar o turno do NPC.
- `public/js/ui/vfx.js` — `playDrawAnimation` e `playOpeningDeal`.
- `public/js/main.js` — disparo nas aberturas de duelo, viradas de turno e Reviravolta `draw_3`.
- `public/css/styles.css` — classes 3D `.vfx-draw-card`, `.vfx-draw-inner`, `.vfx-draw-face` e `.vfx-card-landed`.

## Critérios de Verificação
- `node --check` sem erros em todos os arquivos JS modificados.
- Testes em Node validando `drawnBy`/`drawnCard` em `Rules.endTurn`, invocação de `onAfterDraw` em `NpcAI.runNpcTurn`, e execução headless segura de `SFX.playCardDraw()`, `VFX.playDrawAnimation` e `VFX.playOpeningDeal`.
- Reexecução de todas as suítes de regressão sem falhas.
