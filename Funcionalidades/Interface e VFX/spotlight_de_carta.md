# Hover / Spotlight de Carta Selecionada (Web & Mobile)

## Objetivo
Exibir uma prévia ampliada e animada (**Spotlight**) da carta selecionada ao clicar (desktop) ou tocar (mobile) em uma carta durante o duelo, preenchendo parte da tela com arte, atributos, elemento, efeito especial e descrição completa sem atrapalhar a jogabilidade.

---

## Regras de Negócio
- **Abertura do Spotlight (`#card-spotlight`):**
  - Ao clicar/tocar em qualquer carta **revelada** na arena quando nenhum modal de ação é aberto (ex.: monstros/magias/armadilhas visíveis do oponente, **Magia de Campo ativa** `#arena-field-slot.is-active`, cartas reveladas da mão do oponente, ou cartas próprias fora do seu turno/após fim de duelo).
  - Ao clicar no banner da carta atualmente exibida no **Inspetor lateral** (`#card-inspector .inspector-banner`).
- **Prévia integrada no Modal de Ação (`#action-modal`):**
  - Ao clicar/tocar em uma carta própria na **Fase Principal** (mão, monstro em campo, magia ou armadilha baixada), o `#action-modal` renderiza a mesma prévia compacta (`#action-modal-card-preview`, reutilizando `Renderer.buildCardSpotlightContent`) logo acima dos botões de ação.
- **Anti-trapaça (sigilo):**
  - Cartas do oponente com `faceDown === true` e cartas da mão do oponente quando `Rules.isHandRevealed(state, 'npc')` for `false` **nunca** abrem o Spotlight.
  - Monstros próprios em Defesa Oculta podem ser inspecionados pelo próprio dono (comportamento consistente com o Inspetor).
- **Fluxo de Batalha e Seleção de Alvo sem bloqueio:**
  - Durante a seleção de alvo de Magia/Equipamento (`state.pendingSpellAction`), o sistema captura `wasPendingSpell` **antes** de `handleArenaClick` para impedir que o Spotlight abra ao clicar no monstro alvo, e bloqueia `handleHover` / `inspectCardFromTap` para manter o **Inspetor fixo na magia sendo conjurada** até concluir ou cancelar a ação.
  - Ao clicar em uma **Magia de Equipamento ativa (`faceDown === false`)**, o Spotlight abre normalmente exibindo o resumo do efeito e o monstro vinculado (respeitando anti-spoiler se oculto).
  - Durante `BATTLE`, o Spotlight não bloqueia a seleção de atacante ou ataque.
- **Atributos dinâmicos:**
  - Monstros exibem `ATK` e `DEF` efetivos considerando a Magia de Campo ativa **e** todas as Magias de Equipamento vinculadas (`▲` bônus / `▼` penalidade + delta), além de vantagem/fraqueza elemental, status do Escudo Único (`consumido` quando já usado) e caixa listando os equipamentos ativos / ataques por turno.

---

## Fluxo / UX
1. Animação de entrada suave (`cardSpotlightBackdropIn` + `cardSpotlightZoomIn`) com desfoque de fundo (`backdrop-filter: blur(8px)`).
2. Borda e brilho neon automáticos por tipo de carta (`monster` âmbar, `spell` ciano, `equip` esmeralda-ciano, `trap` magenta, `field` esmeralda).
3. **Desktop (`> 900px`):** card centralizado de até `410px` de largura com arte em destaque (`248px`).
4. **Mobile (`<= 900px`):** card centralizado ocupando `92vw` (até `390px`, `max-height: 86dvh`, rolável) com arte de `215px`.
5. **Fechamento:** clicar/tocar fora do card (backdrop), clicar no botão `×` ou pressionar `Escape`.

---

## Arquivos Impactados
- `public/index.html`: marcação `#card-spotlight`, container `#action-modal-card-preview` e cache-busting de CSS/JS.
- `public/js/ui/renderer.js`: helper reutilizável `buildCardSpotlightContent(card, state, options)` exportado em `CardDuel.Renderer`.
- `public/js/main.js`: funções `openCardSpotlight` / `closeCardSpotlight`, integração com `openActionModal`, clique na arena, clique no banner do Inspetor e tecla `Escape`.
- `public/css/styles.css`: estilos, bordas/brilhos por tipo e `@keyframes` do Spotlight e `.action-modal-card-preview`.
- `public/css/mobile/modals.css`: dimensões e responsividade do Spotlight em telas `<= 900px`.

---

## Critérios de Verificação
1. `node --check public/js/ui/renderer.js` e `node --check public/js/main.js` sem erros.
2. Balanceamento de chaves `{}` válido em `public/css/styles.css` e `public/css/mobile/modals.css`.
3. Teste em Node (`vm`) validando `Renderer.buildCardSpotlightContent` para Monstro (com buff de campo e escudo), Magia, Armadilha e Magia de Campo.
4. Verificação visual no navegador exibindo o efeito ao clicar em uma carta revelada.
