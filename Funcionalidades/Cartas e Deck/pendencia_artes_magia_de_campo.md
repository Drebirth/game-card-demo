# Pendência — Artes Oficiais da Expansão Magia de Campo (9 Cartas)

> **Status:** Parcialmente concluída (`8/9` vinculadas — todos os **8/8 campos elementais** concluídos; `1/9` aguardando reset de cota do Nano Banana — `image-generator`, erro `HTTP 429 RESOURCE_EXHAUSTED` ocorrido em 19/12/2026 às ~12:56 BRT, previsão de reset ~105h25m).

## Objetivo
Gerar, aprovar (3 opções por carta, avançando uma carta por vez) e integrar ao catálogo oficial (`SEED_CARDS`) as ilustrações das **9 cartas da expansão Magia de Campo** (`8` campos elementais `f_*` + `1` magia de remoção de campo `s_field_dispeller`) no estilo **TCG Cyberpunk / Arena Neon**, sem texto ou moldura interna.

---

## Regras de Negócio e Progresso Atual

### 1. Progresso das Cartas (8 / 9 Vinculadas | 1 / 9 Pendente)

#### Cartas já aprovadas e vinculadas (`public/img/cards/<code>.jpg` + `src/db/seed.js`)
1. **🔥 Fogo — `f_volcanic_caldera` (Caldeira Vulcânica):** **Opção 3** aprovada e vinculada em `/img/cards/f_volcanic_caldera.jpg` (`512×512`).
2. **💧 Água — `f_ocean_abyss` (Abismo Oceânico):** **Opção 2** aprovada e vinculada em `/img/cards/f_ocean_abyss.jpg` (`512×512`).
3. **❄️ Gelo — `f_cryo_tundra` (Tundra Criogênica):** **Opção 1** aprovada e vinculada em `/img/cards/f_cryo_tundra.jpg` (`512×512`).
4. **🌪️ Ar — `f_strato_cyclone` (Ciclone Estratosférico):** **Opção 3** aprovada e vinculada em `/img/cards/f_strato_cyclone.jpg` (`512×512`).
5. **⚡ Eletricidade — `f_voltaic_storm` (Tempestade Voltaica):** **Opção 2** aprovada e vinculada em `/img/cards/f_voltaic_storm.jpg` (`512×512`).
6. **✨ Luz — `f_photon_sanctuary` (Santuário Fotônico):** **Opção 2** (Santuário Sagrado em tons brancos) aprovada e vinculada em `/img/cards/f_photon_sanctuary.jpg` (`512×512`).
7. **🌑 Sombra — `f_umbral_domain` (Domínio Umbral):** **Opção 1** (Catedral gótica em ruínas com pilares de caveiras e eclipse) aprovada e vinculada em `/img/cards/f_umbral_domain.jpg` (`512×512`).
8. **⚪ Neutro — `f_titanium_coliseum` (Coliseu de Titânio):** **Opção 2** (Arena circular rebitada sob céu estrelado sem holofotes) aprovada e vinculada em `/img/cards/f_titanium_coliseum.jpg` (`512×512`).

#### Carta pendente de geração via Nano Banana após reset de cota (1 / 9)
9. **🌀 Remoção — `s_field_dispeller` (Dissipador de Campo)** — próxima e última da fila

### 2. Padrão de Integração Esperado
- Seguir as diretrizes de [artes_oficiais_cartas.md](file:///c:/Users/Danie/Estudos/JS/Projetos/Card-Game-Demo/Funcionalidades/Cartas%20e%20Deck/artes_oficiais_cartas.md):
  - Padronizar as 9 imagens aprovadas em `public/img/cards/<code>.jpg` (`512×512`, JPG qualidade `85`).
  - Definir `image_url: '/img/cards/<code>.jpg'` nas 9 entradas correspondentes de `SEED_CARDS` em `src/db/seed.js`.
  - Executar `npm run seed` para preencher `imageUrl` apenas nas cartas sem edição manual prévia.

---

## Fluxo e UX na Retomada
1. Todas as **8 Magias de Campo** (`f_volcanic_caldera`, `f_ocean_abyss`, `f_cryo_tundra`, `f_strato_cyclone`, `f_voltaic_storm`, `f_photon_sanctuary`, `f_umbral_domain` e `f_titanium_coliseum`) já exibem sua arte oficial no Lobby, Estúdio de Cartas, Arena e Inspetor.
2. Após o reset da cota do Nano Banana, gerar **3 opções** para **🌀 Dissipador de Campo (`s_field_dispeller`)** e aguardar escolha do usuário.
3. Ao aprovar a carta restante, converter/copiar para `public/img/cards/s_field_dispeller.jpg` (`512×512`), atualizar `src/db/seed.js`, executar o seed, atualizar `artes_oficiais_cartas.md` e concluir esta pendência.
4. Enquanto pendente, `s_field_dispeller` continua exibindo normalmente o fallback via `icon` na UI sem impacto funcional.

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
