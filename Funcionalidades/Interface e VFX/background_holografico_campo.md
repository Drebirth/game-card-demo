# Background Holográfico de Magia de Campo (Especificação)

> **Status:** Implementada no modelo fiel ao protótipo Stitch — consulte [cenario_dinamico_magia_de_campo.md](cenario_dinamico_magia_de_campo.md) para a especificação vigente em produção.

## Objetivo
Transformar a superfície da arena (`.arena-board-surface`) em um **cenário holográfico dinâmico** gerado a partir dos parâmetros da carta de **Magia de Campo** ativa (`state.activeField.card`: imagem, elemento, nome e modificadores), sem exigir CSS fixo para cada nova carta criada no **Card Studio** e preservando a legibilidade das cartas em jogo.

---

## Regras de Negócio e Escopo

- **Fonte dinâmica dos parâmetros**:
  - Quando `state.activeField` estiver preenchido, o background utiliza:
    - `card.imageUrl` → textura de fundo holográfica (`--field-image`).
    - `card.element` → cor dominante (`--field-color` e `--field-rgb`) consultada em `ELEMENT_COLORS`.
  - Novas Magias de Campo cadastradas no **Card Studio (Admin)** herdam o efeito automaticamente, sem alteração de código.
- **Fallback sem imagem**:
  - Se a carta de campo não possuir `imageUrl` (ou houver falha de carregamento), mantém apenas a grade 3D em perspectiva, vinheta elemental e partículas na cor do elemento — sem exibir ícone de imagem quebrada.
- **Arena Neutra (sem campo / Dissipador de Campo)**:
  - Quando `state.activeField` for `null` (início do duelo ou após `s_field_dispeller`), limpa `--field-image` e retorna suavemente ao tema padrão **Arena Neon** com opacidade reduzida na grade e nas partículas.
- **Legibilidade e contraste**:
  - A imagem de fundo nunca é exibida crua em 100% de nitidez: sempre recebe `blur`, `brightness` reduzido, vinheta escura nas bordas e *scanlines* sutis para que monstros, indicadores `▲`/`▼` e armadilhas continuem totalmente legíveis em desktop e mobile.
- **Desempenho e acessibilidade**:
  - Camadas decorativas usam `pointer-events: none` e não bloqueiam cliques/hover nos slots.
  - Em `prefers-reduced-motion: reduce`, a rolagem da grade e o movimento das partículas ficam pausados ou estáticos.

---

## Arquitetura Visual (Camadas da Arena)

As camadas são aplicadas dentro de `.arena-board-surface`, abaixo dos slots de cartas (`z-index: 0`), mantendo os elementos interativos acima (`z-index: 1+`):

1. **Imagem holográfica (`.holo-bg-image`)**
   - `background-image: var(--field-image)` com `background-size: cover`, `filter: blur(4px) saturate(1.35) brightness(0.62) contrast(1.15)` e transição suave de `opacity` / `scale` ao ativar ou trocar o terreno.
2. **Vinheta de contraste (`.holo-bg-vignette`)**
   - `radial-gradient` central com leve brilho na cor do elemento e bordas escuras para destacar as zonas de duelo.
3. **Grade 3D em perspectiva (`.holo-grid`)**
   - Plano inclinado com `perspective` + `rotateX(62deg)`, linhas em `--field-rgb` com `mask-image` em fade vertical e rolagem suave contínua.
4. **Scanlines horizontais (`.holo-scanlines`)**
   - `repeating-linear-gradient` sutil para reforçar a estética de projeção holográfica da **Arena Neon**.
5. **Partículas elementais (Canvas)**
   - Partículas leves flutuando continuamente na cor `--field-color` (em `<canvas>` dedicado com `pointer-events: none`, redimensionado via `ResizeObserver` ou `resize`).
6. **Onda de ativação (`.holo-wave`)**
   - Anel luminoso que se expande a partir do centro do tabuleiro (ou de `#arena-field-slot`) quando `VFX.playFieldActivate` é disparado.

---

## Fluxo / UX

1. **Ativação**: ao jogar uma carta `type: 'field'`, `Renderer.render(state)` atualiza as variáveis CSS (`--field-image`, `--field-color`, `--field-rgb`) e adiciona `.has-active-field` em `.arena-board-surface`.
2. **Transição**: `VFX.playFieldActivate(casterKey, fieldCard, replacedField)` dispara a onda expansiva (`.holo-wave`) e sincroniza o burst de partículas existente com a nova cor do elemento.
3. **Substituição**: ao ativar uma segunda Magia de Campo sobre outra existente, a imagem e a paleta fazem *crossfade* suave (`~420ms–520ms`).
4. **Remoção**: ao usar *Dissipador de Campo* (`destroy_field`), a destruição elemental do slot é executada e, em seguida, `--field-image` é removido e `.has-active-field` é desligado.

---

## Arquivos Impactados (quando for implementado)

- `public/js/ui/renderer.js` — aplicar/limpar `--field-image`, `--field-color`, `--field-rgb` e classe `.has-active-field` em `.arena-board-surface` conforme `state.activeField`.
- `public/js/ui/vfx.js` — integrar onda expansiva `.holo-wave` e partículas contínuas opcionais ao `playFieldActivate`, respeitando `scaleMs` e `clearAll`.
- `public/css/styles.css` — definir estilos e `@keyframes` de `.holo-bg-image`, `.holo-bg-vignette`, `.holo-grid`, `.holo-scanlines` e `.holo-wave`, mantendo compatibilidade com `.field-theme-<elemento>`.
- `public/css/mobile/arena.css` — ajustar intensidade/escala da grade e `blur` no mobile para preservar nitidez e desempenho.
- `public/index.html` — incluir os containers decorativos (`aria-hidden="true"`, `pointer-events: none`) dentro de `.arena-board-surface`, caso não sejam injetados via JS.

---

## Critérios de Verificação

- **Sintaxe**: `node --check` nos arquivos JS alterados e balanceamento `{}` nos arquivos CSS alterados.
- **Fallback sem imagem**: confirmar que cartas `field` sem `imageUrl` mantêm a arena funcional e estilizada apenas com grade/cor elemental.
- **Troca e remoção**: validar ativação → substituição por outro elemento → remoção via *Dissipador de Campo*, garantindo retorno limpo à Arena Neutra.
- **Interatividade**: garantir que nenhuma camada holográfica intercepte cliques, drag ou hover dos slots de monstros, magias, armadilhas ou `#arena-field-slot`.
- **Responsividade e performance**: validar em desktop e mobile, além de respeitar `prefers-reduced-motion`.
