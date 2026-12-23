import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Lock, Package, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { AppShell } from '../components/Layout/AppShell';
import { CardPreview } from '../components/Studio/CardPreview';
import { DeleteCardModal } from '../components/Studio/DeleteCardModal';
import { PackManagerPanel } from '../components/Studio/PackManagerPanel';
import {
    CARD_ACCENTS,
    ELEMENT_SELECT_OPTIONS,
    FILTER_OPTIONS,
    MONSTER_LEVEL_OPTIONS,
    RARITY_CLASSES,
    RARITY_LABELS,
    SPECIAL_ACTIONS,
    SPECIAL_TRIGGERS,
    STUDIO_EFFECT_OPTIONS,
    TYPE_LABELS,
    VFX_PRESET_OPTIONS,
    formatMonsterStars,
    formatSpecialEffect,
    getElementMeta,
    getMonsterLevel
} from '../constants/cardsMeta';
import { api } from '../services/api';
import type {
    Card,
    CardPayload,
    CardRarity,
    CardType,
    ElementCode,
    SpecialEffect,
    SpecialEffectTrigger
} from '../types/game';

interface CardFormState {
    name: string;
    code: string;
    type: CardType;
    rarity: CardRarity;
    level: 1 | 2 | 3;
    icon: string;
    atk: number;
    def: number;
    element: ElementCode;
    specialTrigger: '' | SpecialEffectTrigger;
    specialAction: string;
    specialValue: number;
    effectType: string;
    effectValue: number;
    imageUrl: string;
    vfxPreset: string;
    description: string;
    rewardEnabled: boolean;
    rewardWeight: number;
    grantToAllUsers: boolean;
}

const DEFAULT_FORM: CardFormState = {
    name: '',
    code: '',
    type: 'monster',
    rarity: 'common',
    level: 1,
    icon: '⚔️',
    atk: 1500,
    def: 1200,
    element: 'neutral',
    specialTrigger: '',
    specialAction: '',
    specialValue: 500,
    effectType: 'heal_lp',
    effectValue: 500,
    imageUrl: '',
    vfxPreset: '',
    description: '',
    rewardEnabled: true,
    rewardWeight: 100,
    grantToAllUsers: true
};

function clampInt(raw: number, min: number, max: number, fallback: number): number {
    if (!Number.isFinite(raw)) return fallback;
    const intVal = Math.round(raw);
    if (intVal < min) return min;
    if (intVal > max) return max;
    return intVal;
}

export default function CardStudioPage() {
    const editorRef = useRef<HTMLElement | null>(null);

    const [cards, setCards] = useState<Card[]>([]);
    const [studioTab, setStudioTab] = useState<'cards' | 'packs'>('cards');
    const [loading, setLoading] = useState(true);
    const [typeFilter, setTypeFilter] = useState<'all' | CardType>('all');
    const [rarityFilter, setRarityFilter] = useState<'all' | CardRarity>('all');
    const [search, setSearch] = useState('');

    const [editingId, setEditingId] = useState<number | null>(null);
    const [editingName, setEditingName] = useState('');
    const [form, setForm] = useState<CardFormState>(DEFAULT_FORM);
    const [submitting, setSubmitting] = useState(false);
    const [feedback, setFeedback] = useState<{ text: string; kind: 'ok' | 'error' } | null>(null);

    const [deleteTarget, setDeleteTarget] = useState<Card | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});

    const loadCatalog = useCallback(async () => {
        setLoading(true);
        try {
            const res = await api.getCards(true);
            setCards(res.cards || []);
        } catch (err) {
            setFeedback({
                text: err instanceof Error ? err.message : 'Erro ao carregar catálogo de cartas.',
                kind: 'error'
            });
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadCatalog();
    }, [loadCatalog]);

    const filteredCards = useMemo(() => {
        const q = search.trim().toLowerCase();
        return cards.filter(card => {
            if (typeFilter !== 'all' && card.type !== typeFilter) return false;
            if (rarityFilter !== 'all' && card.rarity !== rarityFilter) return false;
            if (q && !card.name.toLowerCase().includes(q) && !card.code.toLowerCase().includes(q)) {
                return false;
            }
            return true;
        });
    }, [cards, typeFilter, rarityFilter, search]);

    const currentEffectOptions = useMemo(() => {
        if (form.type === 'monster') return [];
        return STUDIO_EFFECT_OPTIONS[form.type] || [];
    }, [form.type]);

    const currentEffectSpec = useMemo(() => {
        return currentEffectOptions.find(o => o.value === form.effectType) || null;
    }, [currentEffectOptions, form.effectType]);

    const currentTriggerSpec = useMemo(() => {
        if (!form.specialTrigger) return null;
        return SPECIAL_TRIGGERS[form.specialTrigger] || null;
    }, [form.specialTrigger]);

    const currentSpecialActionSpec = useMemo(() => {
        if (!form.specialTrigger || !form.specialAction) return null;
        return SPECIAL_ACTIONS[form.specialAction] || null;
    }, [form.specialTrigger, form.specialAction]);

    const previewSpecialEffect = useMemo<SpecialEffect | null>(() => {
        if (form.type !== 'monster' || !form.specialTrigger || !form.specialAction) return null;
        return {
            trigger: form.specialTrigger,
            action: form.specialAction,
            value: currentSpecialActionSpec?.requiresValue ? form.specialValue : 0
        };
    }, [form.type, form.specialTrigger, form.specialAction, form.specialValue, currentSpecialActionSpec]);

    function scrollToEditorOnMobile() {
        if (typeof window === 'undefined' || window.innerWidth >= 1024) return;
        editorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function startCreate(shouldScroll = false) {
        setEditingId(null);
        setEditingName('');
        setForm(DEFAULT_FORM);
        setFeedback(null);
        if (shouldScroll) scrollToEditorOnMobile();
    }

    function startEdit(card: Card) {
        setEditingId(card.id);
        setEditingName(card.name);
        setFeedback(null);

        const nonMonsterOpts = card.type === 'monster' ? [] : STUDIO_EFFECT_OPTIONS[card.type] || [];
        const matchedOpt =
            nonMonsterOpts.find(o => o.value === card.effectType) || nonMonsterOpts[0] || null;

        const fx = card.type === 'monster' ? card.specialEffect : null;
        const trigKey = (fx?.trigger && fx.trigger in SPECIAL_TRIGGERS
            ? fx.trigger
            : '') as '' | SpecialEffectTrigger;
        const trigSpec = trigKey ? SPECIAL_TRIGGERS[trigKey] : null;
        const actKey =
            trigSpec && fx?.action && trigSpec.actions.includes(fx.action)
                ? fx.action
                : trigSpec?.actions[0] || '';
        const actSpec = actKey ? SPECIAL_ACTIONS[actKey] : null;

        setForm({
            name: card.name || '',
            code: card.code || '',
            type: card.type || 'monster',
            rarity: card.rarity || 'common',
            level: card.type === 'monster' ? (getMonsterLevel(card) || 1) : 1,
            icon: card.icon || '✦',
            atk: Number.isFinite(card.atk) ? card.atk : 0,
            def: Number.isFinite(card.def) ? card.def : 0,
            element: card.element || 'neutral',
            specialTrigger: trigKey,
            specialAction: actKey,
            specialValue:
                actSpec && actSpec.requiresValue
                    ? clampInt(fx?.value ?? actSpec.defaultVal, actSpec.min, actSpec.max, actSpec.defaultVal)
                    : 500,
            effectType: matchedOpt ? matchedOpt.value : '',
            effectValue:
                matchedOpt && matchedOpt.requiresValue
                    ? clampInt(
                          card.value ?? matchedOpt.defaultVal,
                          matchedOpt.min ?? 1,
                          matchedOpt.max ?? 3000,
                          matchedOpt.defaultVal
                      )
                    : 500,
            imageUrl: card.imageUrl || '',
            vfxPreset: card.vfxPreset || '',
            description: card.desc || '',
            rewardEnabled: card.rewardEnabled !== false,
            rewardWeight: Number.isFinite(Number(card.rewardWeight)) ? Number(card.rewardWeight) : 100,
            grantToAllUsers: false
        });
        scrollToEditorOnMobile();
    }

    function handleTypeChange(nextType: CardType) {
        setForm(prev => {
            if (nextType === 'monster') {
                return { ...prev, type: nextType };
            }
            const opts = STUDIO_EFFECT_OPTIONS[nextType] || [];
            const firstOpt = opts[0] || null;
            return {
                ...prev,
                type: nextType,
                element: nextType === 'field' ? prev.element || 'neutral' : 'neutral',
                effectType: firstOpt ? firstOpt.value : '',
                effectValue: firstOpt && firstOpt.requiresValue ? firstOpt.defaultVal : 0,
                specialTrigger: '',
                specialAction: ''
            };
        });
    }

    function handleEffectTypeChange(nextEffectType: string) {
        const spec = currentEffectOptions.find(o => o.value === nextEffectType);
        setForm(prev => ({
            ...prev,
            effectType: nextEffectType,
            effectValue: spec && spec.requiresValue ? spec.defaultVal : 0
        }));
    }

    function handleSpecialTriggerChange(nextTrigger: '' | SpecialEffectTrigger) {
        if (!nextTrigger) {
            setForm(prev => ({ ...prev, specialTrigger: '', specialAction: '' }));
            return;
        }
        const trigSpec = SPECIAL_TRIGGERS[nextTrigger];
        const firstAction = trigSpec.actions[0] || '';
        const actSpec = SPECIAL_ACTIONS[firstAction];
        setForm(prev => ({
            ...prev,
            specialTrigger: nextTrigger,
            specialAction: firstAction,
            specialValue: actSpec && actSpec.requiresValue ? actSpec.defaultVal : 0
        }));
    }

    function handleSpecialActionChange(nextAction: string) {
        const actSpec = SPECIAL_ACTIONS[nextAction];
        setForm(prev => ({
            ...prev,
            specialAction: nextAction,
            specialValue: actSpec && actSpec.requiresValue ? actSpec.defaultVal : 0
        }));
    }

    function buildPayload(): CardPayload {
        const payload: CardPayload = {
            name: form.name.trim(),
            type: form.type,
            rarity: form.rarity,
            icon: form.icon.trim() || '✦',
            imageUrl: form.imageUrl.trim() || null,
            vfxPreset: form.vfxPreset.trim() || null,
            description: form.description.trim(),
            rewardEnabled: Boolean(form.rewardEnabled),
            rewardWeight: clampInt(Number(form.rewardWeight), 0, 1000, 100),
            ...(editingId === null ? { grantToAllUsers: Boolean(form.grantToAllUsers) } : {})
        };

        if (form.code.trim()) {
            payload.code = form.code.trim().toLowerCase();
        }

        if (form.type === 'monster') {
            payload.level = form.level;
            payload.atk = Math.round(Number(form.atk) || 0);
            payload.def = Math.round(Number(form.def) || 0);
            payload.element = form.element || 'neutral';
            if (form.specialTrigger && form.specialAction) {
                const actSpec = SPECIAL_ACTIONS[form.specialAction];
                payload.specialEffect = {
                    trigger: form.specialTrigger,
                    action: form.specialAction,
                    value: actSpec?.requiresValue ? Math.round(Number(form.specialValue) || 0) : 0
                };
            } else {
                payload.specialEffect = null;
            }
        } else {
            if (form.type === 'field') {
                payload.element = form.element || 'neutral';
            }
            payload.effectType = form.effectType;
            payload.effectValue = currentEffectSpec?.requiresValue
                ? Math.round(Number(form.effectValue) || 0)
                : 0;
        }

        return payload;
    }

    async function handleSubmit(event: FormEvent) {
        event.preventDefault();
        setFeedback(null);
        setSubmitting(true);

        try {
            const payload = buildPayload();
            if (editingId !== null) {
                const res = await api.updateCard(editingId, payload);
                await loadCatalog();
                setEditingName(res.card.name);
                setFeedback({
                    text: `Carta "${res.card.name}" atualizada com sucesso!`,
                    kind: 'ok'
                });
            } else {
                const res = await api.createCard(payload);
                await loadCatalog();
                const grantedMsg =
                    typeof res.grantedUsersCount === 'number' && res.grantedUsersCount > 0
                        ? ` Concedida (+1 cópia) para ${res.grantedUsersCount} jogador(es).`
                        : '';
                setForm(DEFAULT_FORM);
                setFeedback({
                    text: `Carta "${res.card.name}" criada!${grantedMsg}`,
                    kind: 'ok'
                });
            }
        } catch (err) {
            setFeedback({
                text: err instanceof Error ? err.message : 'Erro ao salvar carta.',
                kind: 'error'
            });
        } finally {
            setSubmitting(false);
        }
    }

    async function handleConfirmDelete() {
        if (!deleteTarget || deleting) return;
        setDeleting(true);
        setFeedback(null);

        try {
            const targetName = deleteTarget.name;
            const targetId = deleteTarget.id;
            await api.deleteCard(targetId);
            setDeleteTarget(null);
            if (editingId === targetId) {
                startCreate(false);
            }
            await loadCatalog();
            setFeedback({
                text: `Carta "${targetName}" removida do catálogo.`,
                kind: 'ok'
            });
        } catch (err) {
            setDeleteTarget(null);
            setFeedback({
                text: err instanceof Error ? err.message : 'Não foi possível excluir a carta.',
                kind: 'error'
            });
        } finally {
            setDeleting(false);
        }
    }

    const estimatedPvePct = useMemo(() => {
        if (!form.rewardEnabled || form.rewardWeight <= 0) return '0.00';
        const otherTotal = cards
            .filter(c => c.id !== editingId && c.rewardEnabled !== false && (c.rewardWeight ?? 100) > 0)
            .reduce((sum, c) => sum + (c.rewardWeight ?? 100), 0);
        const total = otherTotal + Math.max(0, Number(form.rewardWeight) || 0);
        if (total <= 0) return '0.00';
        return ((Math.max(0, Number(form.rewardWeight) || 0) / total) * 100).toFixed(2);
    }, [cards, editingId, form.rewardEnabled, form.rewardWeight]);

    return (
        <AppShell>
            <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h1 className="text-lg font-extrabold text-on-surface sm:text-xl">
                            Estúdio de Cartas
                        </h1>
                        <p className="text-xs text-on-surface-muted sm:text-sm">
                            Gerencie cartas, probabilidades de drop PvE e pacotes (boosters).
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        <div className="flex rounded-xl border border-outline bg-surface-slot p-1">
                            <button
                                type="button"
                                onClick={() => setStudioTab('cards')}
                                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                                    studioTab === 'cards'
                                        ? 'bg-primary text-ground'
                                        : 'text-on-surface-muted hover:text-on-surface'
                                }`}
                            >
                                Cartas ({cards.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setStudioTab('packs')}
                                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                                    studioTab === 'packs'
                                        ? 'bg-primary text-ground'
                                        : 'text-on-surface-muted hover:text-on-surface'
                                }`}
                            >
                                <Package className="h-3.5 w-3.5" />
                                Pacotes
                            </button>
                        </div>

                        {studioTab === 'cards' && (
                            <button
                                type="button"
                                onClick={() => startCreate(true)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-primary-deep to-primary px-4 py-2 text-xs font-bold text-ground shadow-[0_0_16px_rgba(6,182,212,0.28)] transition hover:brightness-110 sm:text-sm"
                            >
                                <Plus className="h-4 w-4" />
                                Nova Carta
                            </button>
                        )}
                    </div>
                </div>

                {studioTab === 'packs' ? (
                    <PackManagerPanel cards={cards} />
                ) : (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    {/* Catálogo Global */}
                    <section className="neon-panel p-4 lg:col-span-7">
                        <div className="mb-3 flex items-center justify-between gap-2">
                            <h2 className="text-sm font-bold uppercase tracking-wider text-on-surface">
                                Catálogo Global
                            </h2>
                            <span className="rounded-full border border-outline bg-surface-slot px-2.5 py-0.5 font-mono text-[11px] font-semibold text-primary-bright tabular-nums">
                                {filteredCards.length} de {cards.length} cartas
                            </span>
                        </div>

                        <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-12">
                            <div className="relative sm:col-span-8">
                                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-muted" />
                                <input
                                    type="search"
                                    placeholder="Buscar por nome ou código..."
                                    value={search}
                                    onChange={e => setSearch(e.target.value)}
                                    className="w-full rounded-xl border border-outline bg-surface-slot py-2 pl-9 pr-3 text-base text-on-surface outline-none transition placeholder:text-on-surface-muted/60 focus:border-primary-bright sm:text-sm"
                                />
                            </div>
                            <select
                                aria-label="Filtrar por raridade"
                                value={rarityFilter}
                                onChange={e => setRarityFilter(e.target.value as 'all' | CardRarity)}
                                className="rounded-xl border border-outline bg-surface-slot px-3 py-2 text-base text-on-surface outline-none transition focus:border-primary-bright sm:col-span-4 sm:text-sm"
                            >
                                <option value="all">Todas raridades</option>
                                <option value="common">Comum</option>
                                <option value="rare">Rara</option>
                                <option value="epic">Épica</option>
                            </select>
                        </div>

                        <div className="scrollbar-none mb-4 flex items-center gap-1.5 overflow-x-auto pb-1">
                            {FILTER_OPTIONS.map(opt => (
                                <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => setTypeFilter(opt.value)}
                                    className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                                        typeFilter === opt.value
                                            ? 'border-primary bg-primary text-ground'
                                            : 'border-outline bg-surface-slot text-on-surface-muted hover:text-on-surface'
                                    }`}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>

                        {loading ? (
                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                {Array.from({ length: 6 }).map((_, idx) => (
                                    <div
                                        key={idx}
                                        className="h-44 animate-pulse rounded-xl border border-outline-subtle bg-surface-slot"
                                    />
                                ))}
                            </div>
                        ) : filteredCards.length === 0 ? (
                            <p className="rounded-xl border border-dashed border-outline px-4 py-10 text-center text-sm text-on-surface-muted">
                                Nenhuma carta encontrada com esses filtros.
                            </p>
                        ) : (
                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                {filteredCards.map(card => {
                                    const accent = CARD_ACCENTS[card.type] || CARD_ACCENTS.monster;
                                    const npcNames = card.usage?.npcNames || [];
                                    const isNpcLocked = npcNames.length > 0;
                                    const isEditing = editingId === card.id;
                                    const showElement = card.type === 'monster' || card.type === 'field';
                                    const elemMeta = showElement ? getElementMeta(card.element) : null;
                                    const specialText =
                                        card.type === 'monster' ? formatSpecialEffect(card.specialEffect) : null;

                                    return (
                                        <article
                                            key={card.id}
                                            className={`flex flex-col justify-between gap-2 rounded-xl border bg-surface-slot/95 p-3 transition ${accent.border} ${
                                                isEditing ? 'ring-2 ring-primary-bright' : ''
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-1.5">
                                                <span className={`text-[10px] font-bold uppercase tracking-wide ${accent.badge}`}>
                                                    {TYPE_LABELS[card.type] || card.type}
                                                    {card.type === 'monster' && (
                                                        <span className="ml-1 text-amber-300" title={`Nível ${getMonsterLevel(card)}`}>
                                                            {formatMonsterStars(getMonsterLevel(card))}
                                                        </span>
                                                    )}
                                                </span>
                                                <span
                                                    className={`rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase ${
                                                        RARITY_CLASSES[card.rarity] || RARITY_CLASSES.common
                                                    }`}
                                                >
                                                    {RARITY_LABELS[card.rarity] || card.rarity}
                                                </span>
                                            </div>

                                            <div className="flex items-start gap-2.5">
                                                {card.imageUrl && !failedImages[card.id] ? (
                                                    <img
                                                        src={card.imageUrl}
                                                        alt={card.name}
                                                        loading="lazy"
                                                        onError={() =>
                                                            setFailedImages(prev => ({
                                                                ...prev,
                                                                [card.id]: true
                                                            }))
                                                        }
                                                        className="h-14 w-14 shrink-0 rounded-lg border border-outline-subtle object-cover"
                                                    />
                                                ) : (
                                                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-outline-subtle bg-surface text-2xl">
                                                        {card.icon || '✦'}
                                                    </div>
                                                )}

                                                <div className="min-w-0 flex-1 space-y-1">
                                                    <h3 className="truncate text-xs font-bold text-on-surface sm:text-sm">
                                                        {card.name}
                                                    </h3>
                                                    <p className="truncate font-mono text-[10px] text-on-surface-muted">
                                                        {card.code}
                                                    </p>
                                                    {elemMeta && (
                                                        <span
                                                            className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9px] font-semibold ${elemMeta.classes}`}
                                                        >
                                                            <span>{elemMeta.icon}</span>
                                                            <span>
                                                                {card.type === 'field'
                                                                    ? `Campo ${elemMeta.label}`
                                                                    : elemMeta.label}
                                                            </span>
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            {card.type === 'monster' && (
                                                <div className="flex items-center justify-between rounded-md border border-outline-subtle bg-ground/70 px-2 py-1 font-mono text-[11px] font-semibold tabular-nums">
                                                    <span className="text-warning">ATK {card.atk}</span>
                                                    <span className="text-primary-bright">DEF {card.def}</span>
                                                </div>
                                            )}

                                            {specialText && (
                                                <p className="line-clamp-2 rounded-md border border-warning/30 bg-secondary-container/40 px-2 py-1 text-[10px] text-warning">
                                                    {specialText}
                                                </p>
                                            )}

                                            <p className="line-clamp-2 text-[11px] leading-snug text-on-surface-muted">
                                                {card.desc}
                                            </p>

                                            <div className="flex items-center justify-between gap-2 border-t border-outline-subtle pt-2">
                                                {isNpcLocked ? (
                                                    <span
                                                        title={`Em uso por: ${npcNames.join(', ')}`}
                                                        className="inline-flex min-w-0 items-center gap-1 truncate rounded-md border border-warning/40 bg-secondary-container/40 px-2 py-0.5 text-[10px] font-semibold text-warning"
                                                    >
                                                        <Lock className="h-3 w-3 shrink-0" />
                                                        <span className="truncate">Deck de NPC</span>
                                                    </span>
                                                ) : (
                                                    <span className="text-[10px] font-medium text-on-surface-muted">
                                                        Livre p/ excluir
                                                    </span>
                                                )}

                                                <div className="flex shrink-0 items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => startEdit(card)}
                                                        className="inline-flex items-center gap-1 rounded-lg border border-outline bg-surface px-2.5 py-1.5 text-[11px] font-semibold text-on-surface transition hover:border-primary/60"
                                                    >
                                                        <Pencil className="h-3 w-3" />
                                                        Editar
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={isNpcLocked}
                                                        title={
                                                            isNpcLocked
                                                                ? `Bloqueada: usada por ${npcNames.join(', ')}`
                                                                : `Excluir ${card.name}`
                                                        }
                                                        onClick={() => setDeleteTarget(card)}
                                                        className="inline-flex items-center gap-1 rounded-lg border border-danger/50 bg-red-950/50 px-2.5 py-1.5 text-[11px] font-semibold text-red-200 transition hover:bg-red-900/60 disabled:cursor-not-allowed disabled:opacity-40"
                                                    >
                                                        <Trash2 className="h-3 w-3" />
                                                    </button>
                                                </div>
                                            </div>
                                        </article>
                                    );
                                })}
                            </div>
                        )}
                    </section>

                    {/* Editor + Prévia ao Vivo */}
                    <aside ref={editorRef} className="lg:col-span-5">
                        <div className="neon-panel space-y-4 p-4 lg:sticky lg:top-20">
                            <div className="flex items-center justify-between gap-2">
                                <h2 className="truncate text-sm font-bold uppercase tracking-wider text-on-surface">
                                    {editingId !== null ? `Editar: ${editingName}` : 'Nova Carta'}
                                </h2>
                                {editingId !== null && (
                                    <button
                                        type="button"
                                        onClick={() => startCreate(false)}
                                        className="shrink-0 rounded-lg border border-outline bg-surface-slot px-2.5 py-1 text-[11px] font-semibold text-on-surface-muted hover:text-on-surface"
                                    >
                                        Cancelar
                                    </button>
                                )}
                            </div>

                            <CardPreview
                                name={form.name}
                                type={form.type}
                                rarity={form.rarity}
                                level={form.level}
                                icon={form.icon}
                                imageUrl={form.imageUrl}
                                atk={form.atk}
                                def={form.def}
                                element={form.element}
                                specialEffect={previewSpecialEffect}
                                vfxPreset={form.vfxPreset}
                                description={form.description}
                            />

                            <form onSubmit={handleSubmit} className="space-y-3">
                                <label className="block space-y-1">
                                    <span className="text-xs font-medium text-on-surface-muted">
                                        Nome da Carta
                                    </span>
                                    <input
                                        type="text"
                                        required
                                        minLength={2}
                                        maxLength={40}
                                        placeholder="ex: Guardião Solar"
                                        value={form.name}
                                        onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                                        className="w-full rounded-lg border border-outline bg-surface-slot px-3 py-2 text-base text-on-surface outline-none focus:border-primary-bright sm:text-sm"
                                    />
                                </label>

                                <div className="grid grid-cols-2 gap-2.5">
                                    <label className="block space-y-1">
                                        <span className="text-xs font-medium text-on-surface-muted">
                                            Tipo
                                        </span>
                                        <select
                                            value={form.type}
                                            onChange={e => handleTypeChange(e.target.value as CardType)}
                                            className="w-full rounded-lg border border-outline bg-surface-slot px-2.5 py-2 text-base text-on-surface outline-none focus:border-primary-bright sm:text-sm"
                                        >
                                            <option value="monster">Monstro</option>
                                            <option value="spell">Magia</option>
                                            <option value="equip">Magia de Equipamento</option>
                                            <option value="field">Magia de Campo</option>
                                            <option value="trap">Armadilha</option>
                                        </select>
                                    </label>

                                    <label className="block space-y-1">
                                        <span className="text-xs font-medium text-on-surface-muted">
                                            Raridade
                                        </span>
                                        <select
                                            value={form.rarity}
                                            onChange={e =>
                                                setForm(p => ({
                                                    ...p,
                                                    rarity: e.target.value as CardRarity
                                                }))
                                            }
                                            className="w-full rounded-lg border border-outline bg-surface-slot px-2.5 py-2 text-base text-on-surface outline-none focus:border-primary-bright sm:text-sm"
                                        >
                                            <option value="common">Comum</option>
                                            <option value="rare">Rara</option>
                                            <option value="epic">Épica</option>
                                        </select>
                                    </label>
                                </div>

                                <div className="grid grid-cols-2 gap-2.5">
                                    <label className="block space-y-1">
                                        <span className="text-xs font-medium text-on-surface-muted">
                                            Ícone (Emoji)
                                        </span>
                                        <input
                                            type="text"
                                            required
                                            maxLength={8}
                                            value={form.icon}
                                            onChange={e => setForm(p => ({ ...p, icon: e.target.value }))}
                                            className="w-full rounded-lg border border-outline bg-surface-slot px-3 py-2 text-base text-on-surface outline-none focus:border-primary-bright sm:text-sm"
                                        />
                                    </label>

                                    <label className="block space-y-1">
                                        <span className="text-xs font-medium text-on-surface-muted">
                                            Código (opcional)
                                        </span>
                                        <input
                                            type="text"
                                            maxLength={40}
                                            placeholder="Auto"
                                            value={form.code}
                                            onChange={e => setForm(p => ({ ...p, code: e.target.value }))}
                                            className="w-full rounded-lg border border-outline bg-surface-slot px-3 py-2 font-mono text-base text-on-surface outline-none focus:border-primary-bright sm:text-sm"
                                        />
                                    </label>
                                </div>

                                {form.type === 'monster' && (
                                    <label className="block space-y-1">
                                        <span className="text-xs font-medium text-on-surface-muted">
                                            Nível do Monstro (Invocação)
                                        </span>
                                        <select
                                            value={form.level}
                                            onChange={e =>
                                                setForm(p => ({
                                                    ...p,
                                                    level: (Number(e.target.value) === 3
                                                        ? 3
                                                        : Number(e.target.value) === 2
                                                          ? 2
                                                          : 1)
                                                }))
                                            }
                                            className="w-full rounded-lg border border-outline bg-surface-slot px-2.5 py-2 text-base text-amber-300 outline-none focus:border-amber-400 sm:text-sm"
                                        >
                                            {MONSTER_LEVEL_OPTIONS.map(opt => (
                                                <option key={opt.value} value={opt.value}>
                                                    {opt.label}
                                                </option>
                                            ))}
                                        </select>
                                    </label>
                                )}

                                {form.type === 'monster' && (
                                    <div className="grid grid-cols-2 gap-2.5">
                                        <label className="block space-y-1">
                                            <span className="text-xs font-medium text-on-surface-muted">
                                                ATK (0–5000)
                                            </span>
                                            <input
                                                type="number"
                                                required
                                                min={0}
                                                max={5000}
                                                step={50}
                                                value={form.atk}
                                                onChange={e =>
                                                    setForm(p => ({
                                                        ...p,
                                                        atk: Number(e.target.value)
                                                    }))
                                                }
                                                className="w-full rounded-lg border border-outline bg-surface-slot px-3 py-2 font-mono text-base text-warning outline-none focus:border-secondary sm:text-sm"
                                            />
                                        </label>

                                        <label className="block space-y-1">
                                            <span className="text-xs font-medium text-on-surface-muted">
                                                DEF (0–5000)
                                            </span>
                                            <input
                                                type="number"
                                                required
                                                min={0}
                                                max={5000}
                                                step={50}
                                                value={form.def}
                                                onChange={e =>
                                                    setForm(p => ({
                                                        ...p,
                                                        def: Number(e.target.value)
                                                    }))
                                                }
                                                className="w-full rounded-lg border border-outline bg-surface-slot px-3 py-2 font-mono text-base text-primary-bright outline-none focus:border-primary-bright sm:text-sm"
                                            />
                                        </label>
                                    </div>
                                )}

                                {(form.type === 'monster' || form.type === 'field') && (
                                    <label className="block space-y-1">
                                        <span className="text-xs font-medium text-on-surface-muted">
                                            Elemento
                                        </span>
                                        <select
                                            value={form.element}
                                            onChange={e =>
                                                setForm(p => ({
                                                    ...p,
                                                    element: e.target.value as ElementCode
                                                }))
                                            }
                                            className="w-full rounded-lg border border-outline bg-surface-slot px-2.5 py-2 text-base text-on-surface outline-none focus:border-primary-bright sm:text-sm"
                                        >
                                            {ELEMENT_SELECT_OPTIONS.map(opt => (
                                                <option key={opt.value} value={opt.value}>
                                                    {opt.label}
                                                </option>
                                            ))}
                                        </select>
                                    </label>
                                )}

                                {form.type === 'monster' && (
                                    <div className="space-y-2.5 rounded-xl border border-warning/30 bg-secondary-container/20 p-3">
                                        <label className="block space-y-1">
                                            <span className="text-xs font-semibold text-warning">
                                                Efeito Especial (opcional)
                                            </span>
                                            <select
                                                value={form.specialTrigger}
                                                onChange={e =>
                                                    handleSpecialTriggerChange(
                                                        e.target.value as '' | SpecialEffectTrigger
                                                    )
                                                }
                                                className="w-full rounded-lg border border-outline bg-surface-slot px-2.5 py-2 text-base text-on-surface outline-none focus:border-warning sm:text-sm"
                                            >
                                                <option value="">Nenhum (sem efeito especial)</option>
                                                {(Object.keys(SPECIAL_TRIGGERS) as SpecialEffectTrigger[]).map(
                                                    trig => (
                                                        <option key={trig} value={trig}>
                                                            {SPECIAL_TRIGGERS[trig].icon}{' '}
                                                            {SPECIAL_TRIGGERS[trig].label}
                                                        </option>
                                                    )
                                                )}
                                            </select>
                                        </label>

                                        {currentTriggerSpec && (
                                            <label className="block space-y-1">
                                                <span className="text-xs font-medium text-on-surface-muted">
                                                    Habilidade Especial
                                                </span>
                                                <select
                                                    value={form.specialAction}
                                                    onChange={e =>
                                                        handleSpecialActionChange(e.target.value)
                                                    }
                                                    className="w-full rounded-lg border border-outline bg-surface-slot px-2.5 py-2 text-base text-on-surface outline-none focus:border-warning sm:text-sm"
                                                >
                                                    {currentTriggerSpec.actions.map(actionKey => (
                                                        <option key={actionKey} value={actionKey}>
                                                            {SPECIAL_ACTIONS[actionKey]?.label ||
                                                                actionKey}
                                                        </option>
                                                    ))}
                                                </select>
                                            </label>
                                        )}

                                        {currentSpecialActionSpec?.requiresValue && (
                                            <label className="block space-y-1">
                                                <span className="text-xs font-medium text-on-surface-muted">
                                                    {currentSpecialActionSpec.valueLabel}
                                                </span>
                                                <input
                                                    type="number"
                                                    required
                                                    min={currentSpecialActionSpec.min}
                                                    max={currentSpecialActionSpec.max}
                                                    step={currentSpecialActionSpec.step || 1}
                                                    value={form.specialValue}
                                                    onChange={e =>
                                                        setForm(p => ({
                                                            ...p,
                                                            specialValue: Number(e.target.value)
                                                        }))
                                                    }
                                                    className="w-full rounded-lg border border-outline bg-surface-slot px-3 py-2 font-mono text-base text-on-surface outline-none focus:border-warning sm:text-sm"
                                                />
                                            </label>
                                        )}
                                    </div>
                                )}

                                {form.type !== 'monster' && (
                                    <div className="space-y-2.5 rounded-xl border border-primary/30 bg-primary-container/20 p-3">
                                        <label className="block space-y-1">
                                            <span className="text-xs font-semibold text-primary-bright">
                                                Efeito
                                            </span>
                                            <select
                                                value={form.effectType}
                                                onChange={e => handleEffectTypeChange(e.target.value)}
                                                className="w-full rounded-lg border border-outline bg-surface-slot px-2.5 py-2 text-base text-on-surface outline-none focus:border-primary-bright sm:text-sm"
                                            >
                                                {currentEffectOptions.map(opt => (
                                                    <option key={opt.value} value={opt.value}>
                                                        {opt.label}
                                                    </option>
                                                ))}
                                            </select>
                                        </label>

                                        {currentEffectSpec?.requiresValue && (
                                            <label className="block space-y-1">
                                                <span className="text-xs font-medium text-on-surface-muted">
                                                    Valor do Efeito ({currentEffectSpec.min ?? 1}–
                                                    {currentEffectSpec.max ?? 3000})
                                                </span>
                                                <input
                                                    type="number"
                                                    required
                                                    min={currentEffectSpec.min ?? 1}
                                                    max={currentEffectSpec.max ?? 3000}
                                                    step={currentEffectSpec.step ?? 50}
                                                    value={form.effectValue}
                                                    onChange={e =>
                                                        setForm(p => ({
                                                            ...p,
                                                            effectValue: Number(e.target.value)
                                                        }))
                                                    }
                                                    className="w-full rounded-lg border border-outline bg-surface-slot px-3 py-2 font-mono text-base text-on-surface outline-none focus:border-primary-bright sm:text-sm"
                                                />
                                            </label>
                                        )}
                                    </div>
                                )}

                                <label className="block space-y-1">
                                    <span className="text-xs font-medium text-on-surface-muted">
                                        URL da Imagem (opcional)
                                    </span>
                                    <input
                                        type="text"
                                        maxLength={300}
                                        placeholder="https://... ou /img/cards/..."
                                        value={form.imageUrl}
                                        onChange={e =>
                                            setForm(p => ({ ...p, imageUrl: e.target.value }))
                                        }
                                        className="w-full rounded-lg border border-outline bg-surface-slot px-3 py-2 text-base text-on-surface outline-none focus:border-primary-bright sm:text-sm"
                                    />
                                </label>

                                <label className="block space-y-1">
                                    <span className="text-xs font-medium text-on-surface-muted">
                                        Preset VFX (opcional)
                                    </span>
                                    <select
                                        value={form.vfxPreset}
                                        onChange={e =>
                                            setForm(p => ({ ...p, vfxPreset: e.target.value }))
                                        }
                                        className="w-full rounded-lg border border-outline bg-surface-slot px-2.5 py-2 text-base text-on-surface outline-none focus:border-primary-bright sm:text-sm"
                                    >
                                        {VFX_PRESET_OPTIONS.map(opt => (
                                            <option key={opt.value || 'auto'} value={opt.value}>
                                                {opt.label}
                                            </option>
                                        ))}
                                    </select>
                                </label>

                                <label className="block space-y-1">
                                    <span className="text-xs font-medium text-on-surface-muted">
                                        Descrição
                                    </span>
                                    <textarea
                                        required
                                        rows={2}
                                        minLength={2}
                                        maxLength={180}
                                        placeholder="Texto exibido na carta"
                                        value={form.description}
                                        onChange={e =>
                                            setForm(p => ({ ...p, description: e.target.value }))
                                        }
                                        className="w-full rounded-lg border border-outline bg-surface-slot px-3 py-2 text-base text-on-surface outline-none focus:border-primary-bright sm:text-sm"
                                    />
                                </label>

                                <div className="space-y-2 rounded-xl border border-outline-subtle bg-ground/60 p-3">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-[11px] font-bold uppercase tracking-wider text-primary-bright">
                                            Probabilidade em Prêmio PvE
                                        </span>
                                        <span className="font-mono text-[11px] text-on-surface-muted">
                                            Base: <strong className="text-primary-bright">{estimatedPvePct}%</strong>
                                        </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-3">
                                        <label className="flex items-center gap-2 text-xs text-on-surface">
                                            <input
                                                type="checkbox"
                                                checked={form.rewardEnabled}
                                                onChange={e =>
                                                    setForm(p => ({ ...p, rewardEnabled: e.target.checked }))
                                                }
                                                className="h-4 w-4 rounded accent-cyan-400"
                                            />
                                            Elegível para drop PvE
                                        </label>
                                        <label className="flex items-center gap-1.5 text-xs text-on-surface-muted">
                                            Peso
                                            <input
                                                type="number"
                                                min={0}
                                                max={1000}
                                                disabled={!form.rewardEnabled}
                                                value={form.rewardWeight}
                                                onChange={e =>
                                                    setForm(p => ({ ...p, rewardWeight: Number(e.target.value) }))
                                                }
                                                className="w-20 rounded-lg border border-outline bg-surface-slot px-2 py-1 font-mono text-xs text-on-surface outline-none focus:border-primary-bright disabled:opacity-45"
                                            />
                                        </label>
                                    </div>
                                    {editingId === null && (
                                        <label className="flex items-center gap-2 border-t border-outline-subtle pt-2 text-[11px] text-on-surface-muted">
                                            <input
                                                type="checkbox"
                                                checked={form.grantToAllUsers}
                                                onChange={e =>
                                                    setForm(p => ({ ...p, grantToAllUsers: e.target.checked }))
                                                }
                                                className="h-3.5 w-3.5 rounded accent-cyan-400"
                                            />
                                            Conceder 1 cópia inicial a todos os jogadores existentes
                                        </label>
                                    )}
                                </div>

                                {feedback && (
                                    <div
                                        className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                                            feedback.kind === 'ok'
                                                ? 'border-success/50 bg-emerald-950/60 text-success'
                                                : 'border-danger/50 bg-red-950/60 text-red-200'
                                        }`}
                                    >
                                        {feedback.text}
                                    </div>
                                )}

                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="w-full rounded-xl bg-gradient-to-r from-primary-deep to-primary py-2.5 text-sm font-bold text-ground shadow-[0_0_16px_rgba(6,182,212,0.25)] transition hover:brightness-110 disabled:opacity-50"
                                >
                                    {submitting
                                        ? 'Salvando...'
                                        : editingId !== null
                                          ? 'Salvar Alterações'
                                          : 'Criar Carta'}
                                </button>
                            </form>
                        </div>
                    </aside>
                </div>
                )}
            </div>

            <DeleteCardModal
                card={deleteTarget}
                deleting={deleting}
                onConfirm={handleConfirmDelete}
                onCancel={() => setDeleteTarget(null)}
            />
        </AppShell>
    );
}
