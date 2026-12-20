# Mudança de Posição (Ataque ↔ Defesa Virada para Cima)

> **Status:** Implementada.

## Objetivo
Garantir que, uma vez que um monstro já tenha sido mostrado em campo (invocado em Ataque ou previamente revelado em combate), **mudar sua posição de Ataque (`ATK`) para Defesa (`DEF`) mantenha a carta virada para cima (`faceDown: false`)** — virando para baixo apenas se um efeito de carta solicitar explicitamente.

---

## Regras de Negócio

- **Invocação em Defesa da mão (`summonMonster(..., 'DEF')`)**:
  - Continua entrando em **Defesa Oculta (`faceDown: true`)**, preservando o sigilo inicial.
- **Mudança manual `ATK → DEF` (`Rules.changeMonsterPosition`)**:
  - Por padrão, mantém **`faceDown: false`** (Defesa virada para cima), exibindo a carta rotacionada 90° revelada e mantendo seu holograma 3D ativo na variante defensiva (`🛡️ DEF`).
- **Mudança `DEF → ATK` (`Rules.changeMonsterPosition`)**:
  - Sempre deixa **`faceDown: false`**.
  - Se o monstro estava oculto (`wasFaceDown === true`), dispara efeitos `on_summon` ainda não acionados e registra no histórico que o monstro foi **revelado**.
  - Se o monstro já estava virado para cima, apenas registra que mudou para modo Ataque (sem repetir disparo de revelação).
- **Exceção extensível para efeitos de carta**:
  - `Rules.changeMonsterPosition(state, playerKey, slotIndex, { forceFaceDown: true })` permite que futuros efeitos de magia/armadilha/monstro coloquem explicitamente um monstro de volta em Defesa virada para baixo.
- **Restrições preservadas**:
  - Não é permitido mudar de posição no turno em que o monstro foi invocado nem mais de uma vez por turno, e apenas na Fase Principal.

---

## Fluxo / UX

- Na **Fase Principal**, ao clicar em um monstro em `ATK` e escolher **Mudar para Defesa**, o monstro gira 90° mantendo sua arte visível e o holograma 3D alterna para o destaque defensivo ciano-azulado com selo `🛡️ DEF <efetivo>`.
- O log de batalha exibe o stat efetivo atual (`ATK` ou `DEF`, incluindo bônus de campo e equipamentos).

---

## Arquivos Impactados

- `public/js/engine/rules.js` — `changeMonsterPosition(state, playerKey, slotIndex, options = {})`.
- `public/index.html` — cache-busting `?v=20261220d` em `js/engine/rules.js`.

---

## Critérios de Verificação

- Invocar monstro em `ATK` e mudar para `DEF` no turno seguinte mantém `position === 'DEF'` e `faceDown === false`, transicionando o holograma para `.is-defense-holo` (`🛡️ DEF`).
- Invocar monstro em `DEF` mantém `faceDown === true` (sem holograma); mudar para `ATK` revela o monstro (`faceDown === false`), dispara `on_summon` e registra `"revelou"` no log.
- Mudar de `DEF` já virado para cima para `ATK` mantém `faceDown === false` e registra `"mudou ... para modo Ataque"`.
- Mudar `ATK → DEF` com `{ forceFaceDown: true }` define `faceDown === true`.
