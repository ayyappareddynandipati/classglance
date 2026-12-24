import axios from 'axios';
import { READ_ONLY_DEMO_EVENT } from '../utils/demoData';
import {
    clearDemoStorage,
    clearStoredActiveRole,
    getRoleFromPath,
    getStoredActiveRole,
    getStoredSessions,
    isDemoTab,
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
        // Remember who asked: by the time the answer comes, this tab may have changed between demo and real login.
        config.sentByDemo = !isAuthRequest && isDemoTab();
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
        const demoTab = isDemoTab();
        const sentByDemo = error?.config?.sentByDemo ?? demoTab;
        if (demoTab || sentByDemo) {
            // A demo login the server no longer accepts: end the demo and start over from home.
            // Nothing else here may end a login: a wrong password on the sign-in form is not a reason
            // to stop the demo, and a demo must never sign out a real login.
            if (error?.response?.status === 401 && demoTab && sentByDemo) {
                clearDemoStorage();
                if (window.location.pathname !== '/') {
                    window.location.href = '/';
                }
            }
            return Promise.reject(error);
        }
        if (error?.response?.status === 403 && error?.response?.data?.passwordChangeRequired) {
            // An admin reset this password while the user was signed in: sign in again and choose a new one.
            removeSessionForRole(resolveRoleContext());
            if (window.location.pathname !== '/login') {
                window.location.href = '/login';
            }
        }
        if (error?.response?.status === 401) {
            removeSessionForRole(resolveRoleContext());
            if (window.location.pathname !== '/login') {
                window.location.href = '/login';
            }
        }
        return Promise.reject(error);
    },
);

export default api;
