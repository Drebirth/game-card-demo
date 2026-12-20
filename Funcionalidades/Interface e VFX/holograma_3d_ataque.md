# Holograma 3D (Ataque, Defesa Revelada, Campo e Magias)

> **Status:** Implementada (regra expandida para monstros em ATK/DEF e magias viradas para cima).

## Objetivo
Projetar **hologramas 3D estilizados** no tema **Arena Neon** (CSS 3D puro, sem bibliotecas externas) para todas as **cartas de Monstro e Magia viradas para cima** em campo — incluindo monstros em **posição de Defesa revelada** — além de projeções de ação durante **ataques** e **ativações de Magias**, mantendo 60 fps em desktop e mobile.

---

## Regras de Negócio e Escopo

- **Modelo Híbrido (Holograma Contínuo em Campo + Projeção nas Ações)**:
  - **Monstros virados para cima (`faceDown === false`)** em `monsterZone`:
    - **Modo ATK (`position === 'ATK'`)**: holograma 3D contínuo em pé sobre o slot, paleta do elemento, selo `ATK <efetivo>` (somando base + campo + equipamentos, com destaque verde `.is-buffed-badge` ou vermelho `.is-debuffed-badge`). No holograma de **ataque**, também reflete o bônus/penalidade elemental contra alvo revelado (`+300` / `-300`) e `effectiveAtk`/`effectiveDef` salvos no snapshot PvP caso o atacante seja destruído.
    - **Modo DEF revelado (`position === 'DEF'`)**: holograma 3D contínuo em pé sobre o slot (não rotaciona 90° junto com `.card-defense-wrap`), aura/borda reforçada em tom defensivo ciano-azulado (`.is-defense-holo`), selo `🛡️ DEF <efetivo>` (com `.is-buffed-badge` / `.is-debuffed-badge` quando modificado).
  - **Magia de Campo ativa (`state.activeField.card`, `type === 'field'`, `faceDown === false`)**:
    - Holograma 3D elemental contínuo sobre `#arena-field-slot` (`.is-field-holo`), selo `🌐 CAMPO`.
    - No mobile (barra horizontal onde `width > height * 1.8`), o holograma é ancorado no ícone/arte (`.field-slot-art, .field-slot-icon`) para não cobrir o título da carta.
    - Na ativação (`VFX.playFieldActivate`), dispara também burst de partículas de ignição na cor do elemento.
  - **Magias comuns (`type === 'spell'`) e Magias de Equipamento (`type === 'equip'`)**:
    - Durante a ativação (`VFX.playSpellBefore`, tanto da mão quanto baixadas ao virar para cima), projetam um holograma 3D (`#22d3ee` ciano com selo `✨ MAGIA` para `spell`; `#14b8a6` esmeralda-ciano com selo `🔗 EQUIP` e banner `EQUIPAMENTO ATIVADO!` para `equip`).
    - Magias de Equipamento ativas (`faceDown === false`) e eventuais Magias que permaneçam viradas para cima em `spellTrapZone` exibem holograma 3D contínuo (`.is-equip-holo` / `.is-spell-holo`).
  - **Ataque (`VFX.playAttackBefore` / `VFX.playHologramAttack`)**:
    - Suprime temporariamente (`.is-suppressed`) o holograma contínuo do slot atacante enquanto o holograma de ataque executa ignição, recuo e avanço sobre o alvo, restaurando-o no bloco `finally`.
- **Elegibilidade unificada (`VFX.shouldProjectFieldHologram(card)`)**:
  - Retorna `false` para `!card`, `card.faceDown === true` ou `card.type === 'trap'`.
  - Retorna `true` apenas para `card.type` em `['monster', 'spell', 'equip', 'field']` quando `faceDown` for falso.
- **Visibilidade e anti-spoiler**:
  - Cartas com `faceDown === true` (monstros em Defesa Oculta, Magias/Armadilhas baixadas) e Armadilhas (`trap`) **nunca** projetam holograma antes da revelação.
  - Em ataques contra monstros com `faceDown === true`, o holograma de ataque é projetado apenas para o **atacante** (o defensor segue o fluxo de revelação 3D via `playFlipReveal3D`; se sobreviver ao combate com `faceDown === false`, passa a exibir holograma contínuo de Defesa na próxima renderização).
- **Origem da imagem e fallback**:
  - Usa a arte oficial da carta (`card.imageUrl` / `<img>`).
  - Caso a carta não tenha imagem carregada (ou ocorra erro de carregamento), exibe um fallback estilizado com o ícone da carta (`card.icon`).
- **Paleta de cores**:
  - **Monstros (ATK/DEF) e Magias de Campo**: reaproveita `ELEMENT_COLORS` (`fire`, `water`, `ice`, `air`, `electric`, `light`, `shadow`, `neutral`).
  - **Magias comuns (`spell`)**: usa `VARIANT_COLORS.spell` (`#22d3ee`).
  - **Magias de Equipamento (`equip`)**: usa `VARIANT_COLORS.equip` (`#14b8a6`).
- **Velocidade e interrupção segura**:
  - Durações de ação (ataque e ativação de magia) passam por `VFX.scaleMs(...)`, respeitando o seletor **1x / 2x**.
  - Blocos `try/finally`, `VFX.clearFieldHolograms()` (ao sair da arena) e `VFX.clearAll()` garantem que não restem nós órfãos.
- **Acessibilidade e desempenho**:
  - Respeita `prefers-reduced-motion: reduce`, removendo *flicker*, rotação e flutuação contínua.
  - Camada persistente `.vfx-field-holo-layer` (`pointer-events: none`) montada dentro de `.arena-board-surface` para evitar recorte pelo `overflow: hidden` dos `.zone-slot` no mobile e reconciliada por `signature` para evitar reinício de animação/flicker a cada `Renderer.render`.

---

## Arquitetura Visual (Camadas CSS 3D)

1. **Camada persistente (`.vfx-field-holo-layer`)**: posicionada absolutamente sobre `.arena-board-surface` (`z-index: 18`, `overflow: visible`), acompanhando `resize` via `requestAnimationFrame`.
2. **Camada de ação (`#vfx-layer`)**: posicionada como `fixed` (`z-index: 90`/`95`) para hologramas de ataque e ativação de Magia.
3. **Estrutura do estágio (`.vfx-holo-stage`)**:
   - Feixe de projeção (`.vfx-holo-beam`): cone translúcido.
   - Plano principal em perspectiva (`.vfx-holo-projector`, `preserve-3d`):
     - Aura hexagonal (`.vfx-holo-aura`, `translateZ(-10px)`).
     - Arte oficial ou ícone fallback (`.vfx-holo-art-layer`, `translateZ(14px)`).
     - Scanlines animadas (`.vfx-holo-scanlines`, `translateZ(20px)`).
     - Selo flutuante (`.vfx-holo-atk-badge`, `translateZ(26px)`): `ATK X`, `🛡️ DEF X`, `🌐 CAMPO` ou `✨ MAGIA`.

---

## Fluxo / UX

- Ao invocar um monstro em **ATK**, o holograma 3D surge automaticamente em pé sobre o slot.
- Ao mudar um monstro já visível de **ATK para DEF**, ele **permanece virado para cima (`faceDown === false`)** e o holograma 3D transiciona automaticamente para o destaque defensivo com selo `🛡️ DEF <efetivo>`.
- Ao baixar um monstro em **DEF** da mão, nenhum holograma é exibido (sigilo preservado). Quando o monstro é revelado em combate e sobrevive (ou muda para `ATK`), passa a exibir o holograma em pé.
- Ao ativar uma **Magia de Campo**, o campo recebe efeito visual/partículas e mantém o holograma elemental no `#arena-field-slot`.
- Ao ativar uma **Magia comum**, um holograma ciano se projeta durante o banner/feixe e se dissipa ao resolver.
- Ao **atacar**, o holograma contínuo do atacante fica oculto (`.is-suppressed`) enquanto o holograma de ataque executa ignição → recuo → avanço → impacto → dissipação.
- Ao encerrar, reiniciar ou sair da arena, todos os hologramas são limpos imediatamente.

---

## Arquivos Impactados

- `public/js/ui/vfx.js` — estado e camada `.vfx-field-holo-layer`, `shouldProjectFieldHologram`, `resolveHologramPalette`, `resolveEffectiveStats`, `resolveHologramBadge`, `syncFieldHolograms`, `clearFieldHolograms`, `mountSpellCastHologram`, `playHologramSpell`, generalização de `mountHologramStage`, supressão em `playAttackBefore` / `playHologramAttack`, burst em `playFieldActivate`, limpeza em `clearAll` e novos exports em `CardDuel.VFX`.
- `public/js/ui/renderer.js` — chamada a `VFX.syncFieldHolograms(state)` ao final de `render(state)`.
- `public/js/main.js` — limpeza de hologramas persistentes em `showView` ao sair de `view-arena` e repasse de `sourceSlot` para `VFX.playSpellBefore` em `executePlayerSpell` e `handlePvpVfxEvent`.
- `public/css/styles.css` — `position: relative` em `.arena-board-surface`, estilos de `.vfx-field-holo-layer`, `.vfx-holo-stage.is-persistent`, `.is-suppressed`, `.is-defense-holo`, `.is-spell-holo`, `.is-spell-cast`, `.is-field-holo`, badges e media query compacta `@media (max-width: 900px)`.
- `public/index.html` — cache-busting `?v=20261220a` em `styles.css`, `vfx.js`, `renderer.js` e `main.js`.

---

## Critérios de Verificação

- **Sintaxe**: `node --check` em `public/js/ui/vfx.js`, `public/js/ui/renderer.js` e `public/js/main.js`.
- **CSS**: verificação de chaves `{` / `}` balanceadas em `public/css/styles.css`.
- **Sem elipse base**: estágios montados por `mountHologramStage` / `syncFieldHolograms` não possuem `.vfx-holo-emitter` (removido em todos os hologramas a pedido do usuário).
- **Elegibilidade e anti-spoiler**: `shouldProjectFieldHologram` retorna `true` apenas para monstros ATK/DEF, Magias e Magias de Campo com `faceDown === false`, e `false` para `faceDown === true` ou `trap`.
- **Reconciliação sem flicker**: `syncFieldHolograms` cria hologramas apenas para cartas elegíveis, reaproveita nós DOM quando a `signature` não muda, atualiza o badge em mudanças de buff/debuff e remove nós de cartas destruídas ou viradas para baixo.
- **Supressão durante ataque**: durante `playAttackBefore`, o holograma persistente do atacante recebe `.is-suppressed` e é restaurado ao finalizar.
- **Ativação de Magia**: `playSpellBefore` e `playHologramSpell` montam holograma ciano (`.is-spell-cast`) com selo `✨ MAGIA`, respeitam `1x`/`2x` e removem o nó ao finalizar.
- **Limpeza e headless**: `VFX.clearAll()` limpa `#vfx-layer` e `.vfx-field-holo-layer`; execução sem `document` não lança exceções.
