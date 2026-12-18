# Pendência — Artes Oficiais da Expansão Magia de Campo (9 Cartas)

> **Status:** Pendente — aguardando reset de cota do Nano Banana (`image-generator`, erro `HTTP 429 RESOURCE_EXHAUSTED` ocorrido em 18/12/2026 às ~10:07 BRT, previsão de reset ~4h45m).

## Objetivo
Gerar, aprovar (3 opções por carta, avançando uma carta por vez) e integrar ao catálogo oficial (`SEED_CARDS`) as ilustrações das **9 cartas da expansão Magia de Campo** (`8` campos elementais `f_*` + `1` magia de remoção de campo `s_field_dispeller`) no estilo **TCG Cyberpunk / Arena Neon**, sem texto ou moldura interna.

---

## Regras de Negócio e Progresso Atual

### 1. Progresso das Cartas (4 / 9 Aprovadas)

#### Cartas já aprovadas via Nano Banana (aguardando integração em lote)
1. **🔥 Fogo — `f_volcanic_caldera` (Caldeira Vulcânica):** **Opção 3** aprovada  
   - Origem aprovada: `C:/Users/Danie/.gemini/antigravity/brain/77706342-e337-4cd8-bd28-9a1c68b58385/f_volcanic_caldera_opt3_1797598466157.jpg`
2. **💧 Água — `f_ocean_abyss` (Abismo Oceânico):** **Opção 2** aprovada  
   - Origem aprovada: `C:/Users/Danie/.gemini/antigravity/brain/77706342-e337-4cd8-bd28-9a1c68b58385/f_ocean_abyss_opt2_1797598647974.jpg`
3. **❄️ Gelo — `f_cryo_tundra` (Tundra Criogênica):** **Opção 1** aprovada  
   - Origem aprovada: `C:/Users/Danie/.gemini/antigravity/brain/77706342-e337-4cd8-bd28-9a1c68b58385/f_cryo_tundra_opt1_1797598902869.jpg`
4. **🌪️ Ar — `f_strato_cyclone` (Ciclone Estratosférico):** **Opção 3** aprovada  
   - Origem aprovada: `C:/Users/Danie/.gemini/antigravity/brain/77706342-e337-4cd8-bd28-9a1c68b58385/f_strato_cyclone_opt3_1797599143087.jpg`

#### Cartas pendentes de geração via Nano Banana após reset de cota (5 / 9)
5. **⚡ Eletricidade — `f_voltaic_storm` (Tempestade Voltaica)** — próxima da fila
6. **✨ Luz — `f_photon_sanctuary` (Santuário Fotônico)**
7. **🌑 Sombra — `f_umbral_domain` (Domínio Umbral)**
8. **⚪ Neutro — `f_titanium_coliseum` (Coliseu de Titânio)**
9. **🌀 Remoção — `s_field_dispeller` (Dissipador de Campo)**

### 2. Padrão de Integração Esperado
- Seguir as diretrizes de [artes_oficiais_cartas.md](file:///c:/Users/Danie/Estudos/JS/Projetos/Card-Game-Demo/Funcionalidades/Cartas%20e%20Deck/artes_oficiais_cartas.md):
  - Padronizar as 9 imagens aprovadas em `public/img/cards/<code>.jpg` (`512×512`, JPG qualidade `85`).
  - Definir `image_url: '/img/cards/<code>.jpg'` nas 9 entradas correspondentes de `SEED_CARDS` em `src/db/seed.js`.
  - Executar `npm run seed` para preencher `imageUrl` apenas nas cartas sem edição manual prévia.

---

## Fluxo e UX na Retomada
1. Após o reset da cota do Nano Banana, gerar **3 opções** para **⚡ Eletricidade (`f_voltaic_storm`)** e aguardar escolha do usuário.
2. Repetir o mesmo fluxo sequencial (uma carta por vez) para **Luz**, **Sombra**, **Neutro** e **Dissipador de Campo**.
3. Com as **9/9 artes aprovadas**, converter/copiar todas para `public/img/cards/`, atualizar `src/db/seed.js`, executar o seed, atualizar `artes_oficiais_cartas.md` e concluir (ou remover) esta pendência.
4. Enquanto pendentes, as cartas continuam exibindo normalmente o fallback via `icon` na UI sem impacto funcional.

---

## Arquivos Impactados (Planejados)
- `public/img/cards/f_*.jpg` e `public/img/cards/s_field_dispeller.jpg` — 9 artes finais `512×512`.
- `src/db/seed.js` — adição de `image_url` nas 9 cartas da expansão Magia de Campo.
- `Funcionalidades/Cartas e Deck/artes_oficiais_cartas.md` — atualização da cobertura do catálogo após conclusão.
- `Funcionalidades/Cartas e Deck/pendencia_artes_magia_de_campo.md` — este registro de pendência.

---

## Critérios de Verificação
1. Todas as 9 cartas da expansão Magia de Campo aprovadas pelo usuário (3 opções avaliadas por carta).
2. Todos os 9 arquivos salvos em `public/img/cards/<code>.jpg` em `512×512`.
3. `node --check src/db/seed.js` e `npm run seed` executados sem erro, confirmando `imageUrl` preenchido em `data/card_duel.db`.
4. Atualização de `artes_oficiais_cartas.md` refletindo a nova cobertura e encerramento desta pendência.
