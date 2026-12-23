import { useEffect, useRef, useState } from 'react';
import type { CardDuelRuntime, DuelCard, DuelState } from '../../types/duel';

const TYPE_LABELS: Record<string, string> = {
    monster: 'Monstro',
    spell: 'Magia',
    equip: 'Magia de Equipamento',
    field: 'Magia de Campo',
    trap: 'Armadilha'
};

interface SidebarPanelsProps {
    state: DuelState;
    runtime: CardDuelRuntime;
    mobileTab: 'inspector' | 'log';
    onChangeMobileTab: (tab: 'inspector' | 'log') => void;
    onOpenSpotlight: (card: DuelCard) => void;
}

function formatInspectorTypeLabel(card: DuelCard): string {
    let typeText = TYPE_LABELS[card.type] || card.type;
    if (card.type === 'monster' && card.position) {
        typeText += ` • ${card.position === 'ATK' ? 'Ataque' : 'Defesa'}`;
        if (card.position === 'DEF' && card.faceDown) {
            typeText += ' (Oculta)';
        }
    } else if (card.faceDown) {
        typeText += ' • Baixada';
    }
    return typeText;
}

export function SidebarPanels({
    state,
    runtime,
    mobileTab,
    onChangeMobileTab,
    onOpenSpotlight
}: SidebarPanelsProps) {
    const logRef = useRef<HTMLUListElement | null>(null);
    const [imgFailed, setImgFailed] = useState(false);

    const card = state.inspectedCard;
    useEffect(() => {
        setImgFailed(false);
    }, [card?.imageUrl, card?.id]);

    useEffect(() => {
        if (logRef.current) {
            logRef.current.scrollTop = logRef.current.scrollHeight;
        }
    }, [state.logs.length]);

    const cardsApi = runtime.Cards;
    const Rules = runtime.Rules;

    let typeText = '';
    if (card) {
        typeText = formatInspectorTypeLabel(card);
    }

    const elemMeta =
        card && (card.type === 'monster' || card.type === 'field')
            ? cardsApi.getElementMeta(card.element)
            : null;
    const monsterLevel =
        card && card.type === 'monster'
            ? (cardsApi.getMonsterLevel ? cardsApi.getMonsterLevel(card) : Number(card.level) || 1)
            : null;
    const monsterStars =
        monsterLevel !== null
            ? (cardsApi.formatMonsterStars
                  ? cardsApi.formatMonsterStars(monsterLevel)
                  : '★'.repeat(monsterLevel))
            : '';

    const isMonsterOnField = Boolean(
        card &&
            card.type === 'monster' &&
            (state.players.player.monsterZone.includes(card) ||
                state.players.npc.monsterZone.includes(card))
    );

    const eff =
        card && card.type === 'monster' && isMonsterOnField
            ? Rules.getEffectiveMonsterStats(state, card)
            : card && card.type === 'monster'
              ? { atk: card.atk, def: card.def, totalMod: { status: 'neutral', atkDelta: 0, defDelta: 0 } }
              : null;
    const mod = eff?.totalMod || { status: 'neutral', atkDelta: 0, defDelta: 0 };
    const atkStatus = mod.atkDelta > 0 ? 'buff' : mod.atkDelta < 0 ? 'debuff' : 'neutral';
    const defStatus = mod.defDelta > 0 ? 'buff' : mod.defDelta < 0 ? 'debuff' : 'neutral';

    const eqMod =
        card && card.type === 'monster' && Rules.getEquipModifierForMonster
            ? Rules.getEquipModifierForMonster(state, card)
            : null;

    const seals: string[] = [];
    if (elemMeta) seals.push(elemMeta.icon);
    if (card?.type === 'monster' && card.specialEffect) {
        seals.push(card.specialEffect.action === 'shield_once' && !card.shieldUsed ? '🛡️' : '⚡');
    }

    let monsterElemDesc = '';
    if (card?.type === 'monster' && elemMeta) {
        monsterElemDesc = `${elemMeta.icon} Elemento: ${elemMeta.label}`;
        if (elemMeta.code === 'light' || elemMeta.code === 'shadow') {
            const oppMeta = cardsApi.getElementMeta(elemMeta.strongAgainst[0]);
            monsterElemDesc += ` • Vantagem ao atacar ${oppMeta.icon} ${oppMeta.label} (+300 ATK)`;
        } else if (elemMeta.strongAgainst.length > 0 && elemMeta.weakAgainst.length > 0) {
            const sMeta = cardsApi.getElementMeta(elemMeta.strongAgainst[0]);
            const wMeta = cardsApi.getElementMeta(elemMeta.weakAgainst[0]);
            monsterElemDesc += ` • Forte vs ${sMeta.icon} ${sMeta.label} • Fraco vs ${wMeta.icon} ${wMeta.label}`;
        } else {
            monsterElemDesc += ' • Sem vantagens/fraquezas';
        }
    }

    const equipDisplay =
        card?.type === 'equip' && !card.faceDown && Rules.getEquippedMonster
            ? Rules.getEquippedMonster(state, card)
            : null;
    const equipTargetLabel = equipDisplay?.card
        ? equipDisplay.ownerKey === 'npc' && equipDisplay.card.faceDown
            ? `Monstro M${equipDisplay.slot + 1}`
            : equipDisplay.card.name
        : null;

    return (
        <aside className="sidebar-column" aria-label="Detalhes e Registro">
            <div
                id="arena-mobile-tabs"
                className="arena-mobile-tabs"
                role="tablist"
                aria-label="Painéis auxiliares"
            >
                <button
                    id="btn-tab-inspector"
                    className={`arena-mobile-tab${mobileTab === 'inspector' ? ' is-active' : ''}`}
                    type="button"
                    role="tab"
                    aria-selected={mobileTab === 'inspector'}
                    onClick={() => onChangeMobileTab('inspector')}
                >
                    Inspetor de Carta
                </button>
                <button
                    id="btn-tab-log"
                    className={`arena-mobile-tab${mobileTab === 'log' ? ' is-active' : ''}`}
                    type="button"
                    role="tab"
                    aria-selected={mobileTab === 'log'}
                    onClick={() => onChangeMobileTab('log')}
                >
                    Histórico do Duelo
                </button>
            </div>

            <section
                className={`panel inspector-panel${mobileTab === 'inspector' ? ' is-mobile-tab-active' : ''}`}
            >
                <div className="sidebar-panel-header">
                    <h2 className="panel-title">Inspetor de Carta</h2>
                    <span
                        id="inspector-type-badge"
                        className={`inspector-type-pill${card ? ` type-${card.type}` : ' hidden'}`}
                    >
                        {typeText}
                    </span>
                </div>
                <div id="card-inspector" className="inspector-body">
                    {!card ? (
                        <p className="inspector-empty">
                            Passe o mouse ou toque em uma carta revelada (ou em suas cartas em
                            Defesa) para ver seus atributos e efeito.
                        </p>
                    ) : (
                        <div className="inspector-card-box">
                            <div
                                className={`inspector-banner is-type-${card.type}`}
                                title="Clique para ampliar a carta"
                                onClick={() => onOpenSpotlight(card)}
                            >
                                {card.imageUrl && !imgFailed ? (
                                    <img
                                        className="inspector-art"
                                        src={card.imageUrl}
                                        alt={card.name}
                                        onError={() => setImgFailed(true)}
                                    />
                                ) : (
                                    <div className="inspector-icon">{card.icon || '✦'}</div>
                                )}
                                <div className="inspector-banner-overlay">
                                    <div className="inspector-title-row">
                                        <div className="inspector-name">{card.name}</div>
                                        <span className={`inspector-type-pill type-${card.type}`}>
                                            {TYPE_LABELS[card.type] || card.type}
                                        </span>
                                        {seals.length > 0 && (
                                            <span className="inspector-seals">
                                                {seals.join(' ')}
                                            </span>
                                        )}
                                    </div>
                                    <div className="inspector-type">{typeText}</div>
                                </div>
                            </div>

                            {card.type === 'monster' && eff && (
                                <div className="inspector-stats">
                                    <div className="inspector-stat-box">
                                        <span className="inspector-stat-label">ATK</span>
                                        <strong
                                            className={`stat-atk${atkStatus !== 'neutral' ? ` is-field-${atkStatus}` : ''}`}
                                        >
                                            {mod.atkDelta
                                                ? `${eff.atk} (${mod.atkDelta > 0 ? '+' : ''}${mod.atkDelta})`
                                                : String(card.atk)}
                                        </strong>
                                    </div>
                                    <div className="inspector-stat-box">
                                        <span className="inspector-stat-label">DEF</span>
                                        <strong
                                            className={`stat-def${defStatus !== 'neutral' ? ` is-field-${defStatus}` : ''}`}
                                        >
                                            {mod.defDelta
                                                ? `${eff.def} (${mod.defDelta > 0 ? '+' : ''}${mod.defDelta})`
                                                : String(card.def)}
                                        </strong>
                                    </div>
                                </div>
                            )}

                            {card.type === 'monster' && monsterLevel !== null && cardsApi.formatMonsterLevelRule && (
                                <div className="inspector-level-box">
                                    {`${monsterStars} ${cardsApi.formatMonsterLevelRule(card)}`}
                                </div>
                            )}

                            {card.type === 'monster' && elemMeta && (
                                <div className={`inspector-element-box element-${elemMeta.code}`}>
                                    {monsterElemDesc}
                                </div>
                            )}

                            {card.type === 'monster' && card.specialEffect && (
                                <div className="inspector-special-box">
                                    {cardsApi.formatSpecialEffect?.(card.specialEffect, card) || ''}
                                </div>
                            )}

                            {card.type === 'monster' && eqMod && eqMod.equips.length > 0 && (
                                <div className="inspector-equip-box">
                                    {`🔗 Equipado com: ${eqMod.equips
                                        .map(
                                            e =>
                                                `${e.card.name} (${cardsApi.formatEquipEffect?.(e.card) || e.card.desc})`
                                        )
                                        .join(', ')}${eqMod.extraAttacks > 0 ? ` • ⚔️ Ataques/turno: ${1 + eqMod.extraAttacks}` : ''}`}
                                </div>
                            )}

                            {card.type === 'equip' && (
                                <div className="inspector-equip-box">
                                    {`🔗 ${cardsApi.formatEquipEffect?.(card) || card.desc}${equipTargetLabel ? ` • Vinculada a: ${equipTargetLabel}` : ''}`}
                                </div>
                            )}

                            {card.type === 'field' && elemMeta && (
                                <div className={`inspector-element-box element-${elemMeta.code}`}>
                                    {cardsApi.formatFieldEffect?.(card) || card.desc}
                                </div>
                            )}

                            <p className="inspector-desc">{card.desc}</p>
                        </div>
                    )}
                </div>
            </section>

            <section
                className={`panel log-panel${mobileTab === 'log' ? ' is-mobile-tab-active' : ''}`}
            >
                <div className="sidebar-panel-header">
                    <h2 className="panel-title">Histórico do Duelo</h2>
                </div>
                <ul id="duel-log" ref={logRef} className="duel-log">
                    {state.logs.map((entry, idx) => (
                        <li key={idx} className={`log-item log-${entry.category}`}>
                            <span className="log-turn">{`[T${entry.turn}]`}</span>
                            {entry.text}
                        </li>
                    ))}
                </ul>
            </section>
        </aside>
    );
}
