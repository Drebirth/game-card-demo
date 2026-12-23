import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Check,
    CheckCircle2,
    Minus,
    Pencil,
    Plus,
    RotateCcw,
    Save,
    Search,
    Trash2,
    X,
    XCircle
} from 'lucide-react';
import { AppShell } from '../components/Layout/AppShell';
import { CardTile } from '../components/Cards/CardTile';
import {
    FILTER_OPTIONS,
    TYPE_SORT_ORDER,
    formatMonsterStars,
    getMonsterLevel
} from '../constants/cardsMeta';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import type { Card, CardType, CollectionEntry, DeckRules, PlayerDeckSlot } from '../types/game';

const DEFAULT_RULES: DeckRules = {
    minDeckSize: 20,
    maxDeckSize: 30,
    maxDecksPerUser: 3,
    maxCopies: 3,
    maxCopiesByRarity: { common: 3, rare: 2, epic: 1 },
    minMonsters: 8,
    maxFieldSpells: 2
};

function buildSignature(map: Map<number, number>): string {
    return Array.from(map.entries())
        .filter(([, qty]) => qty > 0)
        .sort((a, b) => a[0] - b[0])
        .map(([id, qty]) => `${id}:${qty}`)
        .join('|');
}

function entriesToMap(entries: Array<{ card: Card; quantity: number }>): Map<number, number> {
    const m = new Map<number, number>();
    for (const item of entries || []) {
        if (item.card && item.quantity > 0) {
            m.set(item.card.id, item.quantity);
        }
    }
    return m;
}

export default function DeckBuilderPage() {
    const { setUser } = useAuth();
    const [collection, setCollection] = useState<CollectionEntry[]>([]);
    const [decks, setDecks] = useState<PlayerDeckSlot[]>([]);
    const [activeDeckId, setActiveDeckId] = useState<number | null>(null);
    const [selectedDeckId, setSelectedDeckId] = useState<number | null>(null);
    const [draftMap, setDraftMap] = useState<Map<number, number>>(new Map());
    const [savedMap, setSavedMap] = useState<Map<number, number>>(new Map());
    const [savedSignature, setSavedSignature] = useState('');
    const [rules, setRules] = useState<DeckRules>(DEFAULT_RULES);

    const [activeFilter, setActiveFilter] = useState<'all' | CardType>('all');
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [slotBusy, setSlotBusy] = useState(false);
    const [feedback, setFeedback] = useState<{ text: string; kind: 'ok' | 'warn' | 'error' } | null>(null);
    const [sheetOpen, setSheetOpen] = useState(false);

    const [newDeckModalOpen, setNewDeckModalOpen] = useState(false);
    const [newDeckName, setNewDeckName] = useState('');
    const [cloneCurrent, setCloneCurrent] = useState(true);
    const [renameModalOpen, setRenameModalOpen] = useState(false);
    const [renameValue, setRenameValue] = useState('');

    const applySelectedDeck = useCallback((slot: PlayerDeckSlot | null) => {
        const nextMap = slot ? entriesToMap(slot.cards) : new Map<number, number>();
        setSelectedDeckId(slot ? slot.id : null);
        setDraftMap(nextMap);
        setSavedMap(new Map(nextMap));
        setSavedSignature(buildSignature(nextMap));
    }, []);

    const loadCollection = useCallback(async () => {
        setLoading(true);
        try {
            const res = await api.getCollection();
            setUser(res.user);
            setCollection(res.collection || []);
            setRules(res.rules || DEFAULT_RULES);
            const loadedDecks = res.decks || [];
            setDecks(loadedDecks);
            setActiveDeckId(res.activeDeckId ?? null);
            const activeSlot =
                loadedDecks.find(d => d.id === res.activeDeckId) || loadedDecks[0] || null;
            applySelectedDeck(activeSlot);
            setFeedback(null);
        } catch (err) {
            setFeedback({
                text: err instanceof Error ? err.message : 'Erro ao carregar coleção.',
                kind: 'error'
            });
        } finally {
            setLoading(false);
        }
    }, [applySelectedDeck, setUser]);

    useEffect(() => {
        loadCollection();
    }, [loadCollection]);

    const selectedDeck = useMemo(
        () => decks.find(d => d.id === selectedDeckId) || null,
        [decks, selectedDeckId]
    );

    const cardById = useMemo(() => {
        const m = new Map<number, Card>();
        for (const entry of collection) {
            m.set(entry.card.id, entry.card);
        }
        return m;
    }, [collection]);

    const filteredCollection = useMemo(() => {
        const q = search.trim().toLowerCase();
        return collection.filter(entry => {
            if (activeFilter !== 'all' && entry.card.type !== activeFilter) return false;
            if (q && !entry.card.name.toLowerCase().includes(q) && !entry.card.code.toLowerCase().includes(q)) {
                return false;
            }
            return true;
        });
    }, [collection, activeFilter, search]);

    const deckStats = useMemo(() => {
        let total = 0;
        let monsters = 0;
        let spells = 0;
        let equips = 0;
        let fields = 0;
        let traps = 0;
        let rarityViolation = false;
        const items: Array<{ card: Card; qty: number }> = [];

        for (const [cardId, qty] of draftMap.entries()) {
            if (qty <= 0) continue;
            const card = cardById.get(cardId);
            if (!card) continue;
            total += qty;
            items.push({ card, qty });
            const cap = rules.maxCopiesByRarity?.[card.rarity] ?? rules.maxCopies;
            if (qty > cap) rarityViolation = true;
            if (card.type === 'monster') monsters += qty;
            else if (card.type === 'spell') spells += qty;
            else if (card.type === 'equip') equips += qty;
            else if (card.type === 'field') fields += qty;
            else traps += qty;
        }

        items.sort((a, b) => {
            const typeDiff = (TYPE_SORT_ORDER[a.card.type] ?? 9) - (TYPE_SORT_ORDER[b.card.type] ?? 9);
            if (typeDiff !== 0) return typeDiff;
            return b.card.atk - a.card.atk || a.card.name.localeCompare(b.card.name, 'pt-BR');
        });

        return { total, monsters, spells, equips, fields, traps, rarityViolation, items };
    }, [draftMap, cardById, rules]);

    const isSizeValid = deckStats.total >= rules.minDeckSize && deckStats.total <= rules.maxDeckSize;
    const isMonstersValid = deckStats.monsters >= rules.minMonsters;
    const isFieldsValid = deckStats.fields <= rules.maxFieldSpells;
    const isRarityValid = !deckStats.rarityViolation;
    const isDeckValid = isSizeValid && isMonstersValid && isFieldsValid && isRarityValid;
    const isDirty = buildSignature(draftMap) !== savedSignature;

    const adjustCard = useCallback(
        (cardId: number, delta: number) => {
            const entry = collection.find(e => e.card.id === cardId);
            if (!entry) return;

            setDraftMap(prev => {
                const current = prev.get(cardId) || 0;
                const nextQty = current + delta;
                let total = 0;
                let fieldsCount = 0;
                for (const [id, qty] of prev.entries()) {
                    total += qty;
                    if (cardById.get(id)?.type === 'field') fieldsCount += qty;
                }

                const rarityCap = rules.maxCopiesByRarity?.[entry.card.rarity] ?? rules.maxCopies;
                if (nextQty < 0) return prev;
                if (nextQty > entry.quantity || nextQty > rarityCap) return prev;
                if (delta > 0 && total + delta > rules.maxDeckSize) return prev;
                if (delta > 0 && entry.card.type === 'field' && fieldsCount + delta > rules.maxFieldSpells) {
                    return prev;
                }

                const next = new Map(prev);
                if (nextQty === 0) next.delete(cardId);
                else next.set(cardId, nextQty);
                return next;
            });
            setFeedback(null);
        },
        [collection, cardById, rules]
    );

    function handleSelectSlot(slot: PlayerDeckSlot) {
        if (slot.id === selectedDeckId) return;
        applySelectedDeck(slot);
        setFeedback(null);
    }

    function handleDiscard() {
        setDraftMap(new Map(savedMap));
        setFeedback({ text: 'Alterações descartadas.', kind: 'warn' });
    }

    async function handleSave() {
        if (!selectedDeckId || !isDeckValid || !isDirty || saving) return;
        const items = Array.from(draftMap.entries())
            .filter(([, quantity]) => quantity > 0)
            .map(([cardId, quantity]) => ({ cardId, quantity }));

        setSaving(true);
        setFeedback(null);
        try {
            const res = await api.saveDeckCards(selectedDeckId, items);
            setDecks(res.decks || []);
            setActiveDeckId(res.activeDeckId ?? activeDeckId);
            const persisted = entriesToMap(res.deck || []);
            setDraftMap(persisted);
            setSavedMap(new Map(persisted));
            setSavedSignature(buildSignature(persisted));
            setFeedback({
                text: `Deck salvo com sucesso (${res.totalCards} cartas)!`,
                kind: 'ok'
            });
        } catch (err) {
            setFeedback({
                text: err instanceof Error ? err.message : 'Erro ao salvar deck.',
                kind: 'error'
            });
        } finally {
            setSaving(false);
        }
    }

    async function handleCreateDeck() {
        const trimmed = newDeckName.trim();
        if (trimmed.length < 2 || slotBusy) return;
        setSlotBusy(true);
        setFeedback(null);
        try {
            const res = await api.createDeck({
                name: trimmed,
                cloneFromDeckId: cloneCurrent ? selectedDeckId : null
            });
            setDecks(res.decks || []);
            setActiveDeckId(res.activeDeckId ?? activeDeckId);
            applySelectedDeck(res.deck || null);
            setNewDeckModalOpen(false);
            setNewDeckName('');
            setFeedback({ text: `Deck "${trimmed}" criado!`, kind: 'ok' });
        } catch (err) {
            setFeedback({
                text: err instanceof Error ? err.message : 'Erro ao criar deck.',
                kind: 'error'
            });
        } finally {
            setSlotBusy(false);
        }
    }

    async function handleRenameDeck() {
        const trimmed = renameValue.trim();
        if (!selectedDeckId || trimmed.length < 2 || slotBusy) return;
        setSlotBusy(true);
        setFeedback(null);
        try {
            const res = await api.renameDeck(selectedDeckId, trimmed);
            setDecks(res.decks || []);
            setRenameModalOpen(false);
            setFeedback({ text: `Deck renomeado para "${trimmed}".`, kind: 'ok' });
        } catch (err) {
            setFeedback({
                text: err instanceof Error ? err.message : 'Erro ao renomear deck.',
                kind: 'error'
            });
        } finally {
            setSlotBusy(false);
        }
    }

    async function handleActivateDeck(deckId: number) {
        if (slotBusy || deckId === activeDeckId) return;
        setSlotBusy(true);
        setFeedback(null);
        try {
            const res = await api.activateDeck(deckId);
            setDecks(res.decks || []);
            setActiveDeckId(res.activeDeckId);
            setFeedback({ text: `"${res.deck?.name || 'Deck'}" definido como Deck Ativo!`, kind: 'ok' });
        } catch (err) {
            setFeedback({
                text: err instanceof Error ? err.message : 'Erro ao ativar deck.',
                kind: 'error'
            });
        } finally {
            setSlotBusy(false);
        }
    }

    async function handleDeleteDeck(deckId: number) {
        if (slotBusy || decks.length <= 1) return;
        setSlotBusy(true);
        setFeedback(null);
        try {
            const res = await api.deleteDeck(deckId);
            const nextDecks = res.decks || [];
            setDecks(nextDecks);
            setActiveDeckId(res.activeDeckId);
            const nextSelected =
                nextDecks.find(d => d.id === res.activeDeckId) || nextDecks[0] || null;
            applySelectedDeck(nextSelected);
            setFeedback({ text: 'Slot de deck removido.', kind: 'ok' });
        } catch (err) {
            setFeedback({
                text: err instanceof Error ? err.message : 'Erro ao excluir deck.',
                kind: 'error'
            });
        } finally {
            setSlotBusy(false);
        }
    }

    const activeDeckForBadge = decks.find(d => d.id === activeDeckId);

    const deckChecklist = (
        <div className="mb-3 grid grid-cols-2 gap-1.5 text-[11px]">
            <div
                className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 font-mono ${
                    isSizeValid
                        ? 'border-success/40 bg-emerald-950/40 text-success'
                        : 'border-danger/40 bg-red-950/40 text-red-300'
                }`}
            >
                {isSizeValid ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <XCircle className="h-3.5 w-3.5 shrink-0" />}
                <span>{deckStats.total} ({rules.minDeckSize}-{rules.maxDeckSize})</span>
            </div>
            <div
                className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 font-mono ${
                    isMonstersValid
                        ? 'border-success/40 bg-emerald-950/40 text-success'
                        : 'border-danger/40 bg-red-950/40 text-red-300'
                }`}
            >
                {isMonstersValid ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <XCircle className="h-3.5 w-3.5 shrink-0" />}
                <span>Mon: {deckStats.monsters}/{rules.minMonsters}+</span>
            </div>
            <div
                className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 font-mono ${
                    isFieldsValid
                        ? 'border-success/40 bg-emerald-950/40 text-success'
                        : 'border-danger/40 bg-red-950/40 text-red-300'
                }`}
            >
                {isFieldsValid ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <XCircle className="h-3.5 w-3.5 shrink-0" />}
                <span>Campo: {deckStats.fields}/{rules.maxFieldSpells}</span>
            </div>
            <div
                className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 font-mono ${
                    isRarityValid
                        ? 'border-success/40 bg-emerald-950/40 text-success'
                        : 'border-danger/40 bg-red-950/40 text-red-300'
                }`}
            >
                {isRarityValid ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <XCircle className="h-3.5 w-3.5 shrink-0" />}
                <span>C3/R2/É1</span>
            </div>
        </div>
    );

    const deckListContent = (
        <>
            {deckChecklist}

            <p className="mb-3 font-mono text-[11px] text-on-surface-muted">
                Mon: <strong className="text-warning">{deckStats.monsters}</strong> • Mag:{' '}
                <strong className="text-primary-bright">{deckStats.spells}</strong> • Eqp:{' '}
                <strong className="text-teal-300">{deckStats.equips}</strong> • Cmp:{' '}
                <strong className="text-sky-300">{deckStats.fields}</strong> • Arm:{' '}
                <strong className="text-fuchsia-300">{deckStats.traps}</strong>
            </p>

            {deckStats.items.length === 0 ? (
                <p className="rounded-lg border border-dashed border-outline px-3 py-6 text-center text-xs text-on-surface-muted">
                    Nenhuma carta adicionada ainda. Use o botão + na coleção.
                </p>
            ) : (
                <ul className="max-h-[340px] space-y-1.5 overflow-y-auto pr-1">
                    {deckStats.items.map(({ card, qty }) => (
                        <li
                            key={card.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-outline-subtle bg-surface-slot px-2.5 py-2"
                        >
                            <div className="flex min-w-0 items-center gap-2">
                                <span className="shrink-0 text-sm">{card.icon || '✦'}</span>
                                <span className="truncate text-xs font-semibold text-on-surface">
                                    {card.name}
                                </span>
                                {card.type === 'monster' && (
                                    <span className="shrink-0 text-[10px] font-bold text-amber-300">
                                        {formatMonsterStars(getMonsterLevel(card))}
                                    </span>
                                )}
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                                <span className="rounded-full border border-outline bg-surface-elevated px-2 py-0.5 font-mono text-[11px] font-bold text-primary-bright">
                                    x{qty}
                                </span>
                                <button
                                    type="button"
                                    aria-label={`Remover uma cópia de ${card.name}`}
                                    onClick={() => adjustCard(card.id, -1)}
                                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-outline bg-surface text-on-surface transition hover:border-danger/60"
                                >
                                    <Minus className="h-3.5 w-3.5" />
                                </button>
                            </div>
                        </li>
                    ))}
                </ul>
            )}

            {feedback && (
                <div
                    className={`mt-3 rounded-lg border px-3 py-2 text-xs font-medium ${
                        feedback.kind === 'ok'
                            ? 'border-success/50 bg-emerald-950/60 text-success'
                            : feedback.kind === 'warn'
                              ? 'border-warning/50 bg-secondary-container/50 text-warning'
                              : 'border-danger/50 bg-red-950/60 text-red-200'
                    }`}
                >
                    {feedback.text}
                </div>
            )}

            {!isDeckValid && (
                <p className="mt-2 text-[11px] text-red-300">
                    Ajuste os itens em vermelho acima ({rules.minDeckSize}–{rules.maxDeckSize} cartas, {rules.minMonsters}+ monstros, máx. {rules.maxFieldSpells} campos, Comum ≤ {rules.maxCopiesByRarity.common} / Rara ≤ {rules.maxCopiesByRarity.rare} / Épica ≤ {rules.maxCopiesByRarity.epic}).
                </p>
            )}

            <div className="mt-3 flex items-center gap-2">
                {isDirty && (
                    <button
                        type="button"
                        onClick={handleDiscard}
                        className="inline-flex items-center justify-center rounded-xl border border-outline bg-surface-slot px-3 py-2.5 text-xs font-semibold text-on-surface-muted transition hover:text-on-surface"
                        title="Descartar alterações"
                    >
                        <RotateCcw className="h-4 w-4" />
                    </button>
                )}
                <button
                    type="button"
                    disabled={!isDeckValid || !isDirty || saving}
                    onClick={handleSave}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-primary-deep to-primary py-2.5 text-sm font-bold text-ground transition hover:brightness-110 disabled:opacity-45"
                >
                    <Save className="h-4 w-4" />
                    {saving ? 'Salvando...' : 'Salvar Deck'}
                </button>
            </div>
        </>
    );

    return (
        <AppShell deckCountLabel={`${activeDeckForBadge?.totalCards ?? deckStats.total}`}>
            <div className="pb-20 lg:pb-0">
                <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                        <h1 className="text-lg font-extrabold text-on-surface sm:text-xl">
                            Construtor de Deck
                        </h1>
                        <p className="text-xs text-on-surface-muted sm:text-sm">
                            {rules.minDeckSize}–{rules.maxDeckSize} cartas • Comum: {rules.maxCopiesByRarity.common} / Rara: {rules.maxCopiesByRarity.rare} / Épica: {rules.maxCopiesByRarity.epic} • Mín. {rules.minMonsters} monstros • Máx. {rules.maxFieldSpells} campos.
                        </p>
                    </div>

                    <div className="relative w-full sm:w-72">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-muted" />
                        <input
                            type="search"
                            placeholder="Buscar carta por nome..."
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            className="w-full rounded-xl border border-outline bg-surface px-9 py-2 text-base text-on-surface outline-none transition placeholder:text-on-surface-muted/60 focus:border-primary-bright sm:text-sm"
                        />
                    </div>
                </div>

                {/* Barra de Slots de Deck (até 3) */}
                <div className="neon-panel mb-4 flex flex-wrap items-center justify-between gap-2 p-2.5 sm:p-3">
                    <div className="scrollbar-none flex flex-1 items-center gap-1.5 overflow-x-auto">
                        {decks.map(slot => {
                            const isSelected = slot.id === selectedDeckId;
                            const isActive = slot.id === activeDeckId;
                            return (
                                <button
                                    key={slot.id}
                                    type="button"
                                    onClick={() => handleSelectSlot(slot)}
                                    className={`inline-flex shrink-0 items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                                        isSelected
                                            ? 'border-primary bg-primary-container/80 text-primary-bright'
                                            : 'border-outline bg-surface-slot text-on-surface-muted hover:text-on-surface'
                                    }`}
                                >
                                    <span className="max-w-[120px] truncate">{slot.name}</span>
                                    <span className="font-mono text-[10px] opacity-80">
                                        {slot.totalCards}
                                    </span>
                                    {isActive && (
                                        <span className="rounded-full border border-success/50 bg-emerald-950/70 px-1.5 py-0.5 text-[9px] font-bold uppercase text-success">
                                            Ativo
                                        </span>
                                    )}
                                </button>
                            );
                        })}

                        {decks.length < rules.maxDecksPerUser && (
                            <button
                                type="button"
                                onClick={() => {
                                    setNewDeckName(`Deck ${decks.length + 1}`);
                                    setCloneCurrent(true);
                                    setNewDeckModalOpen(true);
                                }}
                                className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-dashed border-primary/50 bg-surface-slot px-3 py-1.5 text-xs font-semibold text-primary-bright hover:border-primary"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                Novo Deck
                            </button>
                        )}
                    </div>

                    {selectedDeck && (
                        <div className="flex shrink-0 items-center gap-1.5">
                            {selectedDeck.id !== activeDeckId && (
                                <button
                                    type="button"
                                    disabled={slotBusy}
                                    onClick={() => handleActivateDeck(selectedDeck.id)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-success/50 bg-emerald-950/60 px-2.5 py-1 text-[11px] font-semibold text-success hover:brightness-110 disabled:opacity-45"
                                >
                                    <Check className="h-3.5 w-3.5" />
                                    Ativar
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => {
                                    setRenameValue(selectedDeck.name);
                                    setRenameModalOpen(true);
                                }}
                                title="Renomear deck"
                                className="inline-flex items-center gap-1 rounded-lg border border-outline bg-surface-slot px-2.5 py-1 text-[11px] font-semibold text-on-surface hover:border-primary"
                            >
                                <Pencil className="h-3 w-3" />
                                <span className="hidden sm:inline">Renomear</span>
                            </button>
                            {decks.length > 1 && (
                                <button
                                    type="button"
                                    disabled={slotBusy}
                                    onClick={() => handleDeleteDeck(selectedDeck.id)}
                                    title="Excluir slot de deck"
                                    className="inline-flex items-center gap-1 rounded-lg border border-danger/40 bg-red-950/40 px-2 py-1 text-[11px] font-semibold text-red-200 hover:border-danger disabled:opacity-45"
                                >
                                    <Trash2 className="h-3 w-3" />
                                </button>
                            )}
                        </div>
                    )}
                </div>

                {/* Filtros deslizáveis */}
                <div className="scrollbar-none mb-4 flex items-center gap-1.5 overflow-x-auto pb-1">
                    {FILTER_OPTIONS.map(opt => (
                        <button
                            key={opt.value}
                            type="button"
                            onClick={() => setActiveFilter(opt.value)}
                            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                                activeFilter === opt.value
                                    ? 'border-primary bg-primary text-ground'
                                    : 'border-outline bg-surface-slot text-on-surface-muted hover:text-on-surface'
                            }`}
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    {/* Coleção */}
                    <section className="lg:col-span-8">
                        {loading ? (
                            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                                {Array.from({ length: 8 }).map((_, i) => (
                                    <div
                                        key={i}
                                        className="h-56 animate-pulse rounded-xl border border-outline-subtle bg-surface-slot"
                                    />
                                ))}
                            </div>
                        ) : filteredCollection.length === 0 ? (
                            <div className="neon-panel px-4 py-10 text-center text-sm text-on-surface-muted">
                                Nenhuma carta encontrada com os filtros atuais.
                            </div>
                        ) : (
                            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                                {filteredCollection.map(entry => (
                                    <CardTile
                                        key={entry.card.id}
                                        card={entry.card}
                                        owned={entry.quantity}
                                        inDeck={draftMap.get(entry.card.id) || 0}
                                        rules={rules}
                                        totalDraft={deckStats.total}
                                        fieldsInDeck={deckStats.fields}
                                        onAdjust={adjustCard}
                                    />
                                ))}
                            </div>
                        )}
                    </section>

                    {/* Painel lateral fixo no Desktop */}
                    <aside className="hidden lg:col-span-4 lg:block">
                        <div className="neon-panel sticky top-20 p-4">
                            <div className="mb-2 flex items-center justify-between gap-2">
                                <h2 className="truncate text-sm font-bold uppercase tracking-wider text-on-surface">
                                    {selectedDeck ? selectedDeck.name : 'Meu Deck'}
                                </h2>
                                <span
                                    className={`shrink-0 rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums ${
                                        isDeckValid
                                            ? 'border-success/50 bg-emerald-950/60 text-success'
                                            : 'border-danger/50 bg-red-950/60 text-red-300'
                                    }`}
                                >
                                    {deckStats.total} / {rules.minDeckSize}-{rules.maxDeckSize}
                                </span>
                            </div>
                            {deckListContent}
                        </div>
                    </aside>
                </div>
            </div>

            {/* Barra fixa inferior no Mobile */}
            <div className="fixed inset-x-0 bottom-[60px] z-30 border-t border-outline bg-surface/95 px-3 py-2.5 backdrop-blur-md lg:hidden">
                <div className="mx-auto flex max-w-2xl items-center justify-between gap-2">
                    <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                            <span
                                className={`font-mono text-xs font-bold tabular-nums ${
                                    isDeckValid ? 'text-success' : 'text-red-300'
                                }`}
                            >
                                {deckStats.total} / {rules.minDeckSize}-{rules.maxDeckSize}
                            </span>
                            {isDirty && (
                                <span className="rounded-full bg-secondary-container px-1.5 py-0.5 text-[10px] font-semibold text-warning">
                                    Não salvo
                                </span>
                            )}
                        </div>
                        <p className="truncate font-mono text-[10px] text-on-surface-muted">
                            {feedback
                                ? feedback.text
                                : `M:${deckStats.monsters}/${rules.minMonsters}+ C:${deckStats.fields}/${rules.maxFieldSpells} C3/R2/É1`}
                        </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => setSheetOpen(true)}
                            className="rounded-lg border border-outline bg-surface-slot px-3 py-2 text-xs font-semibold text-on-surface"
                        >
                            Lista
                        </button>
                        <button
                            type="button"
                            disabled={!isDeckValid || !isDirty || saving}
                            onClick={handleSave}
                            className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-primary-deep to-primary px-3.5 py-2 text-xs font-bold text-ground disabled:opacity-45"
                        >
                            <Save className="h-3.5 w-3.5" />
                            {saving ? '...' : 'Salvar'}
                        </button>
                    </div>
                </div>
            </div>

            {/* Sheet Mobile com Lista + Checklist */}
            {sheetOpen && (
                <div
                    className="fixed inset-0 z-50 flex items-end bg-ground/80 backdrop-blur-sm lg:hidden"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Lista do meu deck"
                    onClick={e => {
                        if (e.target === e.currentTarget) setSheetOpen(false);
                    }}
                >
                    <div className="neon-panel safe-pb w-full rounded-b-none p-4">
                        <div className="mb-3 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <h2 className="text-sm font-bold text-on-surface">
                                    {selectedDeck ? selectedDeck.name : 'Meu Deck'}
                                </h2>
                                <span
                                    className={`rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                                        isDeckValid
                                            ? 'border-success/50 bg-emerald-950/60 text-success'
                                            : 'border-danger/50 bg-red-950/60 text-red-300'
                                    }`}
                                >
                                    {deckStats.total} / {rules.minDeckSize}-{rules.maxDeckSize}
                                </span>
                            </div>
                            <button
                                type="button"
                                aria-label="Fechar lista"
                                onClick={() => setSheetOpen(false)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-outline bg-surface-slot text-on-surface"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                        {deckListContent}
                    </div>
                </div>
            )}

            {/* Modal Criar Novo Deck */}
            {newDeckModalOpen && (
                <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-50 flex items-center justify-center bg-ground/80 p-4 backdrop-blur-sm"
                    onClick={e => {
                        if (e.target === e.currentTarget) setNewDeckModalOpen(false);
                    }}
                >
                    <div className="neon-panel w-full max-w-sm space-y-4 p-5">
                        <h3 className="text-base font-bold text-on-surface">Criar Novo Deck</h3>
                        <label className="block space-y-1">
                            <span className="text-xs font-medium text-on-surface-muted">Nome do Deck</span>
                            <input
                                type="text"
                                minLength={2}
                                maxLength={32}
                                value={newDeckName}
                                onChange={e => setNewDeckName(e.target.value)}
                                className="w-full rounded-lg border border-outline bg-surface-slot px-3 py-2 text-sm text-on-surface outline-none focus:border-primary-bright"
                            />
                        </label>
                        <label className="flex items-center gap-2 text-xs text-on-surface">
                            <input
                                type="checkbox"
                                checked={cloneCurrent}
                                onChange={e => setCloneCurrent(e.target.checked)}
                                className="h-4 w-4 rounded accent-cyan-400"
                            />
                            Copiar cartas do deck selecionado atualmente
                        </label>
                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setNewDeckModalOpen(false)}
                                className="rounded-xl border border-outline bg-surface-slot px-4 py-2 text-xs font-semibold text-on-surface-muted"
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                disabled={slotBusy || newDeckName.trim().length < 2}
                                onClick={handleCreateDeck}
                                className="rounded-xl bg-primary px-4 py-2 text-xs font-bold text-ground disabled:opacity-45"
                            >
                                Criar Deck
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal Renomear Deck */}
            {renameModalOpen && (
                <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-50 flex items-center justify-center bg-ground/80 p-4 backdrop-blur-sm"
                    onClick={e => {
                        if (e.target === e.currentTarget) setRenameModalOpen(false);
                    }}
                >
                    <div className="neon-panel w-full max-w-sm space-y-4 p-5">
                        <h3 className="text-base font-bold text-on-surface">Renomear Deck</h3>
                        <input
                            type="text"
                            minLength={2}
                            maxLength={32}
                            value={renameValue}
                            onChange={e => setRenameValue(e.target.value)}
                            className="w-full rounded-lg border border-outline bg-surface-slot px-3 py-2 text-sm text-on-surface outline-none focus:border-primary-bright"
                        />
                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setRenameModalOpen(false)}
                                className="rounded-xl border border-outline bg-surface-slot px-4 py-2 text-xs font-semibold text-on-surface-muted"
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                disabled={slotBusy || renameValue.trim().length < 2}
                                onClick={handleRenameDeck}
                                className="rounded-xl bg-primary px-4 py-2 text-xs font-bold text-ground disabled:opacity-45"
                            >
                                Salvar Nome
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </AppShell>
    );
}
