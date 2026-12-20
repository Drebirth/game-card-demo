# Empate Técnico (Duelo Travado)

## Objetivo
Encerrar automaticamente duelos **PvE** e **PvP** que entrem em impasse absoluto após o término das cartas de ambos os duelistas, evitando partidas infinitas quando existem monstros em campo mas nenhum lado consegue superar a defesa ou o ataque dos monstros adversários.

---

## Regras de Negócio

### 1. Condições para disparo (`Rules.isTechnicalStalemate`)
O Empate Técnico é acionado em `checkGameOver(state)` quando **todas** as condições abaixo são verdadeiras simultaneamente:
1. O duelo ainda não possui vencedor (`!state.winner`).
2. **A Reviravolta não está disponível no turno atual** (`!state.twist?.available`). Se o turno for múltiplo de 5 e a Reviravolta ainda estiver pendente, o duelo aguarda a resolução ou o pulo da Reviravolta antes de encerrar.
3. **Ambos os baralhos estão vazios** (`deck.length === 0`).
4. **Ambos os jogadores estão sem cartas na mão** (`hand.length === 0`).
5. **Nenhuma magia ou equipamento baixado utilizável** em campo (`!hasUsableFieldSpell`).
6. **Ambos os lados possuem pelo menos 1 monstro em campo** (se apenas um lado tiver monstros, ataques diretos continuam possíveis; se nenhum tiver, aplica-se a regra de esgotamento total).
7. **Trava de combate**: comparando todos os pares entre os dois campos com **ATK/DEF efetivos** (Magia de Campo + Equipamentos + modificador elemental de `+300` em vantagem / `-300` em desvantagem):
   - Nenhum monstro consegue superar a **DEF efetiva** de qualquer monstro adversário (`combatAtk <= effDef`); **e**
   - Nenhum monstro consegue destruir um monstro adversário atualmente em posição **ATK** (`combatAtk <= effAtk`).

### 2. Definição do vencedor
- Vence o duelista/NPC com **mais Pontos de Vida (PV)**.
- Em caso de PV iguais, o duelo termina em **Empate** (`winner = 'draw'`).
- Ao encerrar, `state.twist.available` é desativado e um log `FIM DE DUELO: Empate técnico! ...` é registrado com categoria `'gameover'`.

### 3. Pontos de verificação
Além de `resolveAttack` e `activateSpell`, `checkGameOver(state)` também é executado em:
- `summonMonster`
- `changeMonsterPosition` (ex.: virar último atacante para DEF travando o campo)
- `setSpellOrTrap` (ex.: baixar a última armadilha da mão)
- `skipTwist`, `resolveTwist` (incluindo rolagem `5` anulada) e `completeTwistGraveyardRecovery`
- `endTurn` (com `state.twist.available` atualizado **antes** da compra de turno, evitando encerrar o Turno 5 antes da Reviravolta)

---

## Fluxo / UX
- Quando a trava é detectada, o modal `#gameover-modal` é exibido automaticamente com a razão detalhada (`Empate técnico! Sem cartas e campo travado — ...`).
- No histórico da arena, a mensagem final é destacada com a categoria `gameover`.
- Em turnos de Reviravolta (ex.: Turno 5), o botão/modal de Reviravolta continua disponível normalmente; se o jogador pular ou o efeito não quebrar o impasse, o duelo encerra logo em seguida considerando os PV atualizados.

---

## Arquivos Impactados
- `public/js/engine/rules.js` (`canSideBreakThrough`, `isTechnicalStalemate`, `checkGameOver`, `endTurn`, `summonMonster`, `changeMonsterPosition`, `setSpellOrTrap`, `skipTwist`, `resolveTwist`, `completeTwistGraveyardRecovery`)
- `client/src/types/duel.ts` (`isTechnicalStalemate` na interface `CardDuelRuntime['Rules']`)
- `client/src/services/duelEngineLoader.ts` (cache-busting de `rules.js`)
- `Funcionalidades/Regras da batalha/condicoes_de_vitoria_e_baralho_vazio.md`

---

## Critérios de Verificação
1. `ATK == DEF` e `ATK < DEF` sem cartas na mão/baralho/magias encerram o duelo por maior PV (`player`, `npc`) ou `draw` quando PV empatados.
2. Vantagem elemental (`+300`), Equipamento ou Magia de Campo que permita `ATK efetivo > DEF efetiva` **não** dispara empate técnico.
3. Monstro inimigo em `ATK` destrutível por um atacante do outro lado **não** dispara empate técnico; mudar esse monstro para `DEF` dispara imediatamente.
4. Campo vazio de um dos lados ou presença de magia baixada utilizável **não** dispara empate técnico.
5. Ao avançar do Turno 4 para o Turno 5 com campo travado, a Reviravolta permanece disponível; pular (`skipTwist`) ou resolver sem quebrar a trava encerra o duelo imediatamente.
