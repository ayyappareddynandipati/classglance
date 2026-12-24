export const SESSION_STORAGE_KEY = 'auth_sessions_v1';
export const ACTIVE_ROLE_STORAGE_KEY = 'active_role_v1';

export const ROLE_HOME_PATH = {
    admin: '/admin',
    faculty: '/faculty',
    student: '/student',
};

const LEGACY_KEYS = ['token', 'role', 'username', 'first_login'];

const safeParse = (value, fallback) => {
    try {
        return JSON.parse(value);
    } catch {
        return fallback;
    }
};

const decodeTokenPayload = (token) => {
    try {
        const parts = token.split('.');
        if (parts.length < 2) return null;
        return JSON.parse(atob(parts[1]));
    } catch {
        return null;
    }
};

export const isTokenExpired = (token) => {
    const payload = decodeTokenPayload(token);
    if (!payload || !payload.exp) {
        return true;
    }
    return payload.exp * 1000 <= Date.now();
};

export const getRoleFromPath = (pathname = '') => {
    if (pathname.startsWith('/admin')) return 'admin';
    if (pathname.startsWith('/faculty')) return 'faculty';
    if (pathname.startsWith('/student')) return 'student';
    return null;
};

// Real logins live in localStorage: every tab shares them and they survive closing the browser.
// Demo logins live in sessionStorage: they belong to one tab and end when it is closed.
// While a tab has a demo login (even an expired one), it never reads or changes the real logins.
export const isDemoTab = () => sessionStorage.getItem(SESSION_STORAGE_KEY) !== null;

export const clearDemoStorage = () => {
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
    sessionStorage.removeItem(ACTIVE_ROLE_STORAGE_KEY);
};

const tabStorage = () => (isDemoTab() ? sessionStorage : localStorage);

const readSessions = (storage) => {
    const raw = safeParse(storage.getItem(SESSION_STORAGE_KEY), {});
    const sessions = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const isDemoStorage = storage === sessionStorage;

    const validSessions = {};
    let oldDemoFound = false;
    for (const [role, session] of Object.entries(sessions)) {
        if (!session || typeof session !== 'object') continue;
        // Earlier versions saved demo logins next to the real ones. Drop them.
        if (session.readOnly && !isDemoStorage) {
            oldDemoFound = true;
            continue;
        }
        if (!session.token || !session.username) continue;
        if (isTokenExpired(session.token)) continue;

        validSessions[role] = {
            token: session.token,
            username: session.username,
            role,
            first_login: Boolean(session.first_login),
            ...(session.full_name ? { full_name: session.full_name } : {}),
            ...(session.readOnly ? { readOnly: true } : {}),
        };
    }

    if (JSON.stringify(validSessions) !== JSON.stringify(sessions)) {
        storage.setItem(SESSION_STORAGE_KEY, JSON.stringify(validSessions));
    }
    if (oldDemoFound) {
        clearLegacySession();
        if (!validSessions[storage.getItem(ACTIVE_ROLE_STORAGE_KEY)]) storage.removeItem(ACTIVE_ROLE_STORAGE_KEY);
    }

    return validSessions;
};

/** The logins this tab uses: its demo logins, or the real ones. */
export const getStoredSessions = () => readSessions(tabStorage());

/** The real logins, also while this tab shows the demo. */
export const getRealSessions = () => readSessions(localStorage);

export const setStoredSessions = (sessions) => {
    const isDemo = Object.values(sessions || {}).some((session) => session?.readOnly);
    (isDemo ? sessionStorage : localStorage).setItem(SESSION_STORAGE_KEY, JSON.stringify(sessions || {}));
};

export const getStoredActiveRole = () => tabStorage().getItem(ACTIVE_ROLE_STORAGE_KEY);

export const setStoredActiveRole = (role) => {
    if (!role) {
        clearStoredActiveRole();
        return;
    }
    tabStorage().setItem(ACTIVE_ROLE_STORAGE_KEY, role);
};

export const clearStoredActiveRole = () => {
    tabStorage().removeItem(ACTIVE_ROLE_STORAGE_KEY);
};

export const setLegacyActiveSession = (session) => {
    if (session?.readOnly) return; // only real logins use these keys
    if (!session) {
        clearLegacySession();
        return;
    }

    localStorage.setItem('token', session.token);
    localStorage.setItem('role', session.role);
    localStorage.setItem('username', session.username);
    localStorage.setItem('first_login', String(Boolean(session.first_login)));
};

export const clearLegacySession = () => {
    LEGACY_KEYS.forEach((key) => localStorage.removeItem(key));
};

export const clearAllAuthStorage = () => {
    localStorage.removeItem(SESSION_STORAGE_KEY);
    clearStoredActiveRole();
    clearLegacySession();
};
