import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../api/axios';
import DemoRolePicker from '../components/common/DemoRolePicker';
import { getStoredSessions, setStoredActiveRole, setStoredSessions } from '../utils/sessionManager';

vi.mock('../context/AuthContext', () => ({ useAuth: vi.fn() }));
import { useAuth } from '../context/AuthContext';

const jwtLike = () => `x.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }))}.y`;

describe('Live demo on free hosting', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.restoreAllMocks();
    });

    it('a rejected demo login clears every demo session', async () => {
        setStoredSessions({
            admin: { token: jwtLike(), username: 'demo_admin', role: 'admin', readOnly: true },
            faculty: { token: jwtLike(), username: 'demo_faculty', role: 'faculty', readOnly: true },
        });
        setStoredActiveRole('admin');

        const rejected = api.interceptors.response.handlers[0].rejected;
        await expect(rejected({ response: { status: 401, data: {} } })).rejects.toBeTruthy();

        expect(getStoredSessions()).toEqual({});
    });

    it('tells visitors the free server may be waking up while the demo starts', async () => {
        let finish;
        const enterDemo = vi.fn(() => new Promise((resolve) => (finish = resolve)));
        useAuth.mockReturnValue({ enterDemo });

        render(
            <MemoryRouter>
                <DemoRolePicker variant="light" />
            </MemoryRouter>,
        );
        fireEvent.click(screen.getByRole('button', { name: /Faculty/i }));

        expect(await screen.findByText(/Waking up the free server/i)).toBeInTheDocument();
        await act(async () => finish({ success: false }));
        expect(screen.queryByText(/Waking up the free server/i)).not.toBeInTheDocument();
    });
});
