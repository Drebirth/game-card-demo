# Holograma 3D de Ataque

> **Status:** Implementada.

## Objetivo
Projetar um **holograma 3D estilizado** a partir da arte oficial da carta atacante no momento do combate, elevando a sensação de impacto visual no tema **Arena Neon** sem depender de bibliotecas externas (Three.js/bundler) e mantendo 60 fps em desktop e mobile.

---

## Regras de Negócio e Escopo

- **Momento de ativação**:
  - Disparado exclusivamente durante a sequência de ataque (`VFX.playAttackBefore`), sobre o slot do monstro atacante (`#player-monster-zone` ou `#npc-monster-zone`).
  - Funciona tanto para ataques contra monstros quanto para ataques diretos aos LP, nos modos **vs NPC** e **PvP**.
- **Origem da imagem e fallback**:
  - Usa a arte oficial da carta (`card.imageUrl` / `<img>`).
  - Caso a carta não tenha imagem carregada, exibe um fallback estilizado com o ícone da carta (`card.icon`) e o selo de `ATK`.
  - Artes com fundo transparente (PNG/WebP) potencializam o efeito de criatura "saltando" para fora da carta.
- **Paleta por elemento**:
  - Reaproveita o mapa declarativo `ELEMENT_COLORS` já existente em `public/js/ui/vfx.js` (`fire`, `water`, `ice`, `air`, `electric`, `light`, `shadow`, `neutral`) para definir `--holo-color` e `--holo-rgb`.
- **Visibilidade e anti-spoiler**:
  - Nunca exibe atributos ocultos ou cartas viradas para baixo antes da revelação.
  - Em ataques contra monstros com `faceDown === true`, o holograma é projetado apenas para o **atacante** (o defensor segue o fluxo atual de revelação 3D via `playFlipReveal3D`).
- **Velocidade e interrupção segura**:
  - Todas as durações passam por `VFX.scaleMs(...)`, respeitando o seletor de velocidade **1x / 2x**.
  - Blocos `try/finally` e `VFX.clearAll()` removem imediatamente o nó holográfico caso o duelo seja encerrado, reiniciado ou interrompido.
- **Acessibilidade e desempenho**:
  - Se o usuário estiver com `prefers-reduced-motion: reduce`, reduz ou ignora o *flicker*/balanço contínuo, mantendo apenas destaque luminoso estático.
  - Animar apenas `transform`, `opacity` e `filter` leves em camada `#vfx-layer` (`pointer-events: none`).

---

## Arquitetura Visual (Camadas CSS 3D)

O holograma é montado dentro de `#vfx-layer` com `position: fixed`, ancorado nas coordenadas (`getBoundingClientRect()`) do slot do monstro atacante:

1. **Base emissora (`.holo-emitter`)**
   - Anel neon giratório plano na superfície do slot com brilho radial na cor do elemento.
2. **Feixe de projeção (`.holo-beam`)**
   - Cone translúcido em `clip-path: polygon(16% 100%, 84% 100%, 100% 0%, 0% 0%)` ligando a base da carta ao plano vertical do holograma.
3. **Plano principal em perspectiva (`preserve-3d`)**
   - Camada traseira (`translateZ(-10px)`): aura/silhueta hexagonal com leve `blur`.
   - Camada central (`translateZ(14px)`): arte da carta (`<img>` ou ícone) com `drop-shadow` elementar e flutuação vertical suave.
   - Camada de *scanlines* (`translateZ(20px)`): `repeating-linear-gradient` animado no eixo Y com `mask-image` radial.
   - Camada frontal (`translateZ(26px)`): etiqueta flutuante minimalista com `ATK` atual da carta.

---

## Fluxo de Animação (Timeline)

Tempos base em **1x** (divididos por `2` em **2x** via `scaleMs`):

| Etapa | Duração base | Comportamento |
| :--- | :--- | :--- |
| **1. Ignição (`holo-boot`)** | ~160 ms | Anel emissor aparece na carta; holograma sobe de `scaleY(0.05)` → `scaleY(1)` com rápido *flicker* de brilho. |
| **2. Recuo (`wind-up`)** | ~110 ms | Leve recuo para trás e inclinação oposta ao alvo (`scale(0.95)`). |
| **3. Avanço (`lunge`)** | ~190 ms | Avança em direção ao `rect` do alvo (ou zona de LP no ataque direto) com `scale(1.18)`. |
| **4. Impacto** | sincronizado | Aciona o impacto/corte existente em `playAttackAfter` e partículas elementais no canvas. |
| **5. Dissipação (`fade-out`)** | ~160 ms | Retorna/encolhe verticalmente com perda de opacidade e remove o DOM do `#vfx-layer`. |

---

## Evoluções Futuras (Opcional)

- **Fase 2 — WebGL / Shader 2.5D**: adicionar *aberração cromática (RGB split)*, Fresnel nas bordas e distorção *glitch* no momento do impacto usando um `<canvas>` WebGL ou Three.js leve.
- **Fase 3 — Depth Map / Modelos `.glb`**: para cartas lendárias/épicas, suportar mapa de profundidade (relevo 3D real da foto) ou modelos 3D `.glb`/`.gltf` dedicados.

---

## Arquivos Impactados

- `public/js/ui/vfx.js` — helpers `hexToRgbString`, `resolveElementPalette`, `isReducedMotionPreferred`, `resolveEffectiveAtk`, `mountHologramStage`, `playHologramAttack` (exportado em `CardDuel.VFX`) e integração no `playAttackBefore` e `clearAll`.
- `public/css/styles.css` — classes `.vfx-holo-stage`, `.vfx-holo-emitter`, `.vfx-holo-beam`, `.vfx-holo-projector`, `.vfx-holo-aura`, `.vfx-holo-art-layer`, `.vfx-holo-img`, `.vfx-holo-fallback-icon`, `.vfx-holo-scanlines`, `.vfx-holo-atk-badge`, `.vfx-holo-source-active`, `@keyframes` e suporte a `prefers-reduced-motion: reduce`.
- `public/js/main.js` — repasse de `event.preSnapshot.attackerCard` como override em `handlePvpVfxEvent` (`event.kind === 'ATTACK'`) para garantir projeção em replays PvP mesmo se o atacante for destruído.
- `public/index.html` — atualização dos query params de cache-busting (`?v=20261219b`) em `styles.css`, `vfx.js` e `main.js`.

---

## Critérios de Verificação

- **Sintaxe**: `node --check` em todos os arquivos `.js` modificados.
- **Execução headless**: `VFX.playHologramAttack` e `VFX.playAttackBefore` devem rodar sem lançar erro em ambiente Node (sem `document`).
- **Limpeza de DOM**: após ataque completo ou interrupção via `VFX.clearAll()`, não devem restar elementos `.vfx-holo-*` em `#vfx-layer`.
- **Velocidade 1x/2x**: confirmar que o tempo total escala corretamente com o toggle de velocidade.
- **Visual**: testar em desktop e mobile com cartas de diferentes elementos (`fire`, `water`, `shadow`, etc.) e com ataques diretos aos LP.
