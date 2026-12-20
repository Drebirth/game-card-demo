# Layout Mobile Modular (Arena Neon)

## 1. Objetivo

Adaptar todas as telas jogáveis do **Card Duel — Arena Neon** para dispositivos móveis (`<= 900px`) com base nos protótipos visuais de `stitch_arena_neon_card_duel/`, mantendo **separação estrita de estilos por módulo/tela** em arquivos CSS exclusivos dentro de `public/css/mobile/`, sem alterar a experiência desktop (`> 900px`) e sem quebrar animações de VFX ou regras de privacidade do duelo.

---

## 2. Regras de Negócio & Arquitetura Modular CSS

Cada tela e grupo funcional possui seu próprio arquivo CSS mobile carregado em `public/index.html` com `media="(max-width: 900px)"` logo após `css/styles.css`:

| Arquivo | Responsabilidade Exclusiva |
| :--- | :--- |
| `public/css/mobile/base.css` | Prevenção de overflow horizontal, `safe-area-inset-bottom`, `.app-shell`, `.topbar` base, `.panel`, alvos de toque (`.btn`), pílulas e `.filter-group` rolável horizontalmente. |
| `public/css/mobile/auth.css` | Tela de Login e Cadastro (`#view-auth`), cartão centralizado, abas 50/50 e inputs com `font-size: 16px` (prevenção de zoom automático no iOS). |
| `public/css/mobile/lobby.css` | Quartel General (`#view-lobby`): cabeçalho em grade, priorização vertical (`PvP Online` → `Oponente NPC` → `Coleção` → `Meu Deck Ativo`), coleção em 2 colunas e botões `−`/`+` táteis. |
| `public/css/mobile/card-studio.css` | Estúdio de Cartas (`#view-cards-studio`): barra de busca/filtros adaptada, catálogo em lista vertical de 1 coluna, prévia ao vivo centralizada e formulário de criação/edição sem zoom de entrada. |
| `public/css/mobile/arena.css` | Arena de Duelo (`#view-arena`): `header.topbar` oculto (`display: none`) para maximizar o espaço vertical do duelo, card unificado do oponente (borda magenta, mini-cartas da mão no canto superior direito e rodapé `Mão • Baralho • Cemitério`), tabuleiro unificado 2×5 com faixa central `Deck: X ── COMBATE ── Deck: Y` preservando `#npc-deck-pile`/`#player-deck-pile` para o VFX, barra de ações abaixo do tabuleiro (com botão `🏳️ Desistir` exclusivo do mobile), card unificado do jogador (borda ciano + mão em carrossel compacto exibindo miniatura de arte/ícone) e abas inferiores (`Inspetor de Carta` \| `Histórico do Duelo`). |
| `public/css/mobile/modals.css` | Modais (`#action-modal`, `#trap-modal`, `#gameover-modal`, `#twist-modal`, `#graveyard-modal`, `#studio-delete-modal`, `#change-password-modal`, `#pvp-modal`) com altura segura (`88dvh`), rolagem interna e alinhamento inferior confortável ao polegar. |

### Restrições Preservadas
- **Isolamento do Desktop**: regras exclusivas de abas mobile (`.arena-mobile-tabs`) ficam ocultas acima de `900px` em `public/css/styles.css`; os arquivos de `public/css/mobile/` só atuam em `max-width: 900px`.
- **Integridade do VFX de Compra**: `#npc-deck-pile` e `#player-deck-pile` nunca são ocultados com `display: none` no mobile; em telas `<= 540px` assumem formato horizontal compacto para liberar 100% da largura às 5 colunas sem perder `getBoundingClientRect()` para `VFX.playDrawAnimation`.
- **Anti-trapaça / Privacidade em Toque**: `inspectCardFromTap` em `public/js/main.js` atualiza `#card-inspector` ao tocar em cartas reveladas, bloqueando inspeção de cartas viradas para baixo do oponente, mão não revelada do oponente e monstros ocultos em modo de defesa.

---

## 3. Fluxo / UX por Tela

1. **Login / Cadastro (`#view-auth`)**: cartão ajustado à largura da tela com botões altos e campos legíveis sem zoom forçado.
2. **Quartel General (`#view-lobby`)**: jogador visualiza imediatamente os cards de **PvP Online (1v1)** e **Oponente NPC** + botão **Duelar Agora**; em seguida navega pela **Coleção** em grade de 2 colunas com filtros horizontais roláveis e gerencia o **Meu Deck Ativo** no final.
3. **Estúdio de Cartas (`#view-cards-studio`)**: lista de cartas em 1 coluna com busca, filtro por tipo rolável e botões `Editar`/`Excluir`. Ao clicar em `+ Nova Carta` ou `Editar` em viewport `<= 900px`, a tela rola suavemente até o painel editor (`.studio-editor-panel`).
4. **Arena de Duelo (`#view-arena`)**: segue o modelo unificado do protótipo Stitch com `header.topbar` oculto no mobile (`<= 900px`) para maximizar a área útil da mesa, card do oponente com mão embutida, tabuleiro 2×5 com divisor `Deck: X ── COMBATE ── Deck: Y`, barra de ações logo abaixo da mesa, card do jogador com mão horizontal compacta e seletor de abas no rodapé alternando entre **Inspetor de Carta** (com suporte a `imageUrl`) e **Histórico do Duelo**.
5. **Modais**: exibidos próximos à base da tela com rolagem interna para opções longas (Reviravolta d10, Cemitério e PvP Online).

---

## 4. Arquivos Impactados

- `public/css/mobile/base.css` (novo)
- `public/css/mobile/auth.css` (novo)
- `public/css/mobile/lobby.css` (novo)
- `public/css/mobile/card-studio.css` (novo)
- `public/css/mobile/arena.css` (layout unificado da Arena Mobile fiel ao Stitch)
- `public/css/mobile/modals.css` (novo)
- `public/index.html` (links CSS `media="(max-width: 900px)"`, cache-busting `?v=...` em CSS/JS, wrappers transparentes no desktop `.arena-opponent-card`, `.arena-board-surface`, `.arena-player-card`, `.mobile-combat-divider` e `#arena-mobile-tabs`)
- `src/app.js` (`Cache-Control: no-cache` para arquivos `.html`)
- `public/css/styles.css` (`display: contents` e `order` preservando a ordem exata do desktop, ocultação de elementos exclusivos mobile acima de `900px` e estilos do Inspetor com imagem)
- `public/js/ui/renderer.js` (labels curtos `M1`–`M5`/`M/A`, `data-position` para destaque ATK/DEF no mobile, `#npc-lp-max`/`#player-lp-max` e suporte a `imageUrl` no Inspetor)
- `public/js/main.js` (`setArenaMobileTab`, `inspectCardFromTap` e bindings de eventos)
- `public/js/ui/cardStudio.js` (`scrollToEditorOnMobile` ao criar/editar carta no mobile)

---

## 5. Critérios de Verificação

1. `node --check public/js/main.js` e `node --check public/js/ui/cardStudio.js` sem erros.
2. Todos os 6 arquivos CSS em `public/css/mobile/` possuem chaves `{` e `}` balanceadas e são servidos com status HTTP `200` (`text/css`) pela aplicação Express.
3. Todos os `<link rel="stylesheet">` de `public/index.html` apontam para arquivos existentes em `public/`.
4. Testes automatizados de regras e IA continuam passando sem regressão.
