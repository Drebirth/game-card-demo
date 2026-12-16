# Baralho Visual na Arena

## Objetivo
Exibir visualmente a pilha do baralho de cada participante (Jogador e NPC) diretamente sobre o tabuleiro da Arena, mostrando de forma imediata quantas cartas ainda restam para comprar.

## Regras de Negócio
- **Contagem sincronizada com o estado**: o contador `#player-deck-pile-count` e `#npc-deck-pile-count` reflete exatamente `(player.deck || []).length` a cada atualização do estado (início do duelo, compra por turno e compra via Reviravolta).
- **Espessura dinâmica da pilha (`data-stack`)**:
  - `10+` cartas: `data-stack="3"` (3 camadas visuais de cartas empilhadas).
  - `4` a `9` cartas: `data-stack="2"` (2 camadas).
  - `1` a `3` cartas: `data-stack="1"` (1 camada + classe `.is-low` destacando alerta de baralho baixo em âmbar).
  - `0` cartas: `data-stack="0"` (classe `.is-empty`, estilo tracejado e legenda `vazio`).
- **Pulso de compra**: quando a quantidade de cartas no baralho diminui dentro do mesmo duelo, aplica brevemente a classe `.is-drawing` para dar feedback visual da compra.

## Fluxo e UX
1. No campo do NPC, a pilha do baralho (`#npc-deck-pile`, tema magenta) aparece à esquerda das zonas de campo.
2. No campo do Jogador, a pilha do baralho (`#player-deck-pile`, tema ciano) aparece à direita das zonas de campo.
3. Cada pilha exibe o número central em destaque, legenda (`cartas`, `carta` ou `vazio`) e tooltip com o total restante.
4. Os contadores compactos nos HUDs (`#npc-deck-count` e `#player-deck-count`) continuam sincronizados.

## Arquivos Impactados
- `public/index.html` — marcação de `#npc-deck-pile` e `#player-deck-pile` dentro de `.board-half`.
- `public/js/ui/renderer.js` — função `renderDeckPile(ownerKey, count)` chamada em `renderHuds(state)`.
- `public/css/styles.css` — layout em 2 colunas de `.board-npc` / `.board-player`, estilos da pilha, estados `.is-low` / `.is-empty` / `.is-drawing` e responsividade.

## Critérios de Verificação
- `node --check` sem erros em `public/js/ui/renderer.js`.
- Teste automatizado com mock de DOM validando atualização de `#npc-deck-pile-count`, `#player-deck-pile-count`, `dataset.stack` (`3`, `2`, `1`, `0`), `.is-low`, `.is-empty` e `.is-drawing` ao comprar cartas até esvaziar o baralho.
- Reexecução das suítes `test_defense_mode.mjs` e `test_twist.mjs` sem regressões.
