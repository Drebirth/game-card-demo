import type { DuelState } from '../types/duel';

const PVP_ACTIVE_KEY = 'card_duel_pvp_active';

let pendingMatchState: DuelState | null = null;

export function getPvpActiveFlag(): boolean {
    try {
        return sessionStorage.getItem(PVP_ACTIVE_KEY) === '1';
    } catch {
        return false;
    }
}

export function setPvpActiveFlag(active: boolean): void {
    try {
        if (active) {
            sessionStorage.setItem(PVP_ACTIVE_KEY, '1');
        } else {
            sessionStorage.removeItem(PVP_ACTIVE_KEY);
        }
    } catch {
        // Ignora indisponibilidade de storage
    }
}

export function setPendingMatchState(state: DuelState | null): void {
    pendingMatchState = state;
}

export function consumePendingMatchState(): DuelState | null {
    const current = pendingMatchState;
    pendingMatchState = null;
    return current;
}
