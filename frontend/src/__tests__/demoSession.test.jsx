import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../api/axios';
import Navbar from '../components/layout/Navbar';
import PrivateRoute from '../components/PrivateRoute';
import { AuthProvider } from '../context/AuthContext';
import Landing from '../pages/Landing';
import Login from '../pages/Login';

// Pages open slowly while every test file runs at once.
configure({ asyncUtilTimeout: 10000 });

const NOW = Math.floor(Date.now() / 1000); // read once, so the same name always gives the same token
const token = (name, seconds = 3600) => `x.${btoa(JSON.stringify({ sub: name, exp: NOW + seconds }))}.y`;

const DEMO_NAMES = { admin: 'Demo Admin', faculty: 'Demo Teacher', student: 'Demo Student' };
const demoLoginReply = (seconds) => ({
    data: {
        sessions: Object.fromEntries(
            Object.entries(DEMO_NAMES).map(([role, full_name]) => [
                role,
                { access_token: token(`demo_${role}`, seconds), username: `demo_${role}`, full_name, role },
            ]),
        ),
    },
});

const realSession = (role) => ({ token: token(`real_${role}`), username: `real_${role}`, role, first_login: false });
const saveRealLogin = (role) => {
    localStorage.setItem('auth_sessions_v1', JSON.stringify({ [role]: realSession(role) }));
    localStorage.setItem('active_role_v1', role);
};
const savedLogins = () => JSON.parse(localStorage.getItem('auth_sessions_v1') || '{}');

const openTab = (path = '/') =>
    render(
        <AuthProvider>
            <MemoryRouter initialEntries={[path]}>
                <Routes>
                    <Route path="/" element={<Landing />} />
                    <Route path="/login" element={<Login />} />
                    {['admin', 'faculty', 'student'].map((role) => (
                        <Route key={role} element={<PrivateRoute roles={[role]} />}>
                            <Route path={`/${role}`} element={<Navbar title={`${role} dashboard`} />} />
                        </Route>
                    ))}
                </Routes>
            </MemoryRouter>
        </AuthProvider>,
    );
// A refresh keeps the tab's sessionStorage; closing the tab throws it away.
const refresh = (path) => {
    cleanup();
    return openTab(path);
};
const closeTabAndOpenNew = (path) => {
    cleanup();
    sessionStorage.clear();
    return openTab(path);
};
const startDemo = async (label = 'Admin') => {
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${label}`) }));
    expect(await screen.findByText(/Read-only demo mode/)).toBeInTheDocument();
};
const expectSignedOutHome = () => {
    expect(screen.getAllByRole('link', { name: 'Sign in' }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: /Dashboard/ })).not.toBeInTheDocument();
    for (const label of ['Admin', 'Faculty', 'Student']) {
        expect(screen.getByRole('button', { name: new RegExp(`^${label}`) })).toBeEnabled();
    }
};

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
    vi.spyOn(api, 'post').mockResolvedValue(demoLoginReply());
});

describe('Demo login lives only in its own tab', () => {
    it('stays open after a refresh and ends when the tab is closed', async () => {
        openTab();
        await startDemo('Faculty');
        expect(savedLogins()).toEqual({});
        for (const key of ['active_role_v1', 'token', 'username']) expect(localStorage.getItem(key)).toBeNull();

        refresh('/faculty');
        expect(screen.getByText('faculty dashboard')).toBeInTheDocument();
        expect(screen.getByText('Demo Teacher')).toBeInTheDocument();

        closeTabAndOpenNew('/');
        expectSignedOutHome();
        closeTabAndOpenNew('/faculty');
        expect(screen.getByLabelText(/^Password/)).toBeInTheDocument();
    });

    it('home shows "Sign in" and the demo buttons, and "Sign in" opens the login form', async () => {
        openTab();
        await startDemo();

        refresh('/');
        expectSignedOutHome();
        fireEvent.click(screen.getAllByRole('link', { name: 'Sign in' })[0]);
        expect(await screen.findByLabelText(/^Password/)).toBeInTheDocument();
    });

    it('switches roles and leaves with Exit Demo', async () => {
        openTab();
        await startDemo();
        fireEvent.click(screen.getByRole('button', { name: 'Student' }));
        expect(await screen.findByText('student dashboard')).toBeInTheDocument();

        refresh('/student');
        expect(screen.getByText('Demo Student')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Exit Demo' }));
        await waitFor(expectSignedOutHome);

        refresh('/student');
        expect(screen.getByLabelText(/^Password/)).toBeInTheDocument();
    });

    it('an expired demo is cleared on the next visit', async () => {
        api.post.mockResolvedValue(demoLoginReply(-10));
        openTab();
        await startDemo();

        refresh('/admin');
        expect(screen.getByLabelText(/^Password/)).toBeInTheDocument();
        expect(sessionStorage.length).toBe(0);
    });
});

describe('Demo and real logins do not touch each other', () => {
    it('a demo leaves the real login saved, and Exit Demo returns to it', async () => {
        saveRealLogin('faculty');
        openTab('/login');
        await startDemo();
        expect(Object.keys(savedLogins())).toEqual(['faculty']);

        fireEvent.click(screen.getByRole('button', { name: 'Exit Demo' }));
        expect((await screen.findAllByRole('link', { name: 'Open Dashboard' })).length).toBeGreaterThan(0);
        expect(savedLogins().faculty.username).toBe('real_faculty');
    });

    it('home opens the real dashboard, not the demo one, when both logins exist', async () => {
        saveRealLogin('faculty');
        openTab('/login');
        await startDemo('Faculty');

        refresh('/');
        fireEvent.click(screen.getAllByRole('link', { name: 'Open Dashboard' })[0]);
        expect(await screen.findByText('faculty dashboard')).toBeInTheDocument();
        expect(screen.getAllByText('real_faculty').length).toBeGreaterThan(0);
        expect(screen.queryByText(/Read-only demo mode/)).not.toBeInTheDocument();
    });

    it('a real sign-in ends the demo in that tab and is remembered in new tabs', async () => {
        openTab();
        await startDemo();
        refresh('/login');
        api.post.mockResolvedValue({ data: { access_token: token('boss'), role: 'admin', first_login: false } });
        fireEvent.change(screen.getByLabelText(/^Username/), { target: { value: 'boss' } });
        fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: 'secret-1' } });
        fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));

        expect(await screen.findByText('admin dashboard')).toBeInTheDocument();
        expect(screen.queryByText(/Read-only demo mode/)).not.toBeInTheDocument();
        expect(Object.keys(savedLogins())).toEqual(['admin']);

        closeTabAndOpenNew('/');
        expect(screen.getAllByRole('link', { name: 'Open Dashboard' }).length).toBeGreaterThan(0);
    });

    it('a real login still survives a closed tab, and Logout still removes it', async () => {
        saveRealLogin('student');
        closeTabAndOpenNew('/student');
        expect(screen.getByText('student dashboard')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Logout' }));
        expect(await screen.findByLabelText(/^Password/)).toBeInTheDocument();
        expect(savedLogins()).toEqual({});
    });
});

describe('Old demo logins saved by earlier versions', () => {
    const oldDemo = (role) => ({ ...realSession(role), username: `demo_${role}`, readOnly: true });

    it('are removed, so home shows "Sign in" again', () => {
        localStorage.setItem(
            'auth_sessions_v1',
            JSON.stringify({ admin: oldDemo('admin'), student: oldDemo('student') }),
        );
        localStorage.setItem('active_role_v1', 'admin');
        localStorage.setItem('token', 'old-demo-token');
        localStorage.setItem('username', 'demo_admin');

        openTab('/');

        expectSignedOutHome();
        expect(savedLogins()).toEqual({});
        for (const key of ['active_role_v1', 'token', 'username']) expect(localStorage.getItem(key)).toBeNull();
    });

    it('are removed without touching a real login saved next to them', () => {
        localStorage.setItem(
            'auth_sessions_v1',
            JSON.stringify({ admin: oldDemo('admin'), faculty: realSession('faculty') }),
        );
        localStorage.setItem('active_role_v1', 'admin');

        openTab('/');

        expect(screen.getAllByRole('link', { name: 'Open Dashboard' })[0]).toHaveAttribute('href', '/faculty');
        expect(Object.keys(savedLogins())).toEqual(['faculty']);
        expect(localStorage.getItem('active_role_v1')).toBe('faculty');
    });
});

describe('Requests sent from a demo tab', () => {
    const sendAndGet = async (url) => {
        const adapter = vi.fn(async (config) => ({ data: {}, status: 200, headers: {}, config }));
        await api.get(url, { adapter });
        return adapter.mock.calls[0][0].headers.Authorization;
    };
    const refuse = (config) => Promise.reject({ config, response: { status: 401, data: {} } });

    beforeEach(() => window.history.pushState({}, '', '/')); // already home, so nothing navigates in the test

    it('use the demo login, even when a real login exists', async () => {
        saveRealLogin('admin');
        openTab('/login');
        await startDemo();
        expect(await sendAndGet('/sections/')).toBe(`Bearer ${token('demo_admin')}`);
    });

    it('never fall back to the real login after the demo has expired', async () => {
        saveRealLogin('admin');
        api.post.mockResolvedValue(demoLoginReply(-10));
        openTab('/login');
        await startDemo();
        expect(await sendAndGet('/sections/')).toBeUndefined();
    });

    it('a refused demo request ends only the demo', async () => {
        saveRealLogin('admin');
        openTab('/login');
        await startDemo();
        await expect(api.get('/sections/', { adapter: refuse })).rejects.toBeTruthy();
        expect(sessionStorage.length).toBe(0);
        expect(savedLogins().admin.username).toBe('real_admin');
    });

    it('a late refusal of a demo request does not sign out the real login that followed', async () => {
        openTab();
        await startDemo();
        let refuseNow;
        const pending = api.get('/sections/', {
            adapter: (config) => new Promise((_, reject) => (refuseNow = () => refuse(config).catch(reject))),
        });
        await waitFor(() => expect(refuseNow).toBeTypeOf('function'));
        sessionStorage.clear();
        saveRealLogin('admin');
        refuseNow();
        await expect(pending).rejects.toBeTruthy();
        expect(savedLogins().admin.username).toBe('real_admin');
    });

    it('a wrong password on the login form changes neither login', async () => {
        saveRealLogin('faculty');
        openTab('/login');
        await startDemo();
        const demoBefore = JSON.stringify({ ...sessionStorage });
        api.post.mockRestore();
        await expect(api.post('/auth/token', {}, { adapter: refuse })).rejects.toBeTruthy();
        expect(JSON.stringify({ ...sessionStorage })).toBe(demoBefore);
        expect(savedLogins().faculty.username).toBe('real_faculty');
    });
});
