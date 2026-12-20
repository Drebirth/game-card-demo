# Cenário Dinâmico de Magia de Campo

> **Status:** Implementada (Desktop e Mobile).

## Objetivo
Transformar automaticamente a superfície do tabuleiro (`.arena-board-surface`) em um **cenário ambiental dinâmico** no estilo visual do protótipo **Arena Neon (Stitch)** sempre que uma carta de **Magia de Campo (`type: 'field'`)** estiver ativa (`state.activeField`), com arte da carta em fundo suave, *scrim* escuro para legibilidade, borda pulsante na cor do elemento e animação ambiental dedicada em `<canvas>` para todos os **8 elementos**.

---

## Regras de Negócio

- **Acionamento 100% automático**:
  - Não há botões manuais de troca de cenário; o visual acompanha exclusivamente `state.activeField.card` em duelos PvE e PvP.
  - Ao substituir uma Magia de Campo por outra, a arte, as variáveis CSS de borda/brilho e o efeito do `<canvas>` são atualizados automaticamente com transição suave (*crossfade*).
  - Ao dissipar o campo (*Dissipador de Campo*), reiniciar duelo ou sair de `#view-arena`, `FieldBackdrop.clear()` encerra o loop `requestAnimationFrame`, limpa o canvas/imagem e retorna ao visual padrão **Arena Neon**.
- **Tabela declarativa dos 8 elementos (`FieldBackdrop.ELEMENT_SCENES`)**:
  - `fire` (**Fogo**): línguas de fogo suaves pulsando na borda inferior + brasas incandescentes subindo (fiel ao protótipo Stitch).
  - `water` (**Água**): ondulações cáusticas sutis na base + bolhas translúcidas ascendentes.
  - `ice` (**Gelo**): aura gelada nas bordas superior/inferior + flocos e cristais caindo com deriva lateral.
  - `air` (**Ar**): rajadas/linhas de vento diagonais translúcidas + partículas leves em corrente.
  - `electric` (**Eletricidade**): faíscas rápidas douradas/ciano + micro-arcos elétricos curtos nas bordas.
  - `light` (**Luz**): fachos suaves de luz diagonal + partículas douradas cintilantes ascendentes.
  - `shadow` (**Sombra**): névoa/auras violeta-escuras pulsantes nas bordas + orbes violetas flutuando.
  - `neutral` (**Neutro**): brilho sutil metálico/ciano nas bordas + partículas geométricas discretas.
- **Fallback sem imagem**:
  - Cartas de Magia de Campo sem `imageUrl` (ou se a imagem falhar ao carregar) removem o atributo `src` e mantêm a cor de borda pulsante, o gradiente de borda e a animação em `<canvas>`, sem exibir ícone de imagem quebrada.
- **Compatibilidade e acessibilidade**:
  - `FieldBackdrop.sync(state)` e `FieldBackdrop.clear()` são seguros em ambiente headless (Node sem `document`).
  - Camadas decorativas ficam dentro de `.field-backdrop-layer` com `position: absolute`, `border-radius: inherit`, `overflow: hidden`, `pointer-events: none` e `z-index: 0`, sem recortar `.vfx-field-holo-layer` (`z-index: 18`) nem bloquear cliques/hover.
  - Em `prefers-reduced-motion: reduce`, o loop contínuo e o pulso de borda são desativados, renderizando apenas 1 frame estático suave.
  - Em aba oculta (`document.hidden === true`), o loop `requestAnimationFrame` é pausado e retomado ao voltar.
  - Respeita o seletor de velocidade de animação (`1x` / `2x`) de forma moderada (`1x` ou `1.35x`).
  - Em telas estreitas (`width < 500px`), reduz a densidade de partículas (`0.72`) para preservar fluidez no mobile.

---

## Fluxo / UX

1. Durante a Fase Principal, o jogador ou NPC ativa uma **Magia de Campo** (`f_volcanic_caldera`, `f_ocean_abyss`, `f_cryo_tundra`, `f_strato_cyclone`, `f_voltaic_storm`, `f_photon_sanctuary`, `f_umbral_domain`, `f_titanium_coliseum` ou nova carta criada no Card Studio).
2. `Renderer.renderFieldZone(state)` atualiza `#arena-field-slot`, aplica `.field-theme-<elemento>` e chama `FieldBackdrop.sync(state)`.
3. `.arena-board-surface` recebe `.has-active-field`, as variáveis CSS (`--field-border`, `--field-glow-*`, `--field-edge-gradient`), a imagem oficial da carta sob *scrim* escuro (`rgba(7, 11, 20, 0.64)`) e o `<canvas>` ambiental.
4. Ao usar *Dissipador de Campo*, `activeField` volta a `null` e `FieldBackdrop.clear()` restaura o tabuleiro neutro.
5. Ao reiniciar duelo (`VFX.clearAll()`) ou voltar ao lobby (`showView`), todos os recursos visuais e timers são limpos imediatamente.

---

## Arquivos Impactados

- `public/js/ui/fieldBackdrop.js` *(novo)* — tabela declarativa dos 8 elementos, gerenciamento do `<canvas>`, `sync(state)`, `clear()`, `ResizeObserver`, `visibilitychange` e guard headless.
- `public/index.html` — inclusão de `fieldBackdrop.js`, marcação `#field-backdrop-layer` dentro de `.arena-board-surface` e atualização dos query strings `?v=...`.
- `public/js/ui/renderer.js` — chamada a `FieldBackdrop.sync(state)` em `renderFieldZone(state)`.
- `public/js/ui/vfx.js` — chamada a `FieldBackdrop.clear()` dentro de `VFX.clearAll()`.
- `public/js/main.js` — exposição de `FieldBackdrop` em `getApis()` e chamada a `FieldBackdrop.clear()` ao sair de `#view-arena`.
- `public/css/styles.css`, `public/css/arena-stitch.css`, `public/css/mobile/arena.css` — estilos das camadas `.field-backdrop-*`, `z-index` das zonas acima do cenário, `@keyframes fieldSurfacePulse` e regra `prefers-reduced-motion`.

---

## Critérios de Verificação

- **Sintaxe JS**: `node --check` em `fieldBackdrop.js`, `vfx.js`, `renderer.js` e `main.js`.
- **Balanceamento CSS**: contagem igual de `{` e `}` em `styles.css`, `arena-stitch.css` e `mobile/arena.css`.
- **Headless (Node)**: `FieldBackdrop.sync()` e `FieldBackdrop.clear()` executam sem erro sem `document`.
- **8 elementos**: cada entrada de `ELEMENT_SCENES` executa `init` e `draw` sem exceções e restaura `globalCompositeOperation === 'source-over'`.
- **Ciclo de vida com DOM mockado**: ativação com imagem → troca sem imagem (fallback limpo) → remoção (`clear()` remove `.has-active-field`, variáveis CSS e `rafId`).
- **Interação com `VFX.clearAll()`**: confirma invocação de `FieldBackdrop.clear()`.
