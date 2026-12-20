import type {
    AuthResponse,
    CardPayload,
    CardsResponse,
    CollectionResponse,
    CreateCardResponse,
    NpcsResponse,
    SaveDeckResponse,
    UpdateCardResponse,
    User
} from '../types/game';
import type { DuelResultResponse, DuelSetupResponse } from '../types/duel';

const TOKEN_KEY = 'card_duel_token';

export function getToken(): string | null {
    try {
        return localStorage.getItem(TOKEN_KEY);
    } catch {
        return null;
    }
}

export function setToken(token: string | null): void {
    try {
        if (token) {
            localStorage.setItem(TOKEN_KEY, token);
        } else {
            localStorage.removeItem(TOKEN_KEY);
        }
    } catch {
        // Ignora indisponibilidade de storage
    }
}

export class ApiError extends Error {
    status: number;
    constructor(message: string, status: number) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
    }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...((options.headers as Record<string, string>) || {})
    };

    const token = getToken();
    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(path, {
        ...options,
        headers
    });

    let data: unknown = null;
    try {
        data = await res.json();
    } catch {
        data = null;
    }

    if (!res.ok) {
        const message =
            data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
                ? data.error
                : 'Erro na comunicação com o servidor.';
        throw new ApiError(message, res.status);
    }

    return data as T;
}

export const api = {
    getToken,
    setToken,

    login(payload: { username: string; password: string }): Promise<AuthResponse> {
        return request<AuthResponse>('/api/auth/login', {
            method: 'POST',
            body: JSON.stringify(payload)
        });
    },

    register(payload: {
        username: string;
        displayName: string;
        password: string;
    }): Promise<AuthResponse> {
        return request<AuthResponse>('/api/auth/register', {
            method: 'POST',
            body: JSON.stringify(payload)
        });
    },

    me(): Promise<{ user: User }> {
        return request<{ user: User }>('/api/auth/me');
    },

    changePassword(payload: {
        currentPassword: string;
        newPassword: string;
    }): Promise<AuthResponse> {
        return request<AuthResponse>('/api/auth/change-password', {
            method: 'POST',
            body: JSON.stringify(payload)
        });
    },

    getCollection(): Promise<CollectionResponse> {
        return request<CollectionResponse>('/api/me/collection');
    },

    saveDeck(items: Array<{ cardId: number; quantity: number }>): Promise<SaveDeckResponse> {
        return request<SaveDeckResponse>('/api/me/deck', {
            method: 'PUT',
            body: JSON.stringify({ items })
        });
    },

    getNpcs(): Promise<NpcsResponse> {
        return request<NpcsResponse>('/api/npcs');
    },

    getCards(includeUsage = false): Promise<CardsResponse> {
        return request<CardsResponse>(includeUsage ? '/api/cards?includeUsage=1' : '/api/cards');
    },

    createCard(payload: CardPayload): Promise<CreateCardResponse> {
        return request<CreateCardResponse>('/api/cards', {
            method: 'POST',
            body: JSON.stringify(payload)
        });
    },

    updateCard(cardId: number, payload: CardPayload): Promise<UpdateCardResponse> {
        return request<UpdateCardResponse>(`/api/cards/${encodeURIComponent(String(cardId))}`, {
            method: 'PUT',
            body: JSON.stringify(payload)
        });
    },

    deleteCard(cardId: number): Promise<{ deletedId: number }> {
        return request<{ deletedId: number }>(`/api/cards/${encodeURIComponent(String(cardId))}`, {
            method: 'DELETE'
        });
    },

    getDuelSetup(npcId: number): Promise<DuelSetupResponse> {
        return request<DuelSetupResponse>(`/api/duels/setup/${encodeURIComponent(String(npcId))}`);
    },

    reportDuelResult(payload: {
        npcId: number;
        outcome: string;
        turns: number;
        playerLp: number;
        npcLp: number;
    }): Promise<DuelResultResponse> {
        return request<DuelResultResponse>('/api/duels/result', {
            method: 'POST',
            body: JSON.stringify(payload)
        });
    }
};
