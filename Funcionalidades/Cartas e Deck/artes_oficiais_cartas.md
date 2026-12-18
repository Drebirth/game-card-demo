# Artes Oficiais das Cartas (Arena Neon)

## Objetivo
Fornecer ilustrações oficiais no estilo **TCG Cyberpunk / Arena Neon** geradas com Nano Banana e otimizadas para carregamento rápido em desktop e mobile, vinculando-as ao catálogo oficial (`SEED_CARDS`) sem sobrescrever edições manuais feitas pelo **Estúdio de Cartas**.

---

## Regras de Negócio

### 1. Formato, Armazenamento e Paleta Visual
- **Diretório público**: `public/img/cards/<code>.jpg` (servido pelo Express em `/img/cards/<code>.jpg`).
- **Dimensões e compressão**: formato **JPG `512×512`** (qualidade `85`, recorte central `1:1`), garantindo arquivos leves para rede e imagem Docker.
- **Direção de arte por tipo**:
  - **Monstros**: energia e detalhes âmbar/dourado (`#f59e0b`) em fundo escuro (`#070b14`), sem texto nem moldura interna.
  - **Magias**: energia ciano e azul elétrico (`#06b6d4` / `#38bdf8`).
  - **Armadilhas**: energia magenta e roxo neon (`#d946ef` / `#a855f7`).

### 2. Backfill Seguro e Idempotente (`seedDatabase`)
- Em `src/db/seed.js`, cartas de `SEED_CARDS` com arte oficial definem `image_url: '/img/cards/<code>.jpg'`.
- Durante o `seedDatabase(prisma)`:
  - Cartas novas já são criadas com o `imageUrl` oficial.
  - Cartas oficiais **já existentes no banco** recebem o `imageUrl` padrão **apenas se estiverem com `imageUrl` nulo ou vazio** (`!upserted.imageUrl || !String(upserted.imageUrl).trim()`).
  - Cartas cuja imagem foi alterada manualmente via **Estúdio de Cartas** (`PUT /api/cards/:id`) são **preservadas** intactas em execuções futuras de `npm run seed` ou reinicializações do servidor.

### 3. Cobertura Atual do Catálogo Oficial (31 / 39)
- **Cartas já ilustradas (31)**:
  - **Monstros (17/17 — 100%)**: `m_cyber_dragon`, `m_alpha_predator`, `m_digital_phoenix`, `m_plasma_knight`, `m_shadow_blade`, `m_photon_mage`, `m_optic_sentinel`, `m_swift_drone`, `m_titanium_golem`, `m_neon_guardian`, `m_quantum_titan`, `m_omega_dragon`, `m_voltaic_specter`, `m_crystal_colossus`, `m_prism_valkyrie`, `m_aegis_sentinel`, `m_nova_emperor`.
  - **Magias (7/8)**: `s_overload`, `s_heal_pulse`, `s_plasma_bolt`, `s_short_circuit`, `s_max_overload`, `s_nano_repair`, `s_solar_flare`.
  - **Armadilhas (3/6)**: `t_mirror_shield`, `t_static_barrier`, `t_counter_shock`.
  - **Magias de Campo (4/8)**: `f_volcanic_caldera`, `f_ocean_abyss`, `f_cryo_tundra`, `f_strato_cyclone`.
- **Cartas aguardando lote final de armadilhas (3)** *(mantêm fallback para `icon` até geração complementar)*:
  - **Armadilhas (3)**: `t_gravity_field`, `t_reflect_pulse`, `t_emp_collapse`.
- **Expansão Magia de Campo pendente de geração (5)** *(aguardando reset de cota do Nano Banana; ver [pendencia_artes_magia_de_campo.md](file:///c:/Users/Danie/Estudos/JS/Projetos/Card-Game-Demo/Funcionalidades/Cartas%20e%20Deck/pendencia_artes_magia_de_campo.md))*:
  - **Campos Elementais (4 pendentes)**: `f_voltaic_storm`, `f_photon_sanctuary`, `f_umbral_domain`, `f_titanium_coliseum`.
  - **Magia de Remoção de Campo (1 pendente)**: `s_field_dispeller`.

---

## Fluxo / UX
- Cartas com `imageUrl` exibem automaticamente sua arte na **Coleção do Lobby**, no **Estúdio de Cartas** (catálogo e prévia), na **Mão e Tabuleiro da Arena** e no **Inspetor de Carta** (desktop e mobile).
- Cartas ainda sem `imageUrl` utilizam automaticamente o `icon` (emoji) como fallback sem quebrar o layout.

---

## Arquivos Impactados
- `public/img/cards/*.jpg` — 31 arquivos JPG `512×512` das artes oficiais já geradas (14 no 1º lote + 13 no 2º lote + 4 da expansão Magia de Campo).
- `src/db/seed.js` — propriedade `image_url` nas 31 cartas e lógica de backfill condicional em `seedDatabase`.

---

## Critérios de Verificação
1. `node --check src/db/seed.js` sem erros.
2. Todos os `image_url` declarados em `SEED_CARDS` (31 cartas) apontam para arquivos existentes `512×512` em `public/img/cards/`.
3. `npm run seed` preenche `imageUrl` nas 31 cartas oficiais do banco local sem alterar usuários, decks ou histórico.
4. Teste em banco SQLite temporário confirma: (a) carta com `imageUrl: null` recebe `/img/cards/<code>.jpg` ao rodar `seedDatabase`; (b) carta com `imageUrl` customizado mantém a URL customizada após novo `seedDatabase`.
