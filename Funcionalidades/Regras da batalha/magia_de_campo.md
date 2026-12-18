# Magia de Campo Elemental & Remoção de Terreno

## Objetivo
Adicionar cartas do tipo **Magia de Campo (`field`)** e a magia de remoção **Dissipador de Campo (`destroy_field`)** ao **Card Duel (Arena Neon)**, criando disputa estratégica pelo controle elemental da arena inteira sem ocupar os 5 slots de Magias/Armadilhas.

## Regras de Negócio
- **Arena Global Única**: existe no máximo **1 Magia de Campo ativa por vez** em toda a arena (`state.activeField = { card, ownerKey }`), posicionada no slot exclusivo `#arena-field-slot`.
- **Ativação e Substituição**:
  - Cartas `type: 'field'` são ativadas **diretamente da mão na Fase Principal** (não podem ser baixadas viradas para baixo na zona de M/A), sem limite de substituições por turno.
  - Ao ativar uma nova Magia de Campo enquanto já existir outra ativa, a anterior é enviada imediatamente ao **cemitério do seu dono original**.
- **Destruição Dedicada**:
  - A magia `s_field_dispeller` (*Dissipador de Campo*, `effectType: 'destroy_field'`) destrói a Magia de Campo ativa na arena, enviando-a ao cemitério do seu dono e restaurando o terreno neutro. Só pode ser ativada quando `state.activeField` estiver preenchido.
- **Modificadores Dinâmicos de ATK e DEF** (aplicados aos monstros de ambos os lados enquanto o campo estiver ativo, sem alterar permanentemente os atributos base):
  - **Elementos com fraqueza** (`fire`, `water`, `ice`, `air`, `electric`, `light`, `shadow`): `+300 ATK / +300 DEF` (ou `+effectValue`) para monstros do mesmo elemento do campo, e `-200 ATK / -200 DEF` para monstros do elemento sobre o qual o campo tem vantagem (Fogo → Gelo, Gelo → Ar, Ar → Eletricidade, Eletricidade → Água, Água → Fogo; Luz ↔ Sombra).
  - **Neutro (`neutral`)**: `+200 ATK / +200 DEF` para monstros Neutros, sem penalidade em outros elementos.
  - **Defesa Oculta**: monstros em Defesa virados para baixo aplicam o terreno no cálculo real de combate e ao serem revelados, mas não exibem pistas ao oponente enquanto ocultos.
- **Catálogo Inicial & Card Studio**:
  - O seed oficial inclui as **8 Magias de Campo** (uma para cada elemento: `f_volcanic_caldera`, `f_ocean_abyss`, `f_cryo_tundra`, `f_strato_cyclone`, `f_voltaic_storm`, `f_photon_sanctuary`, `f_umbral_domain`, `f_titanium_coliseum`) e **Dissipador de Campo** (`s_field_dispeller`), concedendo 1 cópia para todos os usuários e integrando-as aos decks dos NPCs Nv. 1–3.
  - O **Card Studio (Admin)** permite criar e editar cartas `field` (elemento + bônus) e magias `destroy_field`.

## Fluxo e UX
- Ao clicar em uma carta `Magia de Campo` na mão durante a Fase Principal, o modal exibe o botão **Ativar Magia de Campo** (ou **Substituir Magia de Campo**, avisando qual carta irá ao cemitério).
- A superfície da arena (`.arena-board-surface`) muda o tema visual para `.field-theme-<elemento>` e exibe a barra `#arena-field-slot` (Desktop e Mobile), que também pode ser inspecionada no **Inspetor de Carta**.
- Monstros em campo exibem ATK/DEF efetivos com seta verde `▲` (buff) ou vermelha `▼` (debuff).
- Na ativação, `VFX.playFieldActivate` dispara banner, onda visual no tabuleiro e explosão de partículas da cor do elemento; ao destruir com *Dissipador de Campo*, `VFX` aplica a animação de destruição elemental correspondente no slot do terreno.

## Arquivos Impactados
- `src/db/database.js`, `src/db/seed.js`, `src/routes/cards.js`
- `src/ws/pvpSession.js`
- `public/js/data/cards.js`, `public/js/engine/gameState.js`, `public/js/engine/rules.js`, `public/js/engine/npcAI.js`
- `public/js/ui/renderer.js`, `public/js/ui/vfx.js`, `public/js/ui/lobby.js`, `public/js/ui/cardStudio.js`, `public/js/main.js`
- `public/index.html`, `public/css/styles.css`, `public/css/mobile/arena.css`

## Critérios de Verificação
- `node --check` em todos os arquivos JS alterados e balanceamento `{}` nos arquivos CSS.
- `npm run seed` idempotente preservando dados e concedendo as 9 novas cartas em `data/card_duel.db`.
- Testes em Node cobrindo ativação/substituição/remoção de terreno, modificadores dinâmicos e combate, IA anti-trapaça do NPC, sessão PvP WebSocket e endpoints `/api/cards` + `/api/me/collection` em banco SQLite temporário isolado.
