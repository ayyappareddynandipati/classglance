import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import api from '../api/axios';
import PrivateRoute from '../components/PrivateRoute';
import { AuthProvider } from '../context/AuthContext';
import Login from '../pages/Login';

const token = `x.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }))}.x`;

const saveSession = (role, first_login) => {
    localStorage.setItem(
        'auth_sessions_v1',
        JSON.stringify({ [role]: { token, username: 'newbie', role, first_login } }),
    );
    localStorage.setItem('active_role_v1', role);
};

const openPage = (path) =>
    render(
        <AuthProvider>
            <MemoryRouter initialEntries={[path]}>
                <Routes>
                    <Route path="/login" element={<Login />} />
                    <Route element={<PrivateRoute roles={['faculty']} />}>
                        <Route path="/faculty" element={<p>Faculty dashboard</p>} />
                    </Route>
                    <Route element={<PrivateRoute roles={['student']} />}>
                        <Route path="/student" element={<p>Student dashboard</p>} />
                    </Route>
                </Routes>
            </MemoryRouter>
        </AuthProvider>,
    );

beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
});

it.each(['faculty', 'student'])('opening /%s directly asks for a new password instead', async (role) => {
    saveSession(role, true);
    openPage(`/${role}`);

    expect(await screen.findByLabelText(/Current Password/)).toBeInTheDocument();
    expect(screen.queryByText(/dashboard$/)).not.toBeInTheDocument();
});

it('opens the dashboard once the first password was changed', async () => {
    saveSession('faculty', false);
    openPage('/faculty');
    expect(await screen.findByText('Faculty dashboard')).toBeInTheDocument();
});

it('Esc does not close the dialog, but Log out ends the session', async () => {
    saveSession('faculty', true);
    openPage('/faculty');
    const field = await screen.findByLabelText(/Current Password/);

    fireEvent.keyDown(field, { key: 'Escape' });
    expect(screen.getByLabelText(/Current Password/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Log out' }));
    await waitFor(() => expect(screen.queryByLabelText(/Current Password/)).not.toBeInTheDocument());
    expect(JSON.parse(localStorage.getItem('auth_sessions_v1') || '{}')).toEqual({});
});

it('drops the session when the server says the password must be changed', async () => {
    saveSession('faculty', false);
    const refuse = (config) =>
        Promise.reject({ config, response: { status: 403, data: { passwordChangeRequired: true } } });

    window.history.pushState({}, '', '/login'); // already there, so nothing navigates in the test
    await expect(api.get('/sections/', { adapter: refuse })).rejects.toBeTruthy();

    expect(JSON.parse(localStorage.getItem('auth_sessions_v1') || '{}')).toEqual({});
});
