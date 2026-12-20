# Magia de Equipamento (`type: 'equip'`)

> **Status:** Implementada.

## Objetivo
Criar a categoria oficial **Magia de Equipamento** (`type: 'equip'`) para cartas mágicas que se **vinculam a um monstro aliado em campo**, permanecendo **ativas e viradas para cima (`faceDown: false`) na zona de Magias/Armadilhas** enquanto o monstro estiver na mesa (estilo Equipamento Clássico).

---

## Regras de Negócio

- **Categoria e catálogo (`type: 'equip'`)**:
  - Usa o campo `Card.type` já existente no banco (`monster`, `spell`, `equip`, `field`, `trap`), sem exigir alteração de schema Prisma.
  - Migração idempotente em `src/db/seed.js` converte **Sobrecarga** (`s_overload`, +500 ATK) e **Sobrecarga Máxima** (`s_max_overload`, +800 ATK) de `spell` para `equip`, preservando códigos, coleções e decks existentes.
  - Efeitos suportados em `CARD_EFFECT_SPECS.equip` (API, Engine, IA e Estúdio de Cartas):
    - `buff_atk` (`+X ATK`, inteiro `50–3000`, alvo `ally_monster`)
    - `buff_def` (`+X DEF`, inteiro `50–3000`, alvo `ally_monster`)
    - `extra_attack` (`+X ataque(s) extra por turno`, inteiro `1–2`, ex.: `1` permite atacar 2x/turno, alvo `ally_monster`)
- **Formas de ativação, posicionamento e limites**:
  - Pode ser **ativada direto da mão**: posiciona-se preferencialmente **diretamente abaixo do monstro equipado** (`spellTrapZone[targetSlot]`, via `Rules.findPreferredEquipSlot`); se esse espaço já estiver ocupado, usa o slot vazio mais próximo por distância crescente.
  - Pode ser **baixada virada para baixo** primeiro e ativada depois: neste caso, **permanece exatamente no local atual (`index`)** onde já estava baixada.
  - **Múltiplos equipamentos por monstro** são permitidos (acumulativos em ATK, DEF e ataques extras), limitados apenas pelos 5 espaços da zona de M/A.
  - Uma Magia de Equipamento já ativa (`faceDown === false`) **não pode ser reativada**.
- **Cálculo dinâmico e ataques múltiplos**:
  - Os bônus **não** alteram `monster.atk` / `monster.def` base; são calculados dinamicamente por `Rules.getEffectiveMonsterStats(state, monster)` somando `fieldMod` + `equipMod`.
  - Ataques múltiplos usam `attacksUsedThisTurn` e `Rules.getMaxAttacksPerTurn(state, monster)` (`1 + extraAttacks`). Os contadores são zerados a cada `endTurn`.
- **Ciclo de vida do vínculo (Equipamento Clássico)**:
  - Armazenado em `card.equippedTo = { ownerKey, slot, cardId }`.
  - Se o monstro vinculado mudar para posição de **Defesa**, o equipamento **permanece ativo** até o monstro sair de campo.
  - Quando o monstro vinculado é **destruído/sai de campo** (`tryDestroyMonster`), todas as Magias de Equipamento vinculadas a ele são removidas da zona de M/A, têm `equippedTo` limpo e são enviadas automaticamente ao **cemitério** do respectivo dono com registro no histórico.
  - Se uma Magia de Equipamento for resgatada do cemitério (ex.: Reviravolta), `equippedTo` e `attacksUsedThisTurn` são resetados.
- **Anti-spoiler e PvP**:
  - No PvP (`src/ws/pvpSession.js`), `equippedTo.ownerKey` é remapeado pela perspectiva de cada jogador (`player` vs `npc`).
  - Se um monstro equipado do oponente estiver em Defesa Oculta (`faceDown === true`), a carta de equipamento exibe apenas `🔗 Monstro M<slot+1>`, sem vazar o nome do monstro oculto.
- **Inteligência Artificial (`npcAI.js`)**:
  - Suporta ativação e escolha de alvo para `buff_atk`, `buff_def` e `extra_attack`, respeita o bloqueio de reativação de equipamento ativo e executa ataques extras quando disponíveis.

---

## Fluxo / UX

- **Na mão**: clicar em uma Magia de Equipamento abre o modal com **Equipar em Monstro** e **Baixar Virada para Baixo**.
- **Baixada no campo**: clicar abre o modal com **Equipar em Monstro**.
- **Seleção de alvo**: ao entrar em modo de alvo (`state.pendingSpellAction`), o **Inspetor fica fixo na magia sendo conjurada** e o **hover/Spotlight dos monstros fica temporariamente bloqueado** até concluir ou cancelar a ação.
- **Ativa no campo**:
  - Permanece virada para cima com holograma 3D contínuo esmeralda-ciano (`#14b8a6`, selo `🔗 EQUIP`).
  - Exibe chip `🔗 <Monstro>` na carta e destaque visual **sincronizado** (`.zone-slot.is-equip-linked-hover`) ao passar o mouse sobre a Magia de Equipamento ou sobre o Monstro equipado.
  - Clicar em um equipamento ativo abre o **Spotlight** com o resumo do efeito e o monstro vinculado.
- **Lobby e Estúdio de Cartas**: novo filtro **Equipamentos**, contador `Equips` no breakdown do deck e opção **Magia de Equipamento** com `buff_atk`, `buff_def` e `extra_attack`.

---

## Arquivos Impactados

- **Backend**: `src/db/database.js`, `src/db/seed.js`, `src/routes/cards.js`, `src/ws/pvpSession.js`.
- **Engine & Dados**: `public/js/data/cards.js`, `public/js/engine/rules.js`, `public/js/engine/npcAI.js`.
- **UI & VFX**: `public/js/ui/vfx.js`, `public/js/ui/renderer.js`, `public/js/ui/lobby.js`, `public/js/ui/cardStudio.js`, `public/js/main.js`.
- **Estilos & Marcação**: `public/css/styles.css`, `public/index.html`.

---

## Critérios de Verificação

- Ativar `equip` da mão ocupa 1 slot em `spellTrapZone` com `faceDown: false`, sem enviar ao cemitério e sem mutar `monster.atk` / `monster.def` base.
- Baixar `equip` e ativar depois do campo mantém a carta no mesmo slot com `faceDown: false`.
- Tentar reativar equipamento já ativo (`faceDown === false`) é bloqueado por `Rules.canActivateSpell`.
- Empilhar `buff_atk` + `buff_def` + `extra_attack` acumula stats dinâmicos e libera exatamente `1 + extraAttacks` ataques por turno, resetando em `endTurn`.
- Destruir o monstro equipado envia automaticamente todas as Magias de Equipamento vinculadas ao cemitério.
- Mudar o monstro equipado para Defesa mantém o equipamento ativo.
- IA do NPC equipa `buff_atk` / `buff_def` / `extra_attack`, não entra em loop de reativação e realiza ataques extras.
- PvP remapeia `equippedTo.ownerKey` corretamente para ambos os clientes.
- Hover e Spotlight ficam suprimidos durante `state.pendingSpellAction`, mantendo o Inspetor fixo na magia em seleção de alvo.
- Seed idempotente (`npm run seed`) migra `s_overload` e `s_max_overload` para `type: 'equip'`.
