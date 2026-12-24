import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../api/axios';
import { AuthProvider } from '../context/AuthContext';
import DemoRolePicker from '../components/common/DemoRolePicker';
import Navbar from '../components/layout/Navbar';

const demoSession = (role, username, full_name) => ({
    access_token: `token-${role}`,
    token_type: 'bearer',
    username,
    full_name,
    role,
});

describe('Real AuthProvider read-only demo flow', () => {
    beforeEach(() => {
        localStorage.clear();
        sessionStorage.clear();
        vi.restoreAllMocks();
    });

    it('launches demo via the backend demo login, keeps readOnly + full_name, switches roles, and exits to /', async () => {
        const post = vi.spyOn(api, 'post').mockResolvedValue({
            data: {
                sessions: {
                    admin: demoSession('admin', 'demo_admin', 'Demo Admin'),
                    faculty: demoSession('faculty', 'demo_faculty', 'Dr. Rajesh Sharma'),
                    student: demoSession('student', 'DEMO001', 'Karthik Selvam'),
                },
            },
        });

        render(
            <AuthProvider>
                <MemoryRouter initialEntries={['/']}>
                    <Routes>
                        <Route path="/" element={<DemoRolePicker variant="light" />} />
                        <Route path="/admin" element={<Navbar title="Admin Dashboard" />} />
                        <Route path="/faculty" element={<Navbar title="Faculty Dashboard" />} />
                        <Route path="/student" element={<Navbar title="Student Dashboard" />} />
                    </Routes>
                </MemoryRouter>
            </AuthProvider>,
        );

        fireEvent.click(screen.getByRole('button', { name: /Admin/i }));

        expect(await screen.findByText('Admin Dashboard')).toBeInTheDocument();
        expect(post).toHaveBeenCalledWith('/auth/demo-login');
        expect(screen.getByText(/Read-only demo mode/i)).toBeInTheDocument();
        expect(screen.getByText('Demo Admin')).toBeInTheDocument();
        expect(screen.getAllByRole('button', { name: 'Exit Demo' })).toHaveLength(1);
        expect(screen.queryByRole('button', { name: 'Logout' })).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Faculty' }));
        expect(screen.getByText('Faculty Dashboard')).toBeInTheDocument();
        expect(screen.getByText('Dr. Rajesh Sharma')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Exit Demo' }));
        expect(screen.getByText(/Try the live demo/i)).toBeInTheDocument();
    });
});
