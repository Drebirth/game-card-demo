# Elementos de Monstros

## Objetivo
Adicionar afinidades elementais às cartas do tipo **Monstro**, criando vantagem tática na escolha de alvos e punição estratégica para ataques contra fraquezas elementais, mantendo Magias e Armadilhas universais.

---

## Regras de Negócio

### 1. Catálogo de Elementos (exclusivo de Monstros)
| Código | Elemento | Ícone | Forte contra (`+300 ATK`) | Fraco contra (`-300 ATK` + `300 PV` recuo) |
| :--- | :--- | :---: | :--- | :--- |
| `fire` | Fogo | 🔥 | ❄️ Gelo (`ice`) | 💧 Água (`water`) |
| `water` | Água | 💧 | 🔥 Fogo (`fire`) | ⚡ Eletricidade (`electric`) |
| `ice` | Gelo | ❄️ | 🌪️ Ar (`air`) | 🔥 Fogo (`fire`) |
| `air` | Ar | 🌪️ | ⚡ Eletricidade (`electric`) | ❄️ Gelo (`ice`) |
| `electric` | Eletricidade | ⚡ | 💧 Água (`water`) | 🌪️ Ar (`air`) |
| `light` | Luz | ✨ | 🌑 Sombra (`shadow`) *(ao atacar, sem recuo)* | — |
| `shadow` | Sombra | 🌑 | ✨ Luz (`light`) *(ao atacar, sem recuo)* | — |
| `neutral` | Neutro | ⚪ | — | — |

- Apenas cartas com `type === 'monster'` possuem `element` (padrão `'neutral'`).
- Enviar `element` para Magias/Armadilhas ou um código inválido em `/api/cards` retorna `400 Bad Request`.

### 2. Regras de Combate Elemental (`resolveAttack`)
- **Vantagem Elemental** (ex.: Água atacando Fogo, ou Luz ↔ Sombra ao atacar):
  - O atacante recebe **`+300 ATK`** temporário apenas durante o cálculo desse combate (sem alterar `attacker.atk` permanentemente).
- **Desvantagem Elemental** (ex.: Fogo atacando Água):
  - O atacante sofre **`-300 ATK`** temporário (mínimo `0`) durante o cálculo desse combate **e** o dono do atacante recebe **`300 PV` de dano de recuo elemental**.
- **Casos de Borda**:
  - **Modo Defesa e Defesa Oculta**: vale contra alvos em `ATK` e `DEF`. Monstros em Defesa Oculta são revelados primeiro (disparando eventual `on_summon`) e, permanecendo ambos em combate, aplicam o modificador elemental imediatamente.
  - **Armadilhas**: se uma Armadilha anular o ataque antes do combate (`negate_attack`, `negate_and_destroy`, `reflect_damage`), não há bônus nem recuo elemental.
  - **Vitória por Força Bruta / Empate**: mesmo que o atacante em desvantagem vença ou empate, o recuo de `300 PV` é aplicado normalmente (podendo levar os PV a `0`).
  - **IA Justa (`npcAI.js`)**: o NPC avalia vantagens/desvantagens e o recuo apenas em monstros visíveis do jogador (`faceDown === false`), nunca lendo o elemento de monstros ocultos, e evita ataques cujo recuo elemental seja letal para si mesmo.

### 3. Distribuição Oficial e Seed Não-Destrutivo
- Os **17 monstros oficiais** em `SEED_CARDS` (`src/db/seed.js`) possuem distribuição temática cobrindo os 8 elementos.
- `seedDatabase` preenche `element` automaticamente apenas quando `element === null` no banco, preservando alterações manuais feitas no Estúdio de Cartas.

---

## Fluxo / UX
1. **Estúdio de Cartas**: seletor de Elemento visível apenas para Monstros (`#studio-monster-element-field`), prévia em tempo real e selo colorido no catálogo.
2. **Coleção e Mesa**: selo compacto do elemento nos Monstros (Coleção, Mão e Tabuleiro desktop/mobile).
3. **Mira no Combate**: ao selecionar um atacante na Fase de Batalha, alvos revelados exibem destaque verde (`▲ +300`) para vantagem ou carmesim (`▼ -300 / -300 PV`) para fraqueza; monstros `faceDown` não revelam nenhuma dica.
4. **Inspetor, VFX e Logs**: o Inspetor exibe o elemento e suas relações; o combate mostra texto flutuante (`▲ VANTAGEM +300!` / `▼ FRAQUEZA -300! (-300 PV)`) e registro detalhado no histórico.

---

## Arquivos Impactados
- `prisma/schema.prisma` (`Card.element`)
- `src/db/database.js` (`mapCard`)
- `src/db/seed.js` (`SEED_CARDS` e backfill condicional em `seedDatabase`)
- `src/routes/cards.js` (`VALID_ELEMENTS` e `validateCardPayload`)
- `public/js/data/cards.js` (`ELEMENTS_META`, `ELEMENT_CODES`, `getElementMeta`, `createCardInstance`)
- `public/js/engine/rules.js` (`getElementMatchup` e `resolveAttack`)
- `public/js/engine/npcAI.js` (`chooseNpcTrapToActivate` e `pickBestAttack`)
- `public/js/ui/cardStudio.js`, `public/js/ui/lobby.js`, `public/js/ui/renderer.js`, `public/js/ui/vfx.js`
- `public/index.html`, `public/css/styles.css`, `public/css/mobile/arena.css`

---

## Critérios de Verificação
1. `node --check` em todos os arquivos `.js` alterados e chaves `{`/`}` balanceadas nos CSS.
2. `npx prisma db push`, `npx prisma generate` e `npm run seed` preservando usuários/decks existentes.
3. Testes automatizados em Node (`vm`) validando o ciclo dos 5 elementos, Luz ↔ Sombra, Neutro, `ATK`/`DEF`/Defesa Oculta, anulação por Armadilha, recuo letal e sigilo da IA contra cartas `faceDown`.
4. Testes automatizados da API `/api/cards` em banco SQLite temporário validando criação/edição com elemento, padrão `'neutral'`, rejeição `400` para payload inválido e preservação após `seedDatabase`.
