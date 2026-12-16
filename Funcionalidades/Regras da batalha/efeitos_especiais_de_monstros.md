# Efeitos Especiais de Monstros

## Objetivo
Permitir que cartas do tipo **Monstro** possuam habilidades especiais opcionais armazenadas no banco de dados (`special_effect`), ampliando a profundidade estratégica das partidas e a criação de cartas personalizadas no **Estúdio de Cartas**, enquanto todas as cartas iniciais permanecem sem efeito especial (`null`) por padrão.

---

## Regras de Negócio

### 1. Persistência no Banco de Dados
- A tabela `cards` (`prisma/schema.prisma`) possui a coluna opcional `special_effect` (`String?`), contendo JSON estruturado `{ trigger, action, value }` ou `NULL`.
- Todas as **30 cartas oficiais do seed** (`src/db/seed.js`) permanecem com `special_effect = null`.
- Apenas cartas com `type === 'monster'` aceitam `specialEffect` na API (`/api/cards`). Tentativas de enviar `specialEffect` para Magias ou Armadilhas retornam `400 Bad Request`.

### 2. Gatilhos Suportados
| Gatilho | Código | Quando dispara |
| :--- | :--- | :--- |
| **Ao Invocar / Revelar** | `on_summon` | Ao invocar em modo Ataque ou na 1ª vez que um monstro baixado em Defesa virado para baixo é revelado (por mudança para Ataque ou ao ser atacado). |
| **Ao ser Destruído** | `on_destroy` | Quando o monstro sai do campo por destruição (combate, Magia, Armadilha, Reviravolta ou outro efeito especial). |
| **Ao Vencer Combate** | `on_battle_win` | Quando o monstro destrói um oponente em batalha e permanece vivo em campo. |
| **Passivo em Campo** | `passive` | Permanece ativo enquanto o monstro estiver em campo virado para cima (e no caso do escudo, até ser consumido). |

### 3. Catálogo de Habilidades (Ações)
- **Para gatilhos de evento (`on_summon`, `on_destroy`, `on_battle_win`)**:
  - `draw_cards` (`1–3`): compra até `value` cartas extras do próprio baralho.
  - `heal_lp` (`100–2000`): recupera `value` PV do dono.
  - `damage_lp` (`100–2000`): causa `value` de dano direto nos PV do oponente.
  - `buff_all_allies_atk` (`100–1500`): soma `+value` no ATK de todos os monstros aliados em campo.
  - `debuff_strongest_enemy_atk` (`100–1500`): reduz em `value` o ATK do monstro inimigo mais forte em campo (mínimo `0`).
  - `destroy_strongest_enemy`: destrói o monstro inimigo mais forte em campo.
- **Para gatilho passivo (`passive`)**:
  - `piercing` (**Dano Perfurante**): ao derrotar um monstro em Defesa (`ATK > DEF`), causa `ATK - DEF` de dano nos PV inimigos.
  - `shield_once` (**Escudo Único**): absorve a 1ª destruição que o monstro sofreria (combate, Magia, Armadilha ou Reviravolta), permanecendo no campo com o escudo consumido (`shieldUsed = true`).

### 4. Casos de Borda e Interações
- **Modo de Defesa Oculto**: enquanto `faceDown === true`, efeitos não ativam. Ao ser atacado ou virado manualmente para Ataque, `on_summon` dispara 1 única vez (`specialEffectTriggered = true`) e `shield_once` já protege nesse mesmo combate.
- **Efeito em Cadeia**: efeitos `on_destroy` possuem limite de profundidade de cadeia (`depth <= 4`) para impedir recursão infinita.
- **Interrupção de Combate**: se o efeito `on_summon` de um defensor revelado destruir o atacante ou encerrar o duelo, o cálculo posterior de dano do ataque é interrompido de forma segura.
- **Resgate do Cemitério**: ao retornar do cemitério para a mão via Reviravolta, `specialEffectTriggered` e `shieldUsed` são reiniciados.
- **IA Justa (`npcAI.js`)**: o NPC considera efeitos próprios e efeitos de monstros **visíveis** do jogador, jamais lendo efeitos de cartas `faceDown` ou da mão oculta.

---

## Fluxo e UX
1. **Estúdio de Cartas**: ao selecionar o tipo *Monstro*, o formulário exibe a caixa **Efeito Especial (opcional)** com seletores dinâmicos de Gatilho → Habilidade → Valor e pré-visualização em tempo real.
2. **Coleção e Mesa**: monstros com efeito especial recebem borda/selo dourado (`⚡`, `💀`, `🏆`, `🛡️`) no cabeçalho, marcador azul `🛡️` enquanto o Escudo Único estiver ativo e descrição completa no Inspetor de Cartas e na Coleção.
3. **VFX e Áudio**: ao disparar um efeito especial, escudo ou dano perfurante, a arena exibe banner dedicado (`EFEITO ESPECIAL!` / `ESCUDO ATIVADO!`), partículas/feixes no slot ou HUD, animação 3D de compra para `draw_cards`, áudio procedural (`SFX.playSpecialEffect`, `SFX.playShieldBlock`, `SFX.playHeal`) e registro no histórico de duelo.

---

## Arquivos Impactados
- `prisma/schema.prisma`
- `src/db/database.js`
- `src/db/seed.js`
- `src/routes/cards.js`
- `public/js/data/cards.js`
- `public/js/engine/rules.js`
- `public/js/engine/npcAI.js`
- `public/js/ui/cardStudio.js`
- `public/js/ui/lobby.js`
- `public/js/ui/renderer.js`
- `public/js/ui/sfx.js`
- `public/js/ui/vfx.js`
- `public/js/main.js`
- `public/index.html`
- `public/css/styles.css`

---

## Critérios de Verificação
1. Checagem `node --check` sem erros em todos os `.js` alterados.
2. `npx prisma db push`, `npx prisma generate` e `npm run seed` preservando usuários e mantendo as 30 cartas originais com `specialEffect === null`.
3. Testes automatizados de regras (`rules.js` + `npcAI.js` em `vm`) cobrindo os 4 gatilhos, as 8 ações, Defesa Oculta, Escudo Único em todas as fontes de destruição, caso de borda de interrupção de ataque, resgate do cemitério e sigilo da IA.
4. Testes automatizados da API `/api/cards` em banco SQLite temporário validando criação, edição, listagem e rejeição (`400`) de payloads inválidos.
