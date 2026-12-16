(function () {
    'use strict';

    const root = typeof window !== 'undefined' ? window : globalThis;
    root.CardDuel = root.CardDuel || {};

    let state = null;
    let duelGeneration = 0;
    let pendingTrapResolver = null;
    let pendingTwistContinueResolver = null;
    let pendingGraveyardResolver = null;
    let activeNpcId = null;
    let outcomeStingerPlayed = false;

    function getApis() {
        return {
            Api: root.CardDuel.Api,
            State: root.CardDuel.State,
            Rules: root.CardDuel.Rules,
            NpcAI: root.CardDuel.NpcAI,
            Renderer: root.CardDuel.Renderer,
            Lobby: root.CardDuel.Lobby,
            CardStudio: root.CardDuel.CardStudio,
            VFX: root.CardDuel.VFX,
            SFX: root.CardDuel.SFX,
            BGM: root.CardDuel.BGM
        };
    }

    function syncArenaUtilityButtons() {
        const { VFX, SFX, BGM } = getApis();
        const speedBtn = document.getElementById('btn-toggle-speed');
        if (speedBtn && VFX) {
            const mult = VFX.getSpeedMultiplier ? VFX.getSpeedMultiplier() : 1;
            speedBtn.textContent = `⚡ ${mult}x`;
            speedBtn.classList.toggle('is-fast', mult === 2);
        }
        const soundBtn = document.getElementById('btn-toggle-sound');
        if (soundBtn && SFX) {
            const muted = SFX.isMuted ? SFX.isMuted() : false;
            soundBtn.textContent = muted ? '🔇' : '🔊';
            soundBtn.classList.toggle('is-muted', muted);
        }
        const bgmBtn = document.getElementById('btn-toggle-bgm');
        if (bgmBtn && BGM) {
            const bgmMuted = BGM.isMuted ? BGM.isMuted() : false;
            bgmBtn.textContent = bgmMuted ? '🎵✕' : '🎵';
            bgmBtn.classList.toggle('is-muted', bgmMuted);
        }
        const bgmSlider = document.getElementById('bgm-volume-slider');
        if (bgmSlider && BGM) {
            bgmSlider.value = String(Math.round((BGM.getVolume ? BGM.getVolume() : 0.35) * 100));
        }
    }

    function syncBattleMusicState() {
        const { BGM } = getApis();
        if (!state || !BGM) return;
        if (state.winner) {
            if (!outcomeStingerPlayed) {
                outcomeStingerPlayed = true;
                BGM.playOutcomeStinger(state.winner);
            }
            return;
        }
        const isCritical = state.players.player.lp <= 1200 || state.players.npc.lp <= 1200;
        BGM.setCritical(isCritical);
    }

    async function playSpecialEventsSequence(events, isStale) {
        if (!state || !Array.isArray(events) || events.length === 0) return;
        const { Renderer, VFX } = getApis();
        Renderer.render(state);
        syncBattleMusicState();
        if (VFX && VFX.playSpecialEvents) {
            await VFX.playSpecialEvents(events, state, isStale);
        }
        if (!isStale()) {
            Renderer.render(state);
            syncBattleMusicState();
        }
    }

    function showView(viewId) {
        const views = ['view-auth', 'view-lobby', 'view-cards-studio', 'view-arena'];
        for (let i = 0; i < views.length; i++) {
            const el = document.getElementById(views[i]);
            if (el) {
                el.classList.toggle('hidden', views[i] !== viewId);
            }
        }
    }

    async function syncDuelOutcomeIfNeeded() {
        syncBattleMusicState();
        if (!state || !state.winner || state.resultReported || !state.npcId) return;
        const { Api, Lobby } = getApis();
        if (!Api || !Api.getToken()) return;

        state.resultReported = true;
        try {
            const res = await Api.reportDuelResult({
                npcId: state.npcId,
                outcome: state.winner,
                turns: state.turnNumber,
                playerLp: state.players.player.lp,
                npcLp: state.players.npc.lp
            });

            if (res && res.user && Lobby) {
                Lobby.setCurrentUser(res.user);
            }

            const rewardBox = document.getElementById('gameover-reward');
            if (rewardBox && res && (res.rewardCard || res.unlockedNpc)) {
                rewardBox.innerHTML = '';

                if (res.rewardCard) {
                    const card = res.rewardCard;
                    const cardSection = document.createElement('div');
                    cardSection.innerHTML =
                        '<div class="reward-heading">NOVA CARTA CONQUISTADA!</div>' +
                        '<div class="reward-card-row">' +
                        '<span class="reward-icon">' + (card.icon || '✦') + '</span>' +
                        '<div><strong>' + card.name + '</strong>' +
                        '<div class="reward-desc">' + card.desc + '</div></div>' +
                        '</div>';
                    rewardBox.appendChild(cardSection);
                }

                if (res.unlockedNpc) {
                    const npc = res.unlockedNpc;
                    const unlockSection = document.createElement('div');
                    unlockSection.className = 'unlock-banner';
                    unlockSection.innerHTML =
                        '<div class="reward-heading">🔓 NOVO DUELISTA DESBLOQUEADO!</div>' +
                        '<div class="reward-card-row">' +
                        '<span class="reward-icon">' + (npc.avatar || '🤖') + '</span>' +
                        '<div><strong>' + npc.name + ' (Nv. ' + npc.level + ')</strong>' +
                        '<div class="reward-desc">' + npc.title + ' agora está disponível no Lobby!</div></div>' +
                        '</div>';
                    rewardBox.appendChild(unlockSection);
                }

                rewardBox.classList.remove('hidden');
            }
        } catch (err) {
            console.error('Falha ao registrar resultado do duelo:', err);
        }
    }

    function closeActionModal() {
        document.getElementById('action-modal').classList.add('hidden');
    }

    function openActionModal(title, subtitle, buttons) {
        const modal = document.getElementById('action-modal');
        document.getElementById('action-modal-title').textContent = title;
        document.getElementById('action-modal-subtitle').textContent = subtitle || '';

        const actionsBox = document.getElementById('action-modal-buttons');
        actionsBox.innerHTML = '';

        for (let i = 0; i < buttons.length; i++) {
            const cfg = buttons[i];
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'btn ' + (cfg.className || 'btn-primary');
            btn.textContent = cfg.label;
            btn.disabled = Boolean(cfg.disabled);
            btn.addEventListener('click', () => {
                closeActionModal();
                cfg.onClick();
            });
            actionsBox.appendChild(btn);
        }

        modal.classList.remove('hidden');
    }

    function closeTrapModal(chosenSlot) {
        const modal = document.getElementById('trap-modal');
        modal.classList.add('hidden');
        if (pendingTrapResolver) {
            const resolve = pendingTrapResolver;
            pendingTrapResolver = null;
            resolve(chosenSlot);
        }
    }

    function askPlayerTrap(attackerCard, targetCard, readyTraps) {
        return new Promise(resolve => {
            pendingTrapResolver = resolve;

            const descEl = document.getElementById('trap-modal-desc');
            const optionsEl = document.getElementById('trap-modal-options');

            descEl.textContent = targetCard
                ? attackerCard.name + ' (ATK ' + attackerCard.atk + ') está atacando seu ' + targetCard.name + '! Deseja ativar uma Armadilha?'
                : attackerCard.name + ' (ATK ' + attackerCard.atk + ') está realizando um ataque direto! Deseja ativar uma Armadilha?';

            optionsEl.innerHTML = '';
            for (let i = 0; i < readyTraps.length; i++) {
                const entry = readyTraps[i];
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'btn btn-combat';
                btn.textContent = 'Ativar ' + entry.card.name + ' (' + entry.card.desc + ')';
                btn.addEventListener('click', () => closeTrapModal(entry.slot));
                optionsEl.appendChild(btn);
            }

            document.getElementById('trap-modal').classList.remove('hidden');
        });
    }

    function closeTwistModal() {
        const modal = document.getElementById('twist-modal');
        if (modal) modal.classList.add('hidden');
        if (pendingTwistContinueResolver) {
            const resolve = pendingTwistContinueResolver;
            pendingTwistContinueResolver = null;
            resolve();
        }
    }

    function closeGraveyardModal(chosenIndex = null) {
        const modal = document.getElementById('graveyard-modal');
        if (modal) modal.classList.add('hidden');
        if (pendingGraveyardResolver) {
            const resolve = pendingGraveyardResolver;
            pendingGraveyardResolver = null;
            resolve(chosenIndex);
        }
    }

    function askPlayerGraveyardCard(graveyard) {
        return new Promise(resolve => {
            pendingGraveyardResolver = resolve;
            const list = document.getElementById('graveyard-picker-list');
            list.innerHTML = '';

            for (let i = 0; i < graveyard.length; i++) {
                const card = graveyard[i];
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'graveyard-pick-card card-' + card.type;

                const icon = document.createElement('span');
                icon.className = 'graveyard-pick-icon';
                icon.textContent = card.icon || '✦';

                const info = document.createElement('div');
                info.className = 'graveyard-pick-info';
                const title = document.createElement('strong');
                title.textContent = card.name;
                const sub = document.createElement('span');
                sub.textContent = card.type === 'monster'
                    ? `ATK ${card.atk} / DEF ${card.def}`
                    : card.desc;
                info.appendChild(title);
                info.appendChild(sub);

                btn.appendChild(icon);
                btn.appendChild(info);
                btn.addEventListener('click', () => closeGraveyardModal(i));
                list.appendChild(btn);
            }

            document.getElementById('graveyard-modal').classList.remove('hidden');
        });
    }

    function openPlayerTwistModal() {
        const { State, Rules, Renderer } = getApis();
        if (!state || !Rules.canUseTwist(state, 'player')) return;

        const modal = document.getElementById('twist-modal');
        const optionsStage = document.getElementById('twist-options-stage');
        const diceStage = document.getElementById('twist-dice-stage');
        const list = document.getElementById('twist-options-list');

        document.getElementById('twist-modal-title').textContent = '🎲 Reviravolta — Sua Escolha!';
        document.getElementById('twist-modal-subtitle').textContent =
            'Escolha uma opção e role o dado d10 (6–10 ativa • 5 anula • 1–4 reverte ao NPC).';

        optionsStage.classList.remove('hidden');
        diceStage.classList.add('hidden');
        list.innerHTML = '';

        const options = State.TWIST_OPTIONS || [];
        for (let i = 0; i < options.length; i++) {
            const opt = options[i];
            const check = Rules.canSelectTwistOption(state, 'player', opt.id);

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'twist-option-btn';
            btn.disabled = !check.ok;

            const icon = document.createElement('span');
            icon.className = 'twist-option-icon';
            icon.textContent = opt.icon;

            const text = document.createElement('div');
            text.className = 'twist-option-text';
            const title = document.createElement('strong');
            title.textContent = `${opt.number}. ${opt.title}`;
            const desc = document.createElement('span');
            desc.textContent = check.ok ? opt.desc : `${opt.desc} (${check.error})`;
            text.appendChild(title);
            text.appendChild(desc);

            btn.appendChild(icon);
            btn.appendChild(text);
            btn.addEventListener('click', () => {
                runTwistSequence('player', opt.id);
            });
            list.appendChild(btn);
        }

        Renderer.render(state);
        modal.classList.remove('hidden');
    }

    function waitForTwistContinue(autoMs) {
        return new Promise(resolve => {
            let timer = null;
            const finish = () => {
                if (timer) clearTimeout(timer);
                pendingTwistContinueResolver = null;
                resolve();
            };
            pendingTwistContinueResolver = finish;
            timer = setTimeout(finish, autoMs);
        });
    }

    async function runTwistSequence(rollerKey, optionId) {
        const { Rules, Renderer, VFX } = getApis();
        if (!state) return;

        const capturedGen = duelGeneration;
        const isStale = () => capturedGen !== duelGeneration;
        const manageBusy = rollerKey === 'player';

        if (manageBusy) {
            state.isBusy = true;
            Renderer.render(state);
        }

        try {
            const result = Rules.resolveTwist(state, rollerKey, optionId);
            if (!result.ok) {
                closeTwistModal();
                return;
            }

            const modal = document.getElementById('twist-modal');
            const optionsStage = document.getElementById('twist-options-stage');
            const diceStage = document.getElementById('twist-dice-stage');
            const chosenLabel = document.getElementById('twist-chosen-label');
            const dieBox = document.getElementById('twist-die-box');
            const dieValue = document.getElementById('twist-die-value');
            const resultText = document.getElementById('twist-result-text');
            const resultDetail = document.getElementById('twist-result-detail');
            const continueBtn = document.getElementById('btn-twist-continue');

            document.getElementById('twist-modal-title').textContent = rollerKey === 'player'
                ? '🎲 Sua Reviravolta!'
                : `🎲 Reviravolta de ${state.players.npc.name}!`;
            document.getElementById('twist-modal-subtitle').textContent =
                '6–10 ativa para quem rolou • 5 anula • 1–4 reverte para o oponente.';

            optionsStage.classList.add('hidden');
            diceStage.classList.remove('hidden');
            continueBtn.classList.add('hidden');

            chosenLabel.textContent = `${result.option.icon} ${result.option.title}`;
            dieBox.className = 'twist-die-box is-rolling';
            resultText.textContent = 'Rolando dado d10...';
            resultText.className = 'twist-result-text';
            resultDetail.textContent = '';

            modal.classList.remove('hidden');

            const rollStart = Date.now();
            while (Date.now() - rollStart < 850) {
                if (isStale()) return;
                dieValue.textContent = String(Math.floor(Math.random() * 10) + 1);
                await VFX.wait(75);
            }
            if (isStale()) return;

            dieValue.textContent = String(result.roll);
            dieBox.classList.remove('is-rolling');

            if (result.outcome === 'cancelled') {
                dieBox.classList.add('is-cancelled');
                resultText.textContent = 'Dado 5 — Reviravolta ANULADA!';
                resultText.classList.add('is-cancelled');
                resultDetail.textContent = 'Ninguém recebeu a vantagem neste turno.';
            } else if (result.outcome === 'roller') {
                dieBox.classList.add('is-success');
                resultText.textContent = rollerKey === 'player'
                    ? `Dado ${result.roll} — Vantagem ATIVADA!`
                    : `Dado ${result.roll} — NPC ativou a vantagem!`;
                resultText.classList.add('is-success');
                resultDetail.textContent = result.option.desc;
            } else {
                dieBox.classList.add('is-reversed');
                resultText.textContent = result.beneficiary === 'player'
                    ? `Dado ${result.roll} — REVERTIDA para você!`
                    : `Dado ${result.roll} — REVERTIDA para o NPC!`;
                resultText.classList.add('is-reversed');
                resultDetail.textContent = `A vantagem "${result.option.title}" foi para o oponente!`;
            }

            continueBtn.classList.remove('hidden');
            await waitForTwistContinue(2200);
            if (isStale()) return;

            closeTwistModal();
            Renderer.render(state);
            syncBattleMusicState();
            VFX.playTwistEffect(result, state);

            if (result.option && result.option.id === 'draw_3' && result.effectData && result.effectData.drawnCount > 0) {
                await VFX.playDrawAnimation(result.beneficiary, result.effectData.drawnCount, isStale);
                if (isStale()) return;
            }

            if (result.specialEvents && result.specialEvents.length > 0) {
                await playSpecialEventsSequence(result.specialEvents, isStale);
                if (isStale()) return;
            }

            if (result.needsGraveyardChoice && state.players.player.graveyard.length > 0) {
                const pickedIdx = await askPlayerGraveyardCard(state.players.player.graveyard);
                if (isStale()) return;
                if (Number.isInteger(pickedIdx)) {
                    Rules.completeTwistGraveyardRecovery(state, 'player', pickedIdx);
                    Renderer.render(state);
                    VFX.playTwistEffect(result, state);
                }
            }

            await VFX.wait(280);
            await syncDuelOutcomeIfNeeded();
        } finally {
            if (manageBusy && !isStale()) {
                state.isBusy = false;
                Renderer.render(state);
            }
        }
    }

    function handleHandCardClick(handIndex) {
        const { Rules, Renderer, VFX } = getApis();
        const card = state.players.player.hand[handIndex];
        if (!card) return;

        if (card.type === 'monster') {
            const check = Rules.canSummonMonster(state, 'player', handIndex);
            openActionModal(
                card.name,
                check.ok ? card.desc : check.error,
                [
                    {
                        label: 'Invocar em Ataque (ATK ' + card.atk + ')',
                        className: 'btn-combat',
                        disabled: !check.ok,
                        onClick: async () => {
                            const capturedGen = duelGeneration;
                            const isStale = () => capturedGen !== duelGeneration;
                            const res = Rules.summonMonster(state, 'player', handIndex, 'ATK');
                            Renderer.render(state);
                            if (!res.ok) return;
                            VFX.playSummonEffect('player', res.slot);
                            if (res.specialEvents && res.specialEvents.length > 0) {
                                state.isBusy = true;
                                Renderer.render(state);
                                try {
                                    await playSpecialEventsSequence(res.specialEvents, isStale);
                                    if (!isStale()) {
                                        await syncDuelOutcomeIfNeeded();
                                    }
                                } finally {
                                    if (!isStale()) {
                                        state.isBusy = false;
                                        Renderer.render(state);
                                    }
                                }
                            }
                        }
                    },
                    {
                        label: 'Invocar em Defesa (DEF ' + card.def + ')',
                        className: 'btn-primary',
                        disabled: !check.ok,
                        onClick: () => {
                            const res = Rules.summonMonster(state, 'player', handIndex, 'DEF');
                            if (res.ok && state.inspectedCard === res.card) {
                                state.inspectedCard = null;
                            }
                            Renderer.render(state);
                            if (res.ok) VFX.playSummonEffect('player', res.slot);
                        }
                    }
                ]
            );
            return;
        }

        if (card.type === 'spell') {
            const actCheck = Rules.canActivateSpell(state, 'player', 'hand', handIndex);
            const setCheck = Rules.canSetSpellOrTrap(state, 'player', handIndex);
            const subtitle = actCheck.ok ? card.desc : actCheck.error;

            openActionModal(card.name, subtitle, [
                {
                    label: 'Ativar Magia Agora',
                    className: 'btn-primary',
                    disabled: !actCheck.ok,
                    onClick: () => {
                        if (card.needsTarget) {
                            state.pendingSpellAction = { source: 'hand', index: handIndex, card };
                            Renderer.render(state);
                        } else {
                            executePlayerSpell('hand', handIndex, null);
                        }
                    }
                },
                {
                    label: 'Baixar Virada para Baixo',
                    className: 'btn-outline',
                    disabled: !setCheck.ok,
                    onClick: () => {
                        const res = Rules.setSpellOrTrap(state, 'player', handIndex);
                        Renderer.render(state);
                        if (res.ok) VFX.playSetEffect('player', res.slot);
                    }
                }
            ]);
            return;
        }

        if (card.type === 'trap') {
            const setCheck = Rules.canSetSpellOrTrap(state, 'player', handIndex);
            openActionModal(
                card.name,
                setCheck.ok ? card.desc + ' (Ativável quando o NPC atacar nos próximos turnos.)' : setCheck.error,
                [
                    {
                        label: 'Baixar Armadilha',
                        className: 'btn-primary',
                        disabled: !setCheck.ok,
                        onClick: () => {
                            const res = Rules.setSpellOrTrap(state, 'player', handIndex);
                            Renderer.render(state);
                            if (res.ok) VFX.playSetEffect('player', res.slot);
                        }
                    }
                ]
            );
        }
    }

    function handlePlayerMonsterClick(slotIndex) {
        const { Rules, Renderer } = getApis();
        const monster = state.players.player.monsterZone[slotIndex];
        if (!monster) return;

        if (state.phase === 'MAIN') {
            const check = Rules.canChangePosition(state, 'player', slotIndex);
            const nextPos = monster.position === 'ATK' ? 'Defesa' : 'Ataque';
            openActionModal(
                monster.name,
                check.ok ? 'Posição atual: ' + monster.position + '. Deseja alterar?' : check.error,
                [
                    {
                        label: 'Mudar para ' + nextPos,
                        className: 'btn-primary',
                        disabled: !check.ok,
                        onClick: async () => {
                            const capturedGen = duelGeneration;
                            const isStale = () => capturedGen !== duelGeneration;
                            const res = Rules.changeMonsterPosition(state, 'player', slotIndex);
                            if (isHiddenDefenseMonster(monster) && state.inspectedCard === monster) {
                                state.inspectedCard = null;
                            }
                            Renderer.render(state);
                            if (res.ok && res.specialEvents && res.specialEvents.length > 0) {
                                state.isBusy = true;
                                Renderer.render(state);
                                try {
                                    await playSpecialEventsSequence(res.specialEvents, isStale);
                                    if (!isStale()) {
                                        await syncDuelOutcomeIfNeeded();
                                    }
                                } finally {
                                    if (!isStale()) {
                                        state.isBusy = false;
                                        Renderer.render(state);
                                    }
                                }
                            }
                        }
                    }
                ]
            );
            return;
        }

        if (state.phase === 'BATTLE') {
            if (state.selectedAttackerSlot === slotIndex) {
                state.selectedAttackerSlot = null;
                Renderer.render(state);
                return;
            }
            const atkCheck = Rules.canAttackWith(state, 'player', slotIndex);
            if (atkCheck.ok) {
                state.selectedAttackerSlot = slotIndex;
                Renderer.render(state);
            }
        }
    }

    function handlePlayerSpellTrapClick(slotIndex) {
        const { Rules, Renderer } = getApis();
        const card = state.players.player.spellTrapZone[slotIndex];
        if (!card) return;

        if (card.type === 'trap') {
            const readyText = card.setTurn < state.turnNumber
                ? 'Armadilha pronta! Será oferecida automaticamente se o NPC atacar.'
                : 'Baixada neste turno. Ficará pronta a partir do próximo turno.';
            openActionModal(card.name, card.desc + ' — ' + readyText, []);
            return;
        }

        const actCheck = Rules.canActivateSpell(state, 'player', 'field', slotIndex);
        openActionModal(
            card.name,
            actCheck.ok ? card.desc : actCheck.error,
            [
                {
                    label: 'Ativar Magia',
                    className: 'btn-primary',
                    disabled: !actCheck.ok,
                    onClick: () => {
                        if (card.needsTarget) {
                            state.pendingSpellAction = { source: 'field', index: slotIndex, card };
                            Renderer.render(state);
                        } else {
                            executePlayerSpell('field', slotIndex, null);
                        }
                    }
                }
            ]
        );
    }

    async function executePlayerSpell(source, index, targetSlot) {
        const { Rules, Renderer, VFX } = getApis();
        const card = source === 'hand'
            ? state.players.player.hand[index]
            : state.players.player.spellTrapZone[index];
        if (!card) return;

        const capturedGen = duelGeneration;
        const isStale = () => capturedGen !== duelGeneration;

        state.isBusy = true;
        state.pendingSpellAction = null;
        Renderer.render(state);

        try {
            await VFX.playSpellBefore('player', card, targetSlot, isStale);
            if (isStale()) return;

            const res = Rules.activateSpell(state, 'player', source, index, targetSlot);
            Renderer.render(state);
            syncBattleMusicState();
            if (res.ok) {
                VFX.playSpellAfter('player', card, targetSlot);
                if (res.specialEvents && res.specialEvents.length > 0) {
                    await playSpecialEventsSequence(res.specialEvents, isStale);
                    if (isStale()) return;
                }
            }
            await VFX.wait(280);
            await syncDuelOutcomeIfNeeded();
        } finally {
            if (!isStale()) {
                state.isBusy = false;
                Renderer.render(state);
            }
        }
    }

    async function executePlayerAttack(targetSlot) {
        const { Rules, NpcAI, Renderer, VFX } = getApis();
        if (state.selectedAttackerSlot === null) return;

        const attackerSlot = state.selectedAttackerSlot;
        const attackerCard = state.players.player.monsterZone[attackerSlot];
        const targetCard = targetSlot !== null ? state.players.npc.monsterZone[targetSlot] : null;
        const readyNpcTraps = Rules.getReadyTraps(state, 'npc');
        const npcTrapSlot = NpcAI && NpcAI.chooseNpcTrapToActivate
            ? NpcAI.chooseNpcTrapToActivate(state, attackerSlot, targetSlot)
            : (readyNpcTraps.length > 0 ? readyNpcTraps[0].slot : null);
        const trapCard = npcTrapSlot !== null ? state.players.npc.spellTrapZone[npcTrapSlot] : null;

        const capturedGen = duelGeneration;
        const isStale = () => capturedGen !== duelGeneration;

        state.isBusy = true;
        state.selectedAttackerSlot = null;
        Renderer.render(state);

        try {
            await VFX.playAttackBefore('player', attackerSlot, targetSlot, trapCard, npcTrapSlot, isStale, state);
            if (isStale()) return;

            const preSnapshot = {
                lp: {
                    player: state.players.player.lp,
                    npc: state.players.npc.lp
                },
                attackerCard: attackerCard ? { ...attackerCard } : null,
                targetCard: targetCard ? { ...targetCard } : null,
                targetWasFaceDown: Boolean(targetCard && targetCard.faceDown),
                attackerExisted: Boolean(state.players.player.monsterZone[attackerSlot]),
                targetExisted: targetSlot !== null
                    ? Boolean(state.players.npc.monsterZone[targetSlot])
                    : false
            };

            const res = Rules.resolveAttack(state, 'player', attackerSlot, targetSlot, npcTrapSlot);
            Renderer.render(state);
            syncBattleMusicState();
            await VFX.playAttackAfter('player', attackerSlot, targetSlot, preSnapshot, res, state);
            if (res.ok && res.specialEvents && res.specialEvents.length > 0) {
                await playSpecialEventsSequence(res.specialEvents, isStale);
                if (isStale()) return;
            }
            await VFX.wait(260);
            await syncDuelOutcomeIfNeeded();
        } finally {
            if (!isStale()) {
                state.isBusy = false;
                Renderer.render(state);
            }
        }
    }

    function handleArenaClick(event) {
        if (!state || state.winner || state.isBusy || state.activePlayer !== 'player') return;

        const { Rules, Renderer } = getApis();
        const cardEl = event.target.closest('.card');
        const slotEl = event.target.closest('.zone-slot');
        const targetNode = cardEl || slotEl;

        if (targetNode) {
            const owner = targetNode.dataset.owner;
            const location = targetNode.dataset.location;
            const index = Number(targetNode.dataset.index);

            // Seleção de alvo para Magia pendente
            if (state.pendingSpellAction) {
                const pending = state.pendingSpellAction;
                if (pending.card.needsTarget === 'ally_monster' && owner === 'player' && location === 'monster') {
                    if (state.players.player.monsterZone[index]) {
                        executePlayerSpell(pending.source, pending.index, index);
                    }
                    return;
                }
                if (pending.card.needsTarget === 'enemy_monster' && owner === 'npc' && location === 'monster') {
                    if (state.players.npc.monsterZone[index]) {
                        executePlayerSpell(pending.source, pending.index, index);
                    }
                    return;
                }
                return;
            }

            if (location === 'hand' && owner === 'player' && cardEl) {
                handleHandCardClick(index);
                return;
            }

            if (location === 'monster' && owner === 'player' && cardEl) {
                handlePlayerMonsterClick(index);
                return;
            }

            if (location === 'spellTrap' && owner === 'player' && cardEl) {
                handlePlayerSpellTrapClick(index);
                return;
            }

            if (
                location === 'monster' &&
                owner === 'npc' &&
                state.phase === 'BATTLE' &&
                state.selectedAttackerSlot !== null
            ) {
                if (state.players.npc.monsterZone[index]) {
                    executePlayerAttack(index);
                } else if (Rules.getFieldMonsters(state, 'npc').length === 0) {
                    executePlayerAttack(null);
                }
                return;
            }
        }

        const directZone = event.target.closest('#npc-monster-zone.is-direct-target');
        if (directZone && state.phase === 'BATTLE' && state.selectedAttackerSlot !== null) {
            executePlayerAttack(null);
        }
    }

    function isHiddenDefenseMonster(card) {
        return Boolean(card && card.type === 'monster' && card.position === 'DEF' && card.faceDown);
    }

    function getCardFromNode(node) {
        if (!state || !node) return null;
        const owner = node.dataset.owner;
        const location = node.dataset.location;
        const index = Number(node.dataset.index);
        if (!owner || !location || !Number.isInteger(index) || !state.players[owner]) {
            return null;
        }

        let card = null;
        if (location === 'hand') {
            card = state.players[owner].hand[index] || null;
        } else if (location === 'monster') {
            card = state.players[owner].monsterZone[index] || null;
        } else if (location === 'spellTrap') {
            card = state.players[owner].spellTrapZone[index] || null;
        }

        return card ? { owner, location, index, card } : null;
    }

    function handleHover(event) {
        if (!state) return;
        const targetNode = event.target.closest('.card') || event.target.closest('.zone-slot.is-occupied');
        const resolved = getCardFromNode(targetNode);
        if (!resolved) return;

        const { owner, location, card } = resolved;
        if (owner === 'npc') {
            if (location === 'hand' && !getApis().Rules.isHandRevealed(state, 'npc')) {
                return;
            }
            if (card.faceDown) {
                if (isHiddenDefenseMonster(state.inspectedCard)) {
                    state.inspectedCard = null;
                    getApis().Renderer.renderInspector(state);
                }
                return;
            }
        }

        if (state.inspectedCard !== card) {
            state.inspectedCard = card;
            getApis().Renderer.renderInspector(state);
        }
    }

    function handleMouseOut(event) {
        if (!state || !isHiddenDefenseMonster(state.inspectedCard)) return;
        const fromSlot = event.target.closest('.zone-slot');
        if (!fromSlot) return;
        if (event.relatedTarget && fromSlot.contains(event.relatedTarget)) return;

        state.inspectedCard = null;
        getApis().Renderer.renderInspector(state);
    }

    async function runOpeningDealAnimation() {
        const { Renderer, VFX } = getApis();
        if (!state) return;
        const capturedGen = duelGeneration;
        const isStale = () => capturedGen !== duelGeneration;
        state.isBusy = true;
        Renderer.render(state);
        try {
            await VFX.playOpeningDeal(isStale);
        } finally {
            if (!isStale()) {
                state.isBusy = false;
                Renderer.render(state);
            }
        }
    }

    async function handleEndTurn() {
        if (!state || state.winner || state.isBusy || state.activePlayer !== 'player') return;
        const { Rules, NpcAI, Renderer, VFX } = getApis();
        const capturedGen = duelGeneration;
        const isStale = () => capturedGen !== duelGeneration;

        const endRes = Rules.endTurn(state);
        if (endRes && endRes.drawnBy && !state.winner) {
            state.isBusy = true;
            Renderer.render(state);
            await VFX.playDrawAnimation(endRes.drawnBy, 1, isStale);
            if (isStale()) return;
        } else {
            Renderer.render(state);
        }

        if (state.winner) {
            state.isBusy = false;
            Renderer.render(state);
            await syncDuelOutcomeIfNeeded();
            return;
        }

        if (!state.winner && state.activePlayer === 'npc') {
            await NpcAI.runNpcTurn(state, {
                onUpdate: () => {
                    if (!isStale()) {
                        Renderer.render(state);
                        syncBattleMusicState();
                    }
                },
                onAskPlayerTrap: askPlayerTrap,
                onAfterSummon: slot => {
                    if (!isStale()) VFX.playSummonEffect('npc', slot);
                },
                onAfterSet: slot => {
                    if (!isStale()) VFX.playSetEffect('npc', slot);
                },
                onBeforeSpell: (spellCard, targetSlot) =>
                    VFX.playSpellBefore('npc', spellCard, targetSlot, isStale),
                onAfterSpell: (spellCard, targetSlot) => {
                    if (!isStale()) VFX.playSpellAfter('npc', spellCard, targetSlot);
                },
                onBeforeAttack: (attackerSlot, targetSlot, trapCard, trapSlot) =>
                    VFX.playAttackBefore('npc', attackerSlot, targetSlot, trapCard, trapSlot, isStale, state),
                onAfterAttack: (attackerSlot, targetSlot, preSnapshot, res) =>
                    VFX.playAttackAfter('npc', attackerSlot, targetSlot, preSnapshot, res, state),
                onNpcTwist: optionId => runTwistSequence('npc', optionId),
                onAfterDraw: (ownerKey, count) => VFX.playDrawAnimation(ownerKey, count, isStale),
                onSpecialEvents: events => playSpecialEventsSequence(events, isStale),
                delay: ms => VFX.wait(ms),
                isStale
            });
            if (!isStale()) {
                await syncDuelOutcomeIfNeeded();
                if (!state.winner && state.activePlayer === 'player' && Rules.canUseTwist(state, 'player')) {
                    openPlayerTwistModal();
                }
            }
        } else if (!isStale()) {
            state.isBusy = false;
            Renderer.render(state);
        }
    }

    async function startDuelFromServer(npcId) {
        const { Api, State, VFX, BGM } = getApis();
        activeNpcId = npcId;
        duelGeneration += 1;
        outcomeStingerPlayed = false;
        closeActionModal();
        closeTrapModal(null);
        closeTwistModal();
        closeGraveyardModal(null);
        document.getElementById('gameover-modal').classList.add('hidden');
        VFX.clearAll();

        const setup = await Api.getDuelSetup(npcId);
        showView('view-arena');
        state = State.createInitialState({
            playerName: setup.player.displayName,
            playerDeck: setup.player.deck,
            npcProfile: setup.npc,
            npcDeck: setup.npc.deck
        });
        if (BGM) {
            BGM.startBattle({ level: setup.npc.level || 1, critical: false });
        }
        await runOpeningDealAnimation();
    }

    async function startNewDuel() {
        if (activeNpcId) {
            try {
                await startDuelFromServer(activeNpcId);
                return;
            } catch (err) {
                console.error('Erro ao reiniciar duelo pelo servidor:', err);
            }
        }

        duelGeneration += 1;
        outcomeStingerPlayed = false;
        closeActionModal();
        closeTrapModal(null);
        closeTwistModal();
        closeGraveyardModal(null);
        document.getElementById('gameover-modal').classList.add('hidden');

        const { State, VFX, BGM } = getApis();
        VFX.clearAll();
        state = State.createInitialState();
        if (BGM) {
            BGM.startBattle({ level: 1, critical: false });
        }
        await runOpeningDealAnimation();
    }

    async function returnToLobby() {
        duelGeneration += 1;
        closeActionModal();
        closeTrapModal(null);
        closeTwistModal();
        closeGraveyardModal(null);
        document.getElementById('gameover-modal').classList.add('hidden');
        getApis().VFX.clearAll();
        if (getApis().BGM) {
            getApis().BGM.stop(true);
        }
        state = null;

        showView('view-lobby');
        await getApis().Lobby.loadLobbyData();
    }

    function openChangePasswordModal() {
        const modal = document.getElementById('change-password-modal');
        if (!modal) return;
        document.getElementById('change-pw-current').value = '';
        document.getElementById('change-pw-new').value = '';
        document.getElementById('change-pw-confirm').value = '';
        const errEl = document.getElementById('change-pw-error');
        errEl.textContent = '';
        errEl.classList.add('hidden');
        modal.classList.remove('hidden');
    }

    function closeChangePasswordModal() {
        const modal = document.getElementById('change-password-modal');
        if (modal) modal.classList.add('hidden');
    }

    async function proceedAfterAuth(user) {
        const { Lobby } = getApis();
        if (user && user.mustChangePassword) {
            openChangePasswordModal();
            return;
        }
        closeChangePasswordModal();
        showView('view-lobby');
        await Lobby.loadLobbyData();
    }

    async function init() {
        const { Api, Lobby, CardStudio } = getApis();

        const arena = document.querySelector('.arena-column');
        arena.addEventListener('click', handleArenaClick);
        arena.addEventListener('mouseover', handleHover);
        arena.addEventListener('mouseout', handleMouseOut);

        document.getElementById('btn-new-duel').addEventListener('click', startNewDuel);
        document.getElementById('btn-toggle-speed').addEventListener('click', () => {
            getApis().VFX.toggleSpeed();
            syncArenaUtilityButtons();
        });
        document.getElementById('btn-toggle-sound').addEventListener('click', () => {
            if (getApis().SFX) {
                getApis().SFX.toggleMute();
            }
            syncArenaUtilityButtons();
        });
        document.getElementById('btn-toggle-bgm').addEventListener('click', () => {
            if (getApis().BGM) {
                getApis().BGM.toggleMute();
                getApis().BGM.unlock();
            }
            syncArenaUtilityButtons();
        });
        document.getElementById('bgm-volume-slider').addEventListener('input', event => {
            const BGM = getApis().BGM;
            if (!BGM) return;
            const nextVol = Number(event.target.value) / 100;
            BGM.setVolume(nextVol);
            if (nextVol > 0 && BGM.isMuted()) {
                BGM.setMuted(false);
            }
            BGM.unlock();
            syncArenaUtilityButtons();
        });
        document.getElementById('view-arena').addEventListener('pointerdown', () => {
            if (getApis().BGM) getApis().BGM.unlock();
        });
        syncArenaUtilityButtons();
        document.getElementById('btn-play-again').addEventListener('click', startNewDuel);
        document.getElementById('btn-back-lobby').addEventListener('click', returnToLobby);
        document.getElementById('btn-gameover-lobby').addEventListener('click', returnToLobby);

        document.getElementById('btn-battle-phase').addEventListener('click', () => {
            if (!state || state.isBusy) return;
            const { Rules, Renderer } = getApis();
            Rules.enterBattlePhase(state, 'player');
            Renderer.render(state);
        });

        document.getElementById('btn-direct-attack').addEventListener('click', () => {
            if (!state || state.isBusy) return;
            executePlayerAttack(null);
        });

        document.getElementById('btn-cancel-action').addEventListener('click', () => {
            if (!state) return;
            state.selectedAttackerSlot = null;
            state.pendingSpellAction = null;
            getApis().Renderer.render(state);
        });

        document.getElementById('btn-end-turn').addEventListener('click', handleEndTurn);
        document.getElementById('btn-close-action-modal').addEventListener('click', closeActionModal);
        document.getElementById('btn-skip-trap').addEventListener('click', () => closeTrapModal(null));

        document.getElementById('btn-open-twist').addEventListener('click', openPlayerTwistModal);
        document.getElementById('btn-twist-minimize').addEventListener('click', () => closeTwistModal());
        document.getElementById('btn-twist-skip').addEventListener('click', () => {
            if (!state) return;
            const { Rules, Renderer } = getApis();
            Rules.skipTwist(state, 'player');
            closeTwistModal();
            Renderer.render(state);
        });
        document.getElementById('btn-twist-continue').addEventListener('click', () => closeTwistModal());

        CardStudio.init({
            onBackToLobby: async () => {
                showView('view-lobby');
                await Lobby.loadLobbyData();
            }
        });

        document.getElementById('change-password-form').addEventListener('submit', async event => {
            event.preventDefault();
            const errEl = document.getElementById('change-pw-error');
            const submitBtn = document.getElementById('btn-change-pw-submit');
            errEl.textContent = '';
            errEl.classList.add('hidden');

            const currentPassword = document.getElementById('change-pw-current').value;
            const newPassword = document.getElementById('change-pw-new').value;
            const confirmPassword = document.getElementById('change-pw-confirm').value;

            if (newPassword !== confirmPassword) {
                errEl.textContent = 'A confirmação não confere com a nova senha.';
                errEl.classList.remove('hidden');
                return;
            }

            submitBtn.disabled = true;
            try {
                const res = await Api.changePassword({ currentPassword, newPassword });
                Api.setToken(res.token);
                Lobby.setCurrentUser(res.user);
                closeChangePasswordModal();
                showView('view-lobby');
                await Lobby.loadLobbyData();
            } catch (err) {
                errEl.textContent = err.message;
                errEl.classList.remove('hidden');
            } finally {
                submitBtn.disabled = false;
            }
        });

        document.getElementById('btn-change-pw-logout').addEventListener('click', () => {
            closeChangePasswordModal();
            Api.setToken(null);
            activeNpcId = null;
            state = null;
            showView('view-auth');
        });

        Lobby.init({
            onAuthenticated: async user => {
                await proceedAfterAuth(user);
            },
            onOpenCardStudio: async () => {
                showView('view-cards-studio');
                await CardStudio.open();
            },
            onStartDuel: async npcId => {
                await startDuelFromServer(npcId);
            },
            onLogout: () => {
                closeChangePasswordModal();
                Api.setToken(null);
                CardStudio.closeDeleteModal();
                if (getApis().BGM) getApis().BGM.stop(false);
                activeNpcId = null;
                state = null;
                showView('view-auth');
            }
        });

        if (Api.getToken()) {
            try {
                const meRes = await Api.me();
                const user = meRes && meRes.user;
                if (user) {
                    Lobby.setCurrentUser(user);
                    await proceedAfterAuth(user);
                    return;
                }
            } catch {
                Api.setToken(null);
            }
        }

        showView('view-auth');
    }

    document.addEventListener('DOMContentLoaded', init);
})();
