import axios from 'axios';
import { READ_ONLY_DEMO_EVENT } from '../utils/demoData';
import {
    clearAllAuthStorage,
    clearStoredActiveRole,
    getRoleFromPath,
    getStoredActiveRole,
    getStoredSessions,
    setLegacyActiveSession,
    setStoredActiveRole,
    setStoredSessions,
} from '../utils/sessionManager';

const resolveRoleContext = () => {
    const roleFromPath = getRoleFromPath(window.location.pathname);
    if (roleFromPath) return roleFromPath;
    return getStoredActiveRole();
};

const removeSessionForRole = (role) => {
    const sessions = getStoredSessions();
    const roleToRemove = role || getStoredActiveRole();

    if (roleToRemove && sessions[roleToRemove]) {
        delete sessions[roleToRemove];
    }

    setStoredSessions(sessions);

    let nextActiveRole = getStoredActiveRole();
    if (!nextActiveRole || !sessions[nextActiveRole]) {
        nextActiveRole = Object.keys(sessions)[0] || null;
    }

    if (nextActiveRole) {
        setStoredActiveRole(nextActiveRole);
        setLegacyActiveSession(sessions[nextActiveRole]);
    } else {
        clearStoredActiveRole();
        setLegacyActiveSession(null);
    }
};

const api = axios.create({
    // Set VITE_API_URL to the deployed backend URL; defaults to the local FastAPI server
    baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8000',
});

api.interceptors.request.use(
    (config) => {
        const url = config?.url || '';
        const isAuthRequest = url.includes('/auth/token');
        if (isAuthRequest) {
            return config;
        }

        const sessions = getStoredSessions();
        const role = resolveRoleContext();
        const fallbackRole = Object.keys(sessions)[0] || null;
        const activeRole = role && sessions[role] ? role : fallbackRole;
        const activeSession = activeRole ? sessions[activeRole] : null;
        const token = activeSession?.token || null;

        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }

        return config;
    },
    (error) => Promise.reject(error),
);

api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error?.response?.status === 403 && error?.response?.data?.readOnly) {
            window.dispatchEvent(new CustomEvent(READ_ONLY_DEMO_EVENT));
        }
        if (error?.response?.status === 403 && error?.response?.data?.passwordChangeRequired) {
            // An admin reset this password while the user was signed in: sign in again and choose a new one.
            removeSessionForRole(resolveRoleContext());
            if (window.location.pathname !== '/login') {
                window.location.href = '/login';
            }
        }
        if (error?.response?.status === 401) {
            const activeSession = getStoredSessions()[resolveRoleContext()];
            if (activeSession?.readOnly) {
                // A demo login the server no longer accepts: drop all demo sessions and start over from home.
                clearAllAuthStorage();
                if (window.location.pathname !== '/') {
                    window.location.href = '/';
                }
                return Promise.reject(error);
            }
            removeSessionForRole(resolveRoleContext());
            if (window.location.pathname !== '/login') {
                window.location.href = '/login';
            }
        }
        return Promise.reject(error);
    },
);

export default api;
