import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { api } from '../services/api';
import type { User } from '../types/game';

interface AuthContextValue {
    user: User | null;
    loading: boolean;
    login: (username: string, password: string) => Promise<User>;
    register: (username: string, displayName: string, password: string) => Promise<User>;
    logout: () => void;
    refreshUser: () => Promise<User | null>;
    setUser: (user: User | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState<boolean>(() => Boolean(api.getToken()));

    const refreshUser = useCallback(async (): Promise<User | null> => {
        if (!api.getToken()) {
            setUser(null);
            setLoading(false);
            return null;
        }
        try {
            const res = await api.me();
            setUser(res.user);
            return res.user;
        } catch {
            api.setToken(null);
            setUser(null);
            return null;
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        refreshUser();
    }, [refreshUser]);

    const login = useCallback(async (username: string, password: string): Promise<User> => {
        const res = await api.login({ username, password });
        api.setToken(res.token);
        setUser(res.user);
        return res.user;
    }, []);

    const register = useCallback(
        async (username: string, displayName: string, password: string): Promise<User> => {
            const res = await api.register({ username, displayName, password });
            api.setToken(res.token);
            setUser(res.user);
            return res.user;
        },
        []
    );

    const logout = useCallback(() => {
        api.setToken(null);
        setUser(null);
    }, []);

    const value = useMemo<AuthContextValue>(
        () => ({ user, loading, login, register, logout, refreshUser, setUser }),
        [user, loading, login, register, logout, refreshUser]
    );

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
    const ctx = useContext(AuthContext);
    if (!ctx) {
        throw new Error('useAuth deve ser utilizado dentro de AuthProvider.');
    }
    return ctx;
}
