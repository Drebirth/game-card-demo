# Música de Fundo de Combate (BGM Híbrida)

## Objetivo
Fornecer trilha sonora gratuita, adaptativa e contínua durante os duelos na Arena sem exigir arquivos externos, oferecendo ainda suporte automático para arquivos `.mp3`/`.ogg` gratuitos colocados pelo usuário em `public/audio/`.

## Regras de Negócio
- **Modo Híbrido (Synthwave Procedural + Arquivos Locais)**:
  - Sem arquivos externos: o sequenciador Web Audio API (`CardDuel.BGM`) gera uma trilha Synthwave Neon ao vivo com baixo, pad, arpejo e bateria eletrônica leve.
  - Com arquivos locais em `public/audio/`: busca automaticamente nesta ordem: `audio/battle_lv<nivel>.mp3`, `audio/battle_lv<nivel>.ogg`, `audio/battle.mp3`, `audio/battle.ogg`, validando que a resposta HTTP possui `Content-Type: audio/*` (ignorando o fallback HTML da SPA).
- **Trilha Adaptativa**:
  - **Nível 1**: 116 BPM (Lá menor) — equilibrada.
  - **Nível 2**: 122 BPM (Ré menor) — tática/misteriosa.
  - **Nível 3**: 132 BPM (Mi menor) — intensa de chefe.
  - **Modo Crítico (`<= 1200 PV`)**: quando qualquer duelista atinge 1200 PV ou menos, o andamento acelera em `+10%` BPM no sintetizador (ou `playbackRate = 1.06` em arquivo de áudio).
- **Ciclo de Vida**:
  - Toca exclusivamente na Arena de Duelo (`startBattle`), faz fade-out suave ao sair para o Lobby (`stop(true)`) e reproduz uma fanfarra curta ao encerrar o duelo (`playOutcomeStinger` para vitória, derrota ou empate).
- **Controles Independentes**:
  - Botão `🎵` / `🎵✕` (`card_duel_bgm_muted`) e slider de volume 0–100% (`card_duel_bgm_volume`, padrão `0.35`) persistidos em `localStorage`, independentes dos efeitos sonoros (`CardDuel.SFX`).

## Fluxo e UX
1. Ao iniciar um duelo, a música do nível correspondente começa com fade-in suave.
2. Caso o navegador bloqueie reprodução automática antes da primeira interação, o primeiro clique/toque na Arena (`BGM.unlock()`) libera o áudio automaticamente.
3. Ao lado do botão de efeitos sonoros (`🔊`), o jogador pode silenciar apenas a música (`🎵`) ou ajustar o volume no slider.
4. Quando os PV de qualquer lado caem para `<= 1200`, a trilha acelera automaticamente.
5. Ao finalizar o duelo, a música faz fade-out e toca a fanfarra correspondente; ao voltar ao Lobby, o áudio é encerrado.

## Arquivos Impactados
- `public/js/ui/bgm.js` — módulo `CardDuel.BGM` (sequenciador Synthwave, detector de áudio local, controles e fanfarra).
- `public/audio/README.txt` — instruções para adicionar faixas gratuitas `.mp3`/`.ogg`.
- `public/index.html` e `public/css/styles.css` — inclusão de `bgm.js` e controles `.bgm-control-group` / `.bgm-volume-slider`.
- `public/js/main.js` — integração do ciclo de vida da música, estado crítico e eventos dos controles.

## Critérios de Verificação
- `node --check` sem erros em `public/js/ui/bgm.js` e `public/js/main.js`.
- Testes headless em Node validando volume padrão (`0.35`), clamping `[0, 1]`, `toggleMute`, `startBattle`, `setCritical`, `playOutcomeStinger`, `stop`, e detecção segura em `resolveCustomAudioUrl` (rejeitando `text/html` do fallback SPA e aceitando apenas `audio/*`).
- Reexecução das suítes de regressão sem falhas.
