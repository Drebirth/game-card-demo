# Mão Visível Mobile — Modo FOCO

## 1. Objetivo

Aplicar no layout mobile (`<= 900px`) o conceito visual da tela **Card Duel — Arena Neon (Mão Visível React + Tailwind)** do projeto Stitch **Arena Neon Card Duel**, trazendo maior legibilidade das cartas da mão e ergonomia de uso com uma mão.

Por decisão de produto, a interface exibe **exclusivamente o modo FOCO**, sem os botões/rótulos `Foco`, `Grade` ou `Expandir` e sem alternância para Modo Grade ou Drawer expandido.

---

## 2. Regras de Negócio

- **Escopo responsivo**:
  - **Mobile (`<= 900px`)**: exibe a seção `Mão (N)`, o card ampliado **Carta em Foco** (`.mobile-hand-focus`) e o **Dock de Seleção Rápida** (`#player-hand`) em grade de 5 colunas sem rolagem horizontal.
  - **Desktop (`> 900px`)**: mantém o comportamento e layout originais inalterados (`.mobile-hand-count-label`, `.mobile-hand-focus`, `.mobile-hand-empty` e `.card-dock-symbol` ficam ocultos com `display: none`).
- **Ordem vertical mobile (conceito Stitch)**:
  1. HUD do Oponente (`.arena-opponent-card`, `order: 1`)
  2. Tabuleiro Central 2×5 (`.arena-board-surface`, `order: 2`)
  3. HUD do Jogador + Mão Visível em Modo FOCO (`.arena-player-card`, `order: 3`)
  4. Barra de Ações / Turno (`.control-bar`, `order: 4`)
  - O painel inferior `.sidebar-column` (abas **Inspetor de Carta** e **Histórico do Duelo**) é ocultado completamente no mobile (`<= 900px`, `display: none !important;`), permanecendo disponível apenas no **Desktop (`> 900px`)**.
- **Seleção estável da carta em foco**:
  - A carta selecionada é rastreada por `instanceId` (com fallback `${card.id}-${idx}`).
  - Quando uma carta é jogada, descartada ou comprada, o foco permanece válido (`Math.max(0, findIndex)` se ainda houver cartas; `-1` com estado vazio caso contrário).
  - Mãos com mais de 5 cartas (ex.: efeito de Reviravolta) quebram naturalmente para a próxima linha do grid de 5 colunas sem overflow horizontal.
- **Interação mobile vs desktop**:
  - No **mobile**, tocar em uma carta do dock (`#player-hand .card`) **seleciona** a carta no card em foco (inclusive fora do seu turno) e sincroniza o Inspetor, **sem** abrir o modal de ação nem o Spotlight acidentalmente.
  - Tocar na **arte / ícone** da Carta em Foco abre o overlay **Spotlight** (`#card-spotlight`) completo com atributos e efeitos.
  - A execução (Invocar / Ativar / Equipar / Baixar) é iniciada pelo botão principal (CTA) dentro da Carta em Foco, que abre o `#action-modal` padrão (`onPlayHandCard(handIndex)`).
  - O botão CTA fica desabilitado fora da fase `MAIN` do turno do jogador, durante animações (`isBusy`) ou após o fim do duelo (`winner`).
  - No **desktop**, clicar em uma carta da mão continua abrindo imediatamente o `#action-modal`.
- **Rótulos e temas por categoria**:
  - `monster`: `Monstro • <Elemento>`, exibe `ATK` e `DEF`, CTA `Invocar Monstro` (âmbar).
  - `spell`: `Magia`, símbolo `✦`, CTA `Ativar Magia` (ciano).
  - `equip`: `Equipamento`, símbolo `🔗`, CTA `Equipar / Baixar` (verde-azulado/teal).
  - `field`: `Campo • <Elemento>`, símbolo do elemento, CTA `Ativar Campo` (esmeralda).
  - `trap`: `Armadilha`, símbolo `◈`, CTA `Baixar Armadilha` (magenta).
- **Compatibilidade com VFX**:
  - Os elementos `.card` permanecem filhos diretos de `#player-hand`, preservando as animações `VFX.playOpeningDeal` e `VFX.playDrawAnimation` e seletores E2E.
  - Mantém-se um único `#player-hand-revealed-badge` no cabeçalho da mão.

---

## 3. Fluxo / UX

1. Ao entrar na arena pelo celular (`<= 900px`), o jogador vê imediatamente sua primeira carta da mão em destaque logo abaixo do tabuleiro, com arte, nome, categoria, atributos (`ATK`/`DEF` quando monstro), descrição de até 2 linhas e botão de ação em gradiente.
2. Abaixo da carta em foco, todas as 5 cartas iniciais ficam visíveis lado a lado no dock compacto, com a carta selecionada destacada por anel neon azul (`#38bdf8`) e borda da categoria.
3. Tocar em outra carta do dock atualiza instantaneamente a Carta em Foco (mesmo fora do turno).
4. Tocar na arte/ícone da Carta em Foco ou em qualquer carta **revelada** em campo (incluindo monstros, magias e equipamentos do oponente) abre o overlay **Spotlight** (`#card-spotlight`).
5. Tocar no botão principal da Carta em Foco abre o modal de ação padrão (ex.: Invocar em Ataque / Baixar em Defesa, Ativar / Baixar Magia ou Armadilha).
6. Caso a mão fique vazia, é exibido o aviso: *"Nenhuma carta na mão neste momento."*

---

## 4. Arquivos Impactados

- `client/src/components/Duel/MobileHandFocusCard.tsx` (novo)
- `client/src/components/Duel/CardView.tsx`
- `client/src/components/Duel/DuelistHud.tsx`
- `client/src/pages/DuelPage.tsx`
- `client/src/services/duelEngineLoader.ts`
- `public/css/styles.css`
- `public/css/mobile/arena.css`
- `tests/e2e/duel-e2e.spec.ts`

---

## 5. Critérios de Verificação

- [ ] `npm run client:build` compila TypeScript e gera bundle sem erros.
- [ ] No Desktop (`1440×900`), `.mobile-hand-focus` permanece oculto e o clique direto na mão abre o modal de ação.
- [ ] No Mobile (`390×844`):
  - `.sidebar-column` (abas Inspetor de Carta e Histórico do Duelo) está oculta (`display: none`).
  - Não existem botões/rótulos `Foco`, `Grade` ou `Expandir` em `.arena-player-card`.
  - `.arena-player-card` fica posicionado acima de `.control-bar`.
  - Tocar em uma carta do dock aplica `.is-hand-focused`, atualiza `.mobile-hand-focus-name` e mantém `#action-modal` oculto.
  - Tocar na arte/ícone da Carta em Foco abre `#card-spotlight` (`.card-spotlight-frame`).
  - Tocar em `.mobile-hand-focus-btn` abre `#action-modal` normalmente.
- [ ] `npm run test:engine` e `npm run test:e2e` passam sem regressões.
