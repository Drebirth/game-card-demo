# Animações de Destruição Elemental

## Objetivo
Dar identidade visual única à destruição de cada carta de monstro na arena de acordo com o seu **elemento** (`fire`, `water`, `ice`, `air`, `electric`, `light`, `shadow`, `neutral`), combinando keyframes CSS proporcionais ao card e partículas/raios em Canvas compartilhado (`#vfx-layer`).

## Regras de Negócio
- A animação exibida é sempre determinada pelo **elemento da carta destruída**, independentemente da origem da destruição:
  - Combate (`playAttackAfter`, tanto alvo destruído quanto atacante destruído em contra-ataque/empate).
  - Armadilha `negate_and_destroy` (`playAttackBefore`).
  - Magia `destroy_monster` (`playSpellBefore` / `playSpellAfter`).
  - Reviravolta d10 `destroy_strongest` (`playTwistEffect`).
  - Efeito Especial `destroy_strongest_enemy` (`playSpecialEvents`).
- Cartas sem elemento definido ou elementos desconhecidos usam automaticamente o fallback `neutral`.
- Quando um monstro estava em **Defesa Oculta** (`faceDown === true`) e é destruído em combate, sua face real é reconstruída antes da animação para revelar nome, arte, atributo e elemento.
- Quando um monstro absorve a destruição via **Escudo Único** (`hasActiveShield`), nenhuma animação de destruição é disparada.
- Todas as durações (`--vfx-dur`) e física de partículas respeitam o multiplicador de velocidade (`1x` / `2x`) e são canceladas com segurança por `VFX.clearAll()`.
- As dimensões das camadas visuais usam porcentagens relativas ao `BoundingClientRect` do slot/carta, garantindo fidelidade tanto no layout Desktop quanto no Mobile.

### Tabela dos 8 Efeitos Aprovados

| Elemento | Código | Efeito Visual | Mecânica CSS + Canvas |
| :--- | :--- | :--- | :--- |
| 🔥 **Fogo** | `fire` | **Vórtice de Chamas & Evaporação** | Pilar ígneo ascendente + evaporação com skew/blur + brasas subindo em espiral (`swirl`). |
| 💧 **Água** | `water` | **Dissolução em Bolhas** | Aura aquática + dissolução vertical `clip-path` com leve balanço + bolhas translúcidas (`bubble`, `sway`). |
| ❄️ **Gelo** | `ice` | **Nevasca Glacial** | Feixe congelante horizontal + varredura `clip-path` lateral + cristais losango e neve soprados (`diamond`). |
| 🌪️ **Ar** | `air` | **Rajada Cortante** | 2 cortes luminosos + 3 faixas horizontais (`clip-path: inset`) voando com skew + rajadas alongadas (`streak`). |
| ⚡ **Eletricidade** | `electric` | **Relâmpago Fulminante** | Raio vertical descendo do topo + onda de choque radial + arcos elétricos zigue-zague e faíscas radiais. |
| ✨ **Luz** | `light` | **Prisma Radiante** | 3 ecos cromáticos (`p-left`, `p-right`, `p-center` com `hue-rotate` + `mix-blend-mode: screen`) + feixes prismáticos e estrelas (`star`). |
| 🌑 **Sombra** | `shadow` | **Fenda do Abismo** | Portal abissal roxo-negro + anel tracejado giratório + carta sugada em espiral + partículas convergindo (`pullTo`). |
| ⚪ **Neutro** | `neutral` | **Colapso Holográfico** | Achatamento CRT em faixa luminosa ciano-branca até ponto central + explosão horizontal de faíscas. |

## Fluxo e UX
1. Antes da re-renderização que limpa o slot destruído (ataque, magia, armadilha, Reviravolta ou efeito especial), `vfx.js` captura o snapshot visual do card (ou reconstrói a partir dos dados da carta no `state`/evento).
2. `VFX.playElementalDestroy(snapshot, element, fallbackPoint)` delega à tabela declarativa `CardDuel.ElementalDestroyVFX.ELEMENT_DESTROY_EFFECTS` (padrão Aberto/Fechado — OCP).
3. O palco temporário `.vfx-el-stage` é posicionado em `position: fixed` sobre as coordenadas exatas da carta destruída e removido automaticamente ao término da animação (ou via `VFX.clearAll()`).
4. Partículas e raios são renderizados no `<canvas class="vfx-canvas">` unificado do `vfx.js`.

## Arquivos Impactados
- `public/js/ui/elementalDestroyVfx.js`: tabela declarativa `ELEMENT_DESTROY_EFFECTS` e motor dos 8 efeitos.
- `public/js/ui/vfx.js`: captura de snapshots de destruição, extensão do `stepCanvas` (`swirl`, `sway`, `pullTo`, `bubble`, `star`, `diamond`, `streak`), e integração nos fluxos de combate, armadilha, magia, Reviravolta e efeitos especiais.
- `public/js/main.js`: passagem do `state` em `playSpellBefore`/`playSpellAfter` e snapshot pré-render em `runTwistSequence`.
- `public/css/styles.css`: classes `.vfx-el-*`, `.vfx-destroy-*` e `@keyframes` dos 8 elementos.
- `public/index.html`: inclusão de `js/ui/elementalDestroyVfx.js` antes de `js/ui/vfx.js` e atualização do query param de cache.

## Critérios de Verificação
- `node --check` sem erros em `public/js/ui/elementalDestroyVfx.js`, `public/js/ui/vfx.js` e `public/js/main.js`.
- Balanceamento de chaves `{}` válido em `public/css/styles.css`.
- Testes em Node (`vm`) cobrindo normalização de todos os 8 elementos + fallback `'neutral'`, execução mockada de `ElementalDestroyVFX.play`, todos os pontos de destruição no `vfx.js` (incluindo proteção por Escudo e `clearAll()`) e regressão de `rules.js` / `npcAI.js`.
