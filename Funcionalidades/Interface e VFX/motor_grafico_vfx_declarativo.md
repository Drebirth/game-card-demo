# Motor Gráfico VFX Declarativo para Cartas (Especificação)

> **Status:** Fases 1, 2 e 3 implementadas (`vfxEngine.js`, integração `VFX.playPreset` em `vfx.js`, campo opcional `vfxPreset` em `schema.prisma`/`database.js`/`src/routes/cards.js`/`public/js/data/cards.js`, e seletor com preview **▶ Testar** em `cardStudio.js`).

## Objetivo
Criar um **motor gráfico leve e declarativo** baseado em **CSS 3D, Web Animations API (WAAPI) e Canvas 2D**, permitindo compor, testar e aplicar efeitos visuais nas cartas por meio de **receitas JSON (`vfxPreset`)**, sem depender de frameworks/bundlers e sem espalhar lógica imperativa específica por carta em `public/js/ui/vfx.js`.

---

## Regras de Negócio e Escopo

- **Baseado em dados (OCP — Aberto/Fechado)**:
  - Cada efeito visual é descrito por uma receita JSON contendo uma lista de **primitivas atômicas** (ex.: `flight`, `hologram`, `slash`, `ring`, `particles`, `shake`, `flash`, `scalePulse`).
  - Novas cartas criadas no **Card Studio (Admin)** podem selecionar um `vfxPreset` pronto ou herdar automaticamente o preset padrão do seu `type` + `element`.
- **Sincronização e economia de rede (PvP / NPC)**:
  - O servidor e o motor de regras (`rules.js`) continuam puros e nunca enviam CSS/JS pela rede — trafegam apenas o **identificador do preset** (ex.: `fire_slash`, `arcane_beam`, `neon_drop`).
- **Velocidade e interrupção segura**:
  - Toda duração declarada na receita passa automaticamente por `VFX.scaleMs(...)`, respeitando o toggle **1x / 2x**.
  - Execuções usam `try/finally` e registro de animações/timers para que `VFX.clearAll()` cancele e remova imediatamente todos os nós criados em `#vfx-layer` ao reiniciar ou sair do duelo.
- **Execução headless (testes Node)**:
  - Sem `document`, `VFXEngine.play(...)` deve resolver imediatamente como *no-op* seguro sem lançar exceções.
- **Acessibilidade e segurança**:
  - Receitas aceitam apenas primitivas registradas em *whitelist* (nunca `eval` ou JS arbitrário salvo no banco).
  - Quando `prefers-reduced-motion: reduce` estiver ativo, suprime tremores (`shake`), *flicker* e excesso de partículas, mantendo apenas feedback luminoso discreto.

---

## Arquitetura do Motor (4 Camadas)

### 1. Registro de Primitivas (`vfxPrimitives.js` ou módulo em `vfx.js`)
Cada primitiva segue um contrato único (`ISP`/`LSP`):

```js
// Assinatura padrão de uma primitiva
async function primitive(ctx, params) {}
// ctx = { sourceEl, targetEl, fromRect, toRect, layer, canvas, color, scaleMs, isStale }
```

Primitivas iniciais planejadas:
- `flight`: move um clone FLIP entre `fromRect` e `toRect` (`style`: `arc` | `direct` | `slam`).
- `scalePulse` / `shake` / `flash`: feedbacks rápidos no elemento de origem ou destino.
- `ring`: onda expansiva circular centrada no slot alvo ou na arena.
- `slash`: feixe diagonal de corte no impacto.
- `hologram`: projeção vertical CSS 3D com *scanlines* (ver `holograma_3d_ataque.md`).
- `particles`: burst ou emissão contínua no `<canvas>` usando cor e contagem parametrizadas.
- `banner`: faixa curta de título/efeito reutilizando `playBanner`.

### 2. Receita Declarativa (`vfxPreset` JSON)
Estrutura sugerida para cada receita:

```json
{
  "id": "fire_slash",
  "label": "Corte Ígneo",
  "color": "#f97316",
  "steps": [
    { "fx": "hologram", "duration": 220, "params": { "intensity": 0.9 } },
    { "fx": "flight", "duration": 180, "params": { "style": "slam" } },
    { "fx": "slash", "parallel": true, "duration": 240, "params": { "angle": -28 } },
    { "fx": "particles", "parallel": true, "duration": 360, "params": { "count": 26, "spread": 1.2 } },
    { "fx": "shake", "duration": 160, "params": { "target": "defender", "power": 6 } }
  ]
}
```

### 3. Executor de Timeline (`VFXEngine.play(presetOrId, ctx)`)
- Resolve o preset pelo ID (com fallback para `ELEMENT_COLORS` + preset padrão do tipo).
- Itera pelos `steps`:
  - `parallel: true` inicia junto com o passo anterior (agrupado via `Promise.all`).
  - `parallel: false` (padrão) aguarda a conclusão antes de seguir.
- Checa `ctx.isStale()` entre etapas para interromper imediatamente animações de duelos encerrados.

### 4. Editor & Preview no Card Studio *(Fase 2 — Opcional)*
- Painel visual para selecionar gatilho (`onSummon`, `onAttack`, `onActivate`, `onDestroy`), montar passos, escolher cor/duração/intensidade e clicar em **▶ Testar** em uma carta de exemplo ao vivo.
- Salva o JSON validado no catálogo ou vincula o `vfxPreset` à carta (campo opcional com `@default(...)` em `prisma/schema.prisma`, preservando dados existentes).

---

## Fluxo / UX

1. A engine dispara uma ação (ex.: invocação, ataque, ativação de magia/campo ou destruição).
2. `VFX` seleciona o `vfxPreset` da carta (ou o padrão do elemento/tipo).
3. `VFXEngine.play(preset, ctx)` executa a timeline no `#vfx-layer` e no `<canvas>` 2D.
4. Ao finalizar (ou cancelar), `finally` remove os clones temporários e libera a UI para a próxima ação.

---

## Roadmap de Implementação

1. **Fase 1 (Base declarativa)**: extrair primitivas existentes de `vfx.js`, criar `VFXEngine.play` e migrar os presets padrão de **ataque**, **invocação** e **ativação de campo**.
2. **Fase 2 (Integração com cartas)**: permitir vincular `vfxPreset` opcional por carta (com fallback seguro por elemento/tipo) e validar schema no backend (`src/routes/cards.js`).
3. **Fase 3 (Card Studio VFX Editor)**: adicionar tela de preview ao vivo e montagem visual de receitas com validação em *whitelist*.

---

## Arquivos Impactados (quando for implementado)

- `public/js/ui/vfxEngine.js` *(novo)* — registro de primitivas, catálogo de presets padrão e executor de timeline (`VFXEngine.play`).
- `public/js/ui/vfx.js` — delegação gradual das funções `playAttackBefore`, `playSummonEffect`, `playFieldActivate` e `playElementalDestroy` para o `VFXEngine`.
- `public/css/styles.css` — keyframes reutilizáveis consumidos pelas primitivas (`.vfx-prim-ring`, `.vfx-prim-slash`, `.vfx-prim-shake`, etc.).
- `prisma/schema.prisma` & `src/routes/cards.js` *(Fase 2)* — campo opcional para `vfxPreset` (JSON ou ID) com fallback seguro e sem mudanças destrutivas.
- `public/js/ui/cardStudio.js` *(Fase 3)* — editor visual e preview de receitas VFX.

---

## Critérios de Verificação

- **Sintaxe**: `node --check` em todos os arquivos JS criados/modificados e balanceamento `{}` no CSS.
- **Headless (Node)**: executar `VFXEngine.play` sem `document` e validar que resolve sem erros.
- **Whitelist e validação**: confirmar que primitivas desconhecidas ou parâmetros inválidos são ignorados/rejeitados com segurança (sem executar código arbitrário).
- **Cancelamento limpo**: interromper uma sequência com `isStale() === true` e `VFX.clearAll()`, garantindo ausência de clones/timers pendentes.
- **Velocidade 1x/2x**: verificar que a duração total respeita `VFX.scaleMs`.
- **Regressão visual**: garantir compatibilidade com os efeitos já existentes (`animacoes_de_ataque_e_som.md`, `animacoes_destruicao_elemental.md`, `holograma_3d_ataque.md` e `background_holografico_campo.md`).
