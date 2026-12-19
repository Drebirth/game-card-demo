# Arena Desktop Stitch & Slot de Magia de Campo por Dono

## Objetivo
Adaptar o layout desktop (`> 900px`) da **Arena Neon** ao protótipo **Card Duel — Arena Neon duelo (Stitch, `1440×900`)**, organizando o tabuleiro em 3 colunas com o slot de **Magia de Campo posicionado dinamicamente ao lado do dono** (`player` ou `npc`), além de modernizar a topbar, HUDs, barra de ações, **Inspetor de Carta** (banner com overlay + caixas `ATK`/`DEF`) e **Histórico do Duelo**.

---

## Regras de Negócio e Layout

### 1. Posicionamento da Magia de Campo por Dono (`data-field-owner`)
- A função `renderFieldZone` em `public/js/ui/renderer.js` define o atributo `data-field-owner` no elemento `#arena-field-slot`:
  - **Campo vazio (`state.activeField` nulo):** `data-field-owner="player"`, exibindo estado tracejado ciano (*Terreno Neutro • Nenhuma Magia de Campo ativa*).
  - **Campo ativado pelo Jogador:** `data-field-owner="player"` → posicionado na **coluna lateral esquerda da metade do Jogador** (`grid-column: 1; grid-row: 3;`), com brilho ciano e selo `ATIVA`.
  - **Campo ativado pelo Oponente (`npc` / PvP remoto):** `data-field-owner="npc"` → posicionado na **coluna lateral direita da metade do Oponente** (`grid-column: 3; grid-row: 1;`), com brilho magenta e selo `ATIVA`.
- O tema visual elemental global da arena (`.arena-board-surface.field-theme-<elemento>`) continua sendo aplicado independentemente de qual lado ativou o campo.
- No **Mobile (`<= 900px`)**, `public/css/mobile/arena.css` mantém o slot no topo em largura total para preservar a ergonomia vertical.

### 2. Estrutura da Arena Desktop (`> 900px`)
- **Topbar arredondada:** ponto ciano indicador, tag `ARENA NEON` em `Chivo Mono`, pílulas de turno/fase/Reviravolta/sala, divisores verticais (`.topbar-divider`) e controles agrupados em pílula.
- **Card Unificado do Oponente:** borda esquerda magenta, barra de PV neon magenta, contadores em pílula (`Mão`, `Baralho`, `Cemitério`) e mini-cartas viradas para baixo (expandindo em faixa horizontal quando `is-revealed`).
- **Tabuleiro Central 3 colunas:**
  - Linha 1: Baralho NPC (col. 1) | Zonas 2×5 NPC (col. 2) | Magia de Campo NPC (col. 3, quando ativa).
  - Linha 2: Divisor central `ZONA DE COMBATE` (desktop) / `COMBATE` (mobile).
  - Linha 3: Magia de Campo Jogador / Vazia (col. 1) | Zonas 2×5 Jogador (col. 2) | Baralho Jogador (col. 3).
- **Barra de Ação Central:** status do turno em gradiente ciano/magenta e botões de Reviravolta, Fase de Batalha e Encerrar Turno estilizados.
- **Card Unificado do Jogador:** HUD vertical à esquerda (`245px`) + fileira horizontal da mão do jogador à direita.
- **Painel Lateral (`320px`):**
  - **Inspetor de Carta:** cabeçalho com `#inspector-type-badge` dinâmico por tipo (`monster`, `spell`, `trap`, `field`), banner `.inspector-banner` com arte/ícone em destaque, overlay inferior com nome + selos (elemento e efeito especial/escudo), grade `ATK`/`DEF` em `.inspector-stat-box`, caixa elemental e caixa dourada de efeito especial.
  - **Histórico do Duelo:** cabeçalho com badge `Ao vivo` e lista rolável com scrollbar sutil.

### 3. Tipografia e Tokens
- Fontes `Inter` (UI) e `Chivo Mono` (valores numéricos, badges, turnos e PV) carregadas via Google Fonts em `public/index.html`, com fallback seguro no sistema.
- Novos tokens adicionados em `public/css/styles.css` (`--bg-elevated`, `--outline`, `--outline-subtle`, `--primary-container`, `--secondary-container`, `--tertiary-container`, `--font-sans`, `--font-mono`).

### 4. Coexistência com Mobile
- As regras de grade desktop de 3 colunas, card horizontal do jogador e posicionamento lateral de `#arena-field-slot` ficam isoladas dentro de `@media (min-width: 901px)` em `public/css/arena-stitch.css`, evitando conflito com `public/css/mobile/arena.css` (`media="(max-width: 900px)"`).

---

## Fluxo e UX
1. No início do duelo (sem campo ativo), o slot vertical tracejado aparece no canto esquerdo do lado do Jogador (`data-field-owner="player"`).
2. Ao ativar uma Magia de Campo, o card vertical passa a exibir arte (ou ícone), nome, resumo e o selo `ATIVA` no lado correspondente ao dono (`player` à esquerda inferior; `npc` à direita superior), tingindo todo o tabuleiro com o tema elemental.
3. Ao passar o mouse ou tocar em qualquer carta revelada (incluindo Magias de Campo), o Inspetor exibe banner, badge de tipo no cabeçalho, selos e detalhes sem quebrar o layout mobile.

---

## Arquivos Impactados
- `public/css/arena-stitch.css` — nova folha de estilo desktop escopada em `#view-arena`.
- `public/css/styles.css` — tokens de tema Stitch (`--font-sans`, `--font-mono`, `--outline`, containers) e ajuste do gradiente de fundo.
- `public/css/mobile/arena.css` — alinhamento de tipografia, ocultação do `.topbar-divider` e adaptação do novo DOM do Inspetor para `<= 900px`.
- `public/index.html` — carregamento das fontes Google (`Inter` e `Chivo Mono`), link para `css/arena-stitch.css`, divisores da topbar, divisor `ZONA DE COMBATE`, cabeçalhos da sidebar (`#inspector-type-badge`, `Ao vivo`) e remoção de UTF-8 BOM.
- `public/js/ui/renderer.js` — atribuição de `data-field-owner`, selo `ATIVA`, nova estrutura do Inspetor (`.inspector-banner`, `.inspector-stat-box`, `.inspector-seals`) e atualização de `#inspector-type-badge`.

---

## Critérios de Verificação
1. `node --check public/js/ui/renderer.js` sem erros.
2. Balanceamento de chaves `{}` válido em `public/css/arena-stitch.css`, `public/css/styles.css` e `public/css/mobile/arena.css`.
3. Smoke test em Node (`vm`) validando `renderFieldZone` (vazio, dono `player`, dono `npc` e tema elemental no tabuleiro) e `renderInspector` (Monstro, Magia, Armadilha e Magia de Campo).
4. Ausência de BOM em `public/index.html` e higiene do `git status` antes do commit.
