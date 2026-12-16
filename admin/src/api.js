const TOKEN_KEY = 'card_duel_token';

export function getToken() {
    try {
        return localStorage.getItem(TOKEN_KEY);
    } catch {
        return null;
    }
}

export function setToken(token) {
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

async function request(path, options = {}) {
    const headers = {
        'Content-Type': 'application/json',
        ...(options.headers || {})
    };

    const token = getToken();
    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(path, {
        method: options.method || 'GET',
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined
    });

    let data = null;
    try {
        data = await res.json();
    } catch {
        data = null;
    }

    if (!res.ok) {
        const err = new Error((data && data.error) || 'Erro na comunicação com o servidor.');
        err.status = res.status;
        throw err;
    }

    return data;
}

export const adminApi = {
    login: payload => request('/api/auth/login', { method: 'POST', body: payload }),
    me: () => request('/api/auth/me'),
    getRoles: () => request('/api/admin/roles'),
    getUsers: ({ search = '', role = 'all', status = 'all' } = {}) => {
        const params = new URLSearchParams();
        if (search) params.set('search', search);
        if (role && role !== 'all') params.set('role', role);
        if (status && status !== 'all') params.set('status', status);
        const qs = params.toString();
        return request('/api/admin/users' + (qs ? `?${qs}` : ''));
    },
    updateUserRole: (userId, role) =>
        request(`/api/admin/users/${encodeURIComponent(String(userId))}/role`, {
            method: 'PATCH',
            body: { role }
        }),
    updateUserStatus: (userId, isActive) =>
        request(`/api/admin/users/${encodeURIComponent(String(userId))}/status`, {
            method: 'PATCH',
            body: { isActive }
        }),
    resetUserPassword: (userId, payload) =>
        request(`/api/admin/users/${encodeURIComponent(String(userId))}/reset-password`, {
            method: 'POST',
            body: payload
        }),
    deleteUser: userId =>
        request(`/api/admin/users/${encodeURIComponent(String(userId))}`, {
            method: 'DELETE'
        })
};
