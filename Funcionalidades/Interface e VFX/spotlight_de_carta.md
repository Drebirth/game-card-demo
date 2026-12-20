# Hover / Spotlight de Carta Selecionada (Web & Mobile)

## Objetivo
Exibir uma prévia ampliada e animada (**Spotlight**) da carta selecionada ao clicar (desktop) ou tocar (mobile) em uma carta durante o duelo, preenchendo parte da tela com arte, atributos, elemento, efeito especial e descrição completa sem atrapalhar a jogabilidade.

---

## Regras de Negócio
- **Abertura do Spotlight (`#card-spotlight`):**
  - Ao clicar/tocar em qualquer carta **revelada** na arena quando nenhum modal de ação é aberto:
    - Monstros, magias e equipamentos **virados para cima** do oponente (`faceDown === false`).
    - **Magia de Campo ativa** (`#arena-field-slot.is-active`).
    - **Magias de Equipamento próprias ativas** (`faceDown === false`).
    - **Mão revelada do oponente** (quando `Rules.isHandRevealed(state, 'npc')` for `true`).
    - **Cartas em campo fora do seu turno**, durante animações (`isBusy`) ou após fim de duelo (`winner`).
    - **Monstros próprios na Fase `BATTLE`** que não podem declarar ataque (ex.: em `DEF` ou exaustos).
  - No **Mobile (`<= 900px`)**, ao tocar na **arte ou ícone** da Carta em Foco (`MobileHandFocusCard`). Tocar nas miniaturas do dock (`#player-hand .card`) apenas troca a Carta em Foco (mesmo fora do turno), sem abrir o Spotlight.
  - No **Desktop (`> 900px`)**, ao clicar no banner da carta atualmente exibida no **Inspetor lateral** (`#card-inspector .inspector-banner`).
- **Prévia integrada no Modal de Ação (`#action-modal`):**
  - Ao clicar/tocar em uma carta própria na **Fase Principal** (mão no desktop, botão CTA da Carta em Foco no mobile, monstro em campo, magia ou armadilha baixada), o `#action-modal` renderiza a prévia compacta (`#action-modal-card-preview`, via `CardSpotlightInner`) logo acima dos botões de ação.
- **Anti-trapaça (sigilo):**
  - Cartas do oponente com `faceDown === true` e cartas da mão do oponente quando `Rules.isHandRevealed(state, 'npc')` for `false` **nunca** abrem o Spotlight.
  - Monstros próprios em Defesa Oculta podem ser inspecionados pelo próprio dono.
- **Fluxo de Batalha e Seleção de Alvo sem bloqueio:**
  - Durante a seleção de alvo de Magia/Equipamento (`state.pendingSpellAction`), o sistema captura `wasPendingSpell` antes de processar o clique para impedir que o Spotlight abra ao clicar no monstro alvo.
  - Durante `BATTLE` **com** atacante selecionado (`selectedAttackerSlot !== null`), tocar em monstro do oponente executa o ataque diretamente (sem abrir Spotlight). **Sem** atacante selecionado, tocar em monstro revelado do oponente abre o Spotlight.
- **Atributos dinâmicos:**
  - Monstros exibem `ATK` e `DEF` efetivos considerando a Magia de Campo ativa **e** todas as Magias de Equipamento vinculadas (`▲` bônus / `▼` penalidade + delta), além de vantagem/fraqueza elemental, status do Escudo Único (`consumido` quando já usado) e caixa listando os equipamentos ativos / ataques por turno.

---

## Fluxo / UX
1. Animação de entrada suave (`cardSpotlightBackdropIn` + `cardSpotlightZoomIn`) com desfoque de fundo (`backdrop-filter: blur(8px)`).
2. Container `.card-spotlight-frame` com borda e brilho neon automáticos por tipo de carta (`monster` âmbar, `spell` ciano, `equip` esmeralda-ciano, `trap` magenta, `field` esmeralda).
3. **Desktop (`> 900px`):** card centralizado de até `410px` de largura com arte em destaque (`248px`).
4. **Mobile (`<= 900px`):** card centralizado ocupando `92vw` (até `390px`, `max-height: 86dvh`, rolável) com arte de `215px`.
5. **Fechamento:** clicar/tocar fora do card (backdrop), clicar no botão `×` ou pressionar `Escape`.

---

## Arquivos Impactados
- `client/src/components/Duel/DuelModals.tsx`: estrutura `#card-spotlight` com `.card-spotlight-frame`, `.card-spotlight-body`, `.card-spotlight-hint` e `CardSpotlightInner`.
- `client/src/components/Duel/MobileHandFocusCard.tsx`: abertura do Spotlight ao tocar na arte ou ícone da Carta em Foco.
- `client/src/components/Duel/DuelistHud.tsx`: repasse da prop `onOpenSpotlight` para `MobileHandFocusCard`.
- `client/src/pages/DuelPage.tsx`: helper `canOpenSpotlightFor`, lógica de abertura/bloqueio em `handleArenaClick`, `handlePlayerMonsterClick` e fechamento por tecla `Escape`.
- `public/css/styles.css`: estilos, bordas/brilhos por tipo e `@keyframes` do Spotlight e `.action-modal-card-preview`.
- `public/css/mobile/modals.css`: dimensões e responsividade do Spotlight em telas `<= 900px`.
- `public/css/mobile/arena.css`: cursor interativo na arte/ícone da Carta em Foco e ocultação de `.sidebar-column` no mobile.
- `tests/e2e/duel-e2e.spec.ts`: cobertura E2E da abertura/fechamento do Spotlight no mobile (Carta em Foco, cartas reveladas do NPC e sigilo em `faceDown`).

---

## Critérios de Verificação
1. `npm run client:build` compila sem erros TypeScript/Vite.
2. Balanceamento de chaves `{}` válido em `public/css/styles.css`, `public/css/mobile/arena.css` e `public/css/mobile/modals.css`.
3. `npm run test:engine` e `npm run test:e2e` passam sem regressões.
4. No Mobile (`390×844`):
   - Tocar na arte da Carta em Foco abre `#card-spotlight` com `.card-spotlight-frame` e fecha com `Escape`.
   - Tocar em carta revelada do NPC abre `#card-spotlight` com o nome da carta e fecha com `.card-spotlight-close`.
   - Tocar em carta `faceDown` do NPC não abre `#card-spotlight`.
