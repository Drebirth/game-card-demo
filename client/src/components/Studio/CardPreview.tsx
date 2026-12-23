import { useEffect, useState } from 'react';
import {
    CARD_ACCENTS,
    RARITY_CLASSES,
    RARITY_LABELS,
    TYPE_LABELS,
    VFX_PRESET_OPTIONS,
    formatMonsterLevelRule,
    formatMonsterStars,
    formatSpecialEffect,
    getElementMeta
} from '../../constants/cardsMeta';
import type { CardRarity, CardType, ElementCode, SpecialEffect } from '../../types/game';

interface CardPreviewProps {
    name: string;
    type: CardType;
    rarity: CardRarity;
    level?: number;
    icon: string;
    imageUrl: string;
    atk: number;
    def: number;
    element: ElementCode;
    specialEffect: SpecialEffect | null;
    vfxPreset: string;
    description: string;
}

export function CardPreview({
    name,
    type,
    rarity,
    level = 1,
    icon,
    imageUrl,
    atk,
    def,
    element,
    specialEffect,
    vfxPreset,
    description
}: CardPreviewProps) {
    const [imgFailed, setImgFailed] = useState(false);

    useEffect(() => {
        setImgFailed(false);
    }, [imageUrl]);

    const accent = CARD_ACCENTS[type] || CARD_ACCENTS.monster;
    const showElement = type === 'monster' || type === 'field';
    const elemMeta = showElement ? getElementMeta(element) : null;
    const specialText = type === 'monster' ? formatSpecialEffect(specialEffect) : null;
    const vfxLabel = vfxPreset
        ? VFX_PRESET_OPTIONS.find(o => o.value === vfxPreset)?.label || vfxPreset
        : null;

    return (
        <div className="flex justify-center rounded-xl border border-outline-subtle bg-ground/70 p-3">
            <article
                className={`flex w-full max-w-[230px] flex-col gap-2 rounded-xl border bg-surface-slot/95 p-3 transition ${accent.border} ${accent.glow}`}
            >
                <div className="flex items-center justify-between gap-1.5">
                    <span className={`truncate text-[10px] font-bold uppercase tracking-wide ${accent.badge}`}>
                        {TYPE_LABELS[type] || type}
                        {type === 'monster' && (
                            <span className="ml-1 text-amber-300" title={`Nível ${level}`}>
                                {formatMonsterStars(level)}
                            </span>
                        )}
                    </span>
                    <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase ${
                            RARITY_CLASSES[rarity] || RARITY_CLASSES.common
                        }`}
                    >
                        {RARITY_LABELS[rarity] || rarity}
                    </span>
                </div>

                {imageUrl.trim() && !imgFailed ? (
                    <img
                        src={imageUrl.trim()}
                        alt={name || 'Prévia da carta'}
                        onError={() => setImgFailed(true)}
                        className="h-28 w-full rounded-lg border border-outline-subtle object-cover"
                    />
                ) : (
                    <div className="flex h-28 w-full items-center justify-center rounded-lg border border-outline-subtle bg-surface text-4xl">
                        {icon.trim() || '✦'}
                    </div>
                )}

                <h3 className="truncate text-sm font-bold text-on-surface">
                    {name.trim() || 'Nome da Carta'}
                </h3>

                {elemMeta && (
                    <span
                        className={`inline-flex w-fit items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${elemMeta.classes}`}
                    >
                        <span>{elemMeta.icon}</span>
                        <span>{type === 'field' ? `Campo ${elemMeta.label}` : elemMeta.label}</span>
                    </span>
                )}

                {type === 'monster' && (
                    <div className="flex items-center justify-between rounded-md border border-outline-subtle bg-ground/70 px-2.5 py-1 font-mono text-xs font-semibold tabular-nums">
                        <span className="text-warning">ATK {atk}</span>
                        <span className="text-primary-bright">DEF {def}</span>
                    </div>
                )}

                {type === 'monster' && level >= 2 && (
                    <p className="rounded-md border border-amber-500/35 bg-amber-950/40 px-2 py-1 text-[10px] leading-snug text-amber-200">
                        {formatMonsterLevelRule({ type, level, element })}
                    </p>
                )}

                {specialText && (
                    <p className="rounded-md border border-warning/30 bg-secondary-container/40 px-2 py-1 text-[10px] leading-snug text-warning">
                        {specialText}
                    </p>
                )}

                {vfxLabel && (
                    <p className="truncate rounded-md border border-primary/30 bg-primary-container/40 px-2 py-0.5 font-mono text-[10px] text-primary-bright">
                        ✨ {vfxLabel}
                    </p>
                )}

                <p className="line-clamp-3 min-h-[34px] text-[11px] leading-snug text-on-surface-muted">
                    {description.trim() || 'Descrição da carta...'}
                </p>
            </article>
        </div>
    );
}
