import React, { createContext, useState, useContext, useEffect } from 'react';
import api from '../api/axios';
import { logError } from '../utils/apiError';
import {
    clearAllAuthStorage,
    clearDemoStorage,
    clearStoredActiveRole,
    getRealSessions,
    getStoredActiveRole,
    getStoredSessions,
    isDemoTab,
    setLegacyActiveSession,
    setStoredActiveRole,
    setStoredSessions,
} from '../utils/sessionManager';

const AuthContext = createContext(null);

const getFallbackRole = (sessions, preferredRole = null) => {
    if (preferredRole && sessions[preferredRole]) return preferredRole;
    const roles = Object.keys(sessions);
    return roles.length > 0 ? roles[0] : null;
};

export const AuthProvider = ({ children }) => {
    const [sessions, setSessions] = useState({});
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    const applySessionState = (nextSessions, preferredRole = null) => {
        const safeSessions = nextSessions && typeof nextSessions === 'object' ? nextSessions : {};
        const nextRole = getFallbackRole(safeSessions, preferredRole);

        setStoredSessions(safeSessions);
        setSessions(safeSessions);

        if (nextRole) {
            const activeSession = safeSessions[nextRole];
            setStoredActiveRole(nextRole);
            setLegacyActiveSession(activeSession);
            setUser({
                username: activeSession.username,
                role: nextRole,
                first_login: Boolean(activeSession.first_login),
                ...(activeSession.full_name ? { full_name: activeSession.full_name } : {}),
                ...(activeSession.readOnly ? { readOnly: true } : {}),
            });
        } else {
            clearStoredActiveRole();
            setLegacyActiveSession(null);
            setUser(null);
        }

        return nextRole;
    };

    /** End the demo in this tab and go back to the real login, if there is one. */
    const exitDemo = () => {
        clearDemoStorage();
        applySessionState(getRealSessions(), getStoredActiveRole());
    };

    useEffect(() => {
        const storedSessions = getStoredSessions();
        if (isDemoTab() && Object.keys(storedSessions).length === 0) {
            exitDemo(); // the demo login has expired
        } else {
            // Restore this tab's demo login, or the saved real logins, once on mount
            applySessionState(storedSessions, getStoredActiveRole());
        }
        setLoading(false);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const login = async (username, password) => {
        const normalizedUsername = (username || '').trim();
        const formData = new FormData();
        formData.append('username', normalizedUsername);
        formData.append('password', password);

        try {
            const response = await api.post('/auth/token', formData);
            const { access_token, role, first_login, full_name } = response.data;

            // A real sign-in ends the demo in this tab; the demo logins are never mixed with real ones.
            const wasDemo = isDemoTab() || Boolean(user?.readOnly);
            if (wasDemo) clearDemoStorage();

            const nextSessions = {
                ...(wasDemo ? getRealSessions() : sessions),
                [role]: {
                    token: access_token,
                    username: normalizedUsername,
                    role,
                    first_login: Boolean(first_login),
                    ...(full_name ? { full_name } : {}),
                },
            };

            applySessionState(nextSessions, role);
            return { success: true, first_login: Boolean(first_login), role };
        } catch (error) {
            logError('Login failed', error);
            // 429: too many wrong passwords. The server says how long to wait.
            const message = error.response?.status === 429 ? error.response.data?.detail : undefined;
            return { success: false, message };
        }
    };

    const logout = (roleToLogout = null) => {
        if (user?.readOnly) {
            exitDemo();
            return null;
        }
        const targetRole = roleToLogout || user?.role;
        if (!targetRole) {
            clearAllAuthStorage();
            setSessions({});
            setUser(null);
            return null;
        }

        const nextSessions = { ...sessions };
        delete nextSessions[targetRole];

        const preferredRole = user?.role === targetRole ? null : user?.role;
        return applySessionState(nextSessions, preferredRole);
    };

    const logoutAll = () => {
        if (user?.readOnly) {
            exitDemo();
            return;
        }
        clearAllAuthStorage();
        setSessions({});
        setUser(null);
    };

    const switchRole = (role) => {
        if (!sessions[role]) return false;
        applySessionState(sessions, role);
        return true;
    };

    const enterDemo = async (targetRole = 'admin') => {
        try {
            const response = await api.post('/auth/demo-login');
            const demoSessions = {};
            for (const [r, s] of Object.entries(response.data?.sessions || {})) {
                demoSessions[r] = {
                    token: s.access_token,
                    username: s.username,
                    full_name: s.full_name,
                    role: r,
                    first_login: false,
                    readOnly: true,
                };
            }
            const chosenRole = demoSessions[targetRole] ? targetRole : Object.keys(demoSessions)[0];
            if (!chosenRole) return { success: false, error: 'The live demo is not available right now.' };
            applySessionState(demoSessions, chosenRole);
            return { success: true, role: chosenRole, readOnly: true };
        } catch {
            return { success: false, error: 'The live demo is not available right now.' };
        }
    };

    const hasRoleSession = (role) => Boolean(sessions[role]);
    const loggedInRoles = Object.keys(sessions);

    return (
        <AuthContext.Provider
            value={{
                user,
                login,
                logout,
                logoutAll,
                switchRole,
                enterDemo,
                exitDemo,
                hasRoleSession,
                loggedInRoles,
                sessions,
                loading,
            }}
        >
            {!loading && children}
        </AuthContext.Provider>
    );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);
