import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import AdminDashboard from '../pages/AdminDashboard';
import TimetableTab from '../features/admin/TimetableTab';
import FacultyDashboard from '../pages/FacultyDashboard';
import SessionSummaryDialog from '../features/faculty/SessionSummaryDialog';
import Landing from '../pages/Landing';
import Login from '../pages/Login';
import StudentDashboard from '../pages/StudentDashboard';
import DemoRolePicker from '../components/common/DemoRolePicker';
import Navbar from '../components/layout/Navbar';
import { READ_ONLY_DEMO_EVENT } from '../utils/demoData';

vi.mock('../api/axios', () => ({
    default: {
        get: vi.fn(),
        post: vi.fn(),
        put: vi.fn(),
        delete: vi.fn(),
    },
}));

vi.mock('../context/AuthContext', () => ({
    useAuth: vi.fn(),
}));

vi.mock('react-webcam', () => ({
    default: () => <div data-testid="webcam-mock" />,
}));

describe('Enhanced Dashboards', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        window.alert = vi.fn();
    });

    it('AdminDashboard shows assigned sections and resets a faculty password', async () => {
        useAuth.mockReturnValue({ user: { username: 'admin', role: 'admin' }, logoutAll: vi.fn() });
        api.get.mockImplementation((url) => {
            if (url === '/students/') return Promise.resolve({ data: [] });
            if (url === '/sections/') {
                return Promise.resolve({ data: [{ id: 1, name: 'CSE-A', academic_year: '2025-26' }] });
            }
            if (url === '/users/') {
                return Promise.resolve({
                    data: [{ id: 7, username: 'prof_rao', role: 'faculty', section_ids: [1] }],
                });
            }
            return Promise.resolve({ data: [] });
        });
        api.post.mockResolvedValue({ data: { message: 'Password reset successfully' } });

        render(
            <MemoryRouter>
                <AdminDashboard />
            </MemoryRouter>,
        );

        await waitFor(() => expect(screen.getByText('Faculty')).toBeInTheDocument());
        fireEvent.click(screen.getByRole('tab', { name: /faculty/i }));

        expect(screen.getByText('prof_rao')).toBeInTheDocument();
        expect(screen.getByText('CSE-A')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Reset Password' }));
        expect(screen.getByText(/Set a new password for/i)).toBeInTheDocument();

        fireEvent.change(screen.getByLabelText('New Password'), { target: { value: 'TempPass123!' } });
        fireEvent.click(screen.getByRole('button', { name: 'Reset Password' }));

        await waitFor(() =>
            expect(api.post).toHaveBeenCalledWith('/users/7/reset-password', {
                new_password: 'TempPass123!',
                force_first_login: true,
            }),
        );
    });

    it('FacultyDashboard loads past sessions in Past Sessions tab', async () => {
        useAuth.mockReturnValue({ user: { username: 'prof', role: 'faculty' }, logoutAll: vi.fn() });
        api.get.mockImplementation((url) => {
            if (url === '/sections/') {
                return Promise.resolve({ data: [{ id: 1, name: 'IT-A', academic_year: '2025-26' }] });
            }
            if (url === '/attendance/sessions') {
                return Promise.resolve({
                    data: [
                        {
                            session_id: '2026-12-19T09:00:00Z',
                            section_id: 1,
                            section_name: 'IT-A',
                            started_at: '2026-12-19T09:00:00',
                            present_count: 18,
                            total_students: 20,
                        },
                    ],
                });
            }
            return Promise.resolve({ data: [] });
        });

        render(
            <MemoryRouter>
                <FacultyDashboard />
            </MemoryRouter>,
        );

        await waitFor(() => expect(screen.getByRole('tab', { name: /past sessions/i })).toBeInTheDocument());
        fireEvent.click(screen.getByRole('tab', { name: /past sessions/i }));

        await waitFor(() => expect(screen.getByText('2026-12-19T09:00:00Z')).toBeInTheDocument());
        expect(screen.getByText('18 / 20')).toBeInTheDocument();

        // Single-section faculty defaults Past Sessions to that section and last 30 days
        expect(api.get).toHaveBeenCalledWith(
            '/attendance/sessions',
            expect.objectContaining({
                params: expect.objectContaining({
                    section_id: 1,
                    start_date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
                    end_date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
                }),
            }),
        );
    });

    it('StudentDashboard passes date filters when Apply is clicked', async () => {
        useAuth.mockReturnValue({ user: { username: 'CS24201', role: 'student' }, logoutAll: vi.fn() });
        api.get.mockResolvedValue({ data: [] });

        render(
            <MemoryRouter>
                <StudentDashboard />
            </MemoryRouter>,
        );

        await waitFor(() => expect(screen.getByText('Recent Activity')).toBeInTheDocument());

        expect(api.get).toHaveBeenCalledWith('/attendance/my-logs', {
            params: {
                start_date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
                end_date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
            },
        });

        fireEvent.change(screen.getByLabelText('Start Date'), { target: { value: '2026-01-01' } });
        fireEvent.change(screen.getByLabelText('End Date'), { target: { value: '2026-01-31' } });
        fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

        await waitFor(() =>
            expect(api.get).toHaveBeenCalledWith('/attendance/my-logs', {
                params: { start_date: '2026-01-01', end_date: '2026-01-31' },
            }),
        );
    });

    it('StudentDashboard aligns overall stats with Attendance by Subject total row', async () => {
        useAuth.mockReturnValue({ user: { username: 'CS24001', role: 'student' }, logoutAll: vi.fn() });
        api.get.mockImplementation((url) => {
            if (url === '/attendance/my-logs') {
                return Promise.resolve({
                    data: [
                        {
                            session_id: '2026-12-19T13:55:29.345Z',
                            subject: null,
                            timestamp: '2026-12-19T19:25:40.676613',
                            status: 'Excused',
                            confidence: 1.0,
                        },
                    ],
                });
            }
            if (url === '/attendance/my-summary') {
                return Promise.resolve({
                    data: [
                        {
                            subject: 'Data Structures',
                            total_sessions: 2,
                            attended_count: 0,
                            attendance_percentage: 0.0,
                        },
                        {
                            subject: 'General',
                            total_sessions: 4,
                            attended_count: 1,
                            attendance_percentage: 25.0,
                        },
                    ],
                });
            }
            return Promise.resolve({ data: [] });
        });

        render(
            <MemoryRouter>
                <StudentDashboard />
            </MemoryRouter>,
        );

        await waitFor(() => expect(screen.getByText('Attendance by Subject')).toBeInTheDocument());
        expect(screen.getByText('Total')).toBeInTheDocument();
        expect(screen.getByText('1 / 6')).toBeInTheDocument();
        expect(screen.getAllByText('16.7%').length).toBeGreaterThanOrEqual(2);
        expect(screen.getByText('1 total')).toBeInTheDocument();

        fireEvent.change(screen.getByPlaceholderText('Search subject'), { target: { value: 'General' } });
        expect(screen.getByText('1 of 1')).toBeInTheDocument();
    });

    it('Navbar opens Account Profile dialog directly and exposes 1-click Logout button', async () => {
        const logoutAll = vi.fn();
        useAuth.mockReturnValue({
            user: { username: 'prof_sharma', full_name: 'Dr. Rajesh Sharma', role: 'faculty' },
            logoutAll,
        });
        api.get.mockResolvedValue({ data: [] });

        render(
            <MemoryRouter>
                <StudentDashboard />
            </MemoryRouter>,
        );

        await waitFor(() => expect(screen.getByText('Dr. Rajesh Sharma')).toBeInTheDocument());
        fireEvent.click(screen.getByRole('button', { name: 'Logout' }));
        expect(logoutAll).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole('button', { name: 'Account profile' }));
        expect(await screen.findByText('Account Profile')).toBeInTheDocument();
        expect(screen.getByText('prof_sharma')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Change Password' })).toBeInTheDocument();
    });

    it('Login Forgot Password flow requests and resets password via OTP', async () => {
        useAuth.mockReturnValue({ login: vi.fn(), logout: vi.fn() });
        api.post.mockResolvedValue({ data: { message: 'OTP sent' } });

        render(
            <MemoryRouter>
                <Login />
            </MemoryRouter>,
        );

        fireEvent.click(screen.getByRole('button', { name: 'Forgot Password?' }));
        expect(screen.getByText('Reset Password via OTP')).toBeInTheDocument();

        const dialog = screen.getByRole('dialog');
        fireEvent.change(dialog.querySelector('input[type="text"]'), { target: { value: 'CS24101' } });
        fireEvent.change(dialog.querySelector('input[type="email"]'), { target: { value: 'stu@example.com' } });
        fireEvent.click(screen.getByRole('button', { name: 'Send OTP' }));

        await waitFor(() =>
            expect(api.post).toHaveBeenCalledWith('/auth/request-otp', {
                username: 'CS24101',
                email: 'stu@example.com',
            }),
        );

        await waitFor(() => expect(screen.getByLabelText('6-digit OTP')).toBeInTheDocument());
        fireEvent.change(screen.getByLabelText('6-digit OTP'), { target: { value: '123456' } });
        fireEvent.change(screen.getByLabelText('New Password'), { target: { value: 'NewPass123!' } });
        fireEvent.click(screen.getByRole('button', { name: 'Reset Password' }));

        await waitFor(() =>
            expect(api.post).toHaveBeenCalledWith('/auth/reset-password-otp', {
                username: 'CS24101',
                otp: '123456',
                new_password: 'NewPass123!',
            }),
        );
    });

    it('AdminDashboard Analytics tab renders defaulter rate and sends alerts', async () => {
        useAuth.mockReturnValue({ user: { username: 'admin', role: 'admin' }, logoutAll: vi.fn() });
        api.get.mockImplementation((url) => {
            if (url === '/sections/') {
                return Promise.resolve({ data: [{ id: 1, name: 'CSE-A', academic_year: '2025-26' }] });
            }
            if (url === '/attendance/analytics') {
                return Promise.resolve({
                    data: {
                        threshold: 75,
                        defaulters_count: 1,
                        students: [
                            {
                                student_id: 1,
                                name: 'Asha',
                                roll_number: 'R1',
                                section_name: 'CSE-A',
                                total_sessions: 4,
                                present_count: 2,
                                late_count: 0,
                                attended_count: 2,
                                attendance_percentage: 50.0,
                                below_threshold: true,
                            },
                        ],
                    },
                });
            }
            return Promise.resolve({ data: [] });
        });

        render(
            <MemoryRouter>
                <AdminDashboard />
            </MemoryRouter>,
        );

        await waitFor(() => expect(screen.getByRole('tab', { name: /analytics/i })).toBeInTheDocument());
        fireEvent.click(screen.getByRole('tab', { name: /analytics/i }));

        await waitFor(() => expect(screen.getByText('50.0%')).toBeInTheDocument());
        expect(screen.getByText('Below Target')).toBeInTheDocument();
    });

    it('Landing renders public ClassGlance overview with Sign in CTA', () => {
        useAuth.mockReturnValue({ user: null });

        render(
            <MemoryRouter>
                <Landing />
            </MemoryRouter>,
        );

        expect(screen.getByText(/Classroom attendance from a/i)).toBeInTheDocument();
        expect(screen.getByText('One system, three views')).toBeInTheDocument();
        expect(screen.getAllByRole('link', { name: /sign in/i }).length).toBeGreaterThanOrEqual(2);
    });

    it('Landing header and footer link home, the source code, the author and the demo', () => {
        useAuth.mockReturnValue({ user: null });

        render(
            <MemoryRouter>
                <Landing />
            </MemoryRouter>,
        );

        expect(screen.getByRole('link', { name: /ClassGlance home/i })).toHaveAttribute('href', '/');
        const repo = 'https://github.com/ayyappareddynandipati/classglance';
        const githubLinks = screen.getAllByRole('link', { name: /source code on GitHub/i });
        expect(githubLinks.length).toBe(2);
        githubLinks.forEach((link) => {
            expect(link).toHaveAttribute('href', repo);
            expect(link).toHaveAttribute('target', '_blank');
            expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
        });
        expect(screen.getByRole('link', { name: /LinkedIn/i })).toHaveAttribute(
            'href',
            'https://www.linkedin.com/in/ayyappareddynandipati/',
        );
        expect(screen.getByRole('link', { name: /Portfolio/i })).toHaveAttribute(
            'href',
            'https://ayyappareddy.vercel.app',
        );
        expect(screen.getByRole('link', { name: /API docs/i })).toHaveAttribute(
            'href',
            `${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/docs`,
        );
        expect(screen.getByText(/Built by Ayyappa Reddy Nandipati/i)).toBeInTheDocument();
        expect(screen.getByText(/MIT License/i)).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /Try the live demo/i })).toHaveAttribute('href', '#try-demo');
        expect(document.getElementById('try-demo')).not.toBeNull();
    });

    it('Landing hides the closing demo button for a signed-in user', () => {
        useAuth.mockReturnValue({ user: { username: 'admin', role: 'admin' } });

        render(
            <MemoryRouter>
                <Landing />
            </MemoryRouter>,
        );

        expect(screen.queryByRole('link', { name: /Try the live demo/i })).toBeNull();
        expect(screen.getAllByRole('link', { name: /Open Dashboard/i }).length).toBeGreaterThanOrEqual(2);
    });

    it('AdminDashboard loads Timetable and Audit Log tabs', async () => {
        useAuth.mockReturnValue({ user: { username: 'admin', role: 'admin' }, logoutAll: vi.fn() });
        api.get.mockImplementation((url) => {
            if (url === '/timetable/') {
                return Promise.resolve({
                    data: [
                        {
                            id: 1,
                            section_id: 1,
                            section_name: 'CSE-A',
                            subject: 'CS301',
                            day_of_week: 'Monday',
                            start_time: '09:00',
                            end_time: '10:00',
                            faculty_username: 'prof',
                        },
                    ],
                });
            }
            if (url === '/audit-logs/') {
                return Promise.resolve({
                    data: [
                        {
                            id: 1,
                            actor_username: 'admin',
                            action: 'password_reset',
                            target: 'prof',
                            details: 'force_first_login=True',
                            created_at: '2026-12-19T10:00:00',
                        },
                    ],
                });
            }
            return Promise.resolve({ data: [] });
        });

        render(
            <MemoryRouter>
                <AdminDashboard />
            </MemoryRouter>,
        );

        await waitFor(() => expect(screen.getByRole('tab', { name: /timetable/i })).toBeInTheDocument());
        fireEvent.click(screen.getByRole('tab', { name: /timetable/i }));
        await waitFor(() => expect(screen.getByText('CS301')).toBeInTheDocument());

        fireEvent.click(screen.getByRole('tab', { name: /audit log/i }));
        await waitFor(() => expect(screen.getByText('Password Reset')).toBeInTheDocument());
        expect(screen.getByText('All Actions')).toBeInTheDocument();
        expect(api.get).toHaveBeenCalledWith('/audit-logs/', {
            params: {
                start_date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
                end_date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
            },
        });

        fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'prof' } });
        fireEvent.change(screen.getByLabelText('Start Date'), { target: { value: '2026-12-01' } });
        fireEvent.change(screen.getByLabelText('End Date'), { target: { value: '2026-12-19' } });
        fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

        await waitFor(() =>
            expect(api.get).toHaveBeenCalledWith('/audit-logs/', {
                params: { search: 'prof', start_date: '2026-12-01', end_date: '2026-12-19' },
            }),
        );
    });

    it('FacultyDashboard Requests tab approves student leave request', async () => {
        useAuth.mockReturnValue({ user: { username: 'prof', role: 'faculty' }, logoutAll: vi.fn() });
        api.get.mockImplementation((url) => {
            if (url === '/sections/') {
                return Promise.resolve({ data: [{ id: 1, name: 'IT-A', academic_year: '2025-26' }] });
            }
            if (url === '/attendance/requests') {
                return Promise.resolve({
                    data: [
                        {
                            id: 9,
                            student_name: 'Asha',
                            roll_number: 'R1',
                            section_name: 'IT-A',
                            session_id: '2026-12-19',
                            subject: 'CS301',
                            request_type: 'leave',
                            reason: 'Medical',
                            status: 'Pending',
                        },
                    ],
                });
            }
            return Promise.resolve({ data: [] });
        });
        api.put.mockResolvedValue({ data: { message: 'Request approved' } });

        render(
            <MemoryRouter>
                <FacultyDashboard />
            </MemoryRouter>,
        );

        await waitFor(() => expect(screen.getByRole('tab', { name: /requests/i })).toBeInTheDocument());
        fireEvent.click(screen.getByRole('tab', { name: /requests/i }));
        await waitFor(() => expect(screen.getByText('Medical')).toBeInTheDocument());

        fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
        await waitFor(() => expect(api.put).toHaveBeenCalledWith('/attendance/requests/9', { status: 'Approved' }));
    });

    it('AdminDashboard supports bulk CSV/Excel import for Sections and Faculty', async () => {
        useAuth.mockReturnValue({ user: { username: 'admin', role: 'admin' }, logoutAll: vi.fn() });
        api.get.mockResolvedValue({ data: [] });
        api.post.mockResolvedValue({
            data: { message: 'Imported 2 section(s), skipped 0', created_count: 2, skipped_count: 0, errors: [] },
        });

        render(
            <MemoryRouter>
                <AdminDashboard />
            </MemoryRouter>,
        );

        await waitFor(() => expect(screen.getByRole('tab', { name: /sections/i })).toBeInTheDocument());
        fireEvent.click(screen.getByRole('tab', { name: /sections/i }));

        fireEvent.click(screen.getByRole('button', { name: 'Import CSV / Excel' }));
        expect(screen.getByText('Import Sections (CSV / Excel)')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Download Sample CSV' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Download Sample Excel (.xlsx)' })).toBeInTheDocument();

        const fileInput = document.querySelector('input[type="file"]');
        const csvFile = new File(['name,academic_year\nCSE-A,2026-2027\n'], 'sections.csv', { type: 'text/csv' });
        fireEvent.change(fileInput, { target: { files: [csvFile] } });
        fireEvent.click(screen.getByRole('button', { name: 'Import' }));

        await waitFor(() => expect(api.post).toHaveBeenCalledWith('/sections/import', expect.any(FormData)));
    });

    it('SessionSummaryDialog toggles Present/Absent lists and edits student attendance', async () => {
        const onUpdateStatus = vi.fn().mockResolvedValue(true);
        let filter = 'absent';
        const setSummaryFilter = vi.fn((next) => {
            filter = next;
        });

        const summary = {
            message: 'Session completed.',
            present_students: [{ id: 10, roll_number: 'CS24002', name: 'Ananya Rao' }],
            absent_students: [{ id: 11, roll_number: 'CS24001', name: 'Aarav Sharma' }],
        };

        const { rerender } = render(
            <SessionSummaryDialog
                open
                onClose={vi.fn()}
                sessionSummary={summary}
                summaryFilter={filter}
                setSummaryFilter={setSummaryFilter}
                onUpdateStatus={onUpdateStatus}
            />,
        );

        expect(screen.getByText('Absent Students')).toBeInTheDocument();
        expect(screen.getByText('Aarav Sharma')).toBeInTheDocument();

        // 1-click Mark All Present on Absent list
        fireEvent.click(screen.getByRole('button', { name: 'Mark All Present' }));
        await waitFor(() =>
            expect(onUpdateStatus).toHaveBeenCalledWith(
                { id: 11, roll_number: 'CS24001', name: 'Aarav Sharma' },
                'Present',
            ),
        );

        // Click Present stat card -> switches to Present list
        fireEvent.click(screen.getByRole('button', { name: 'Show Present Students (1)' }));
        expect(setSummaryFilter).toHaveBeenCalledWith('present');

        rerender(
            <SessionSummaryDialog
                open
                onClose={vi.fn()}
                sessionSummary={summary}
                summaryFilter="present"
                setSummaryFilter={setSummaryFilter}
                onUpdateStatus={onUpdateStatus}
            />,
        );
        expect(screen.getByText('Present Students')).toBeInTheDocument();
        expect(screen.getByText('Ananya Rao')).toBeInTheDocument();

        // 1-click toggle beside student name
        fireEvent.click(screen.getByRole('button', { name: 'Mark Ananya Rao Absent' }));

        await waitFor(() =>
            expect(onUpdateStatus).toHaveBeenCalledWith(
                { id: 10, roll_number: 'CS24002', name: 'Ananya Rao' },
                'Absent',
            ),
        );
    });

    it('FacultyDashboard demo runs the sample class photo through the no-save preview', async () => {
        useAuth.mockReturnValue({
            user: { username: 'demo_faculty', role: 'faculty', readOnly: true },
            logoutAll: vi.fn(),
        });
        api.get.mockImplementation((url) => {
            if (url === '/sections/') {
                return Promise.resolve({
                    data: [{ id: 7, name: 'Demo - 3rd Year - CSE - A', academic_year: '3rd Year' }],
                });
            }
            return Promise.resolve({ data: [] });
        });
        api.post.mockResolvedValue({
            data: {
                preview: true,
                faces: [
                    {
                        bbox: [0, 0, 10, 10],
                        status: 'Identified',
                        name: 'Aarav Sharma',
                        roll_number: 'DEMO001',
                        confidence: 0.91,
                    },
                    { bbox: [20, 0, 10, 10], status: 'Unknown', name: 'Unknown', roll_number: null, confidence: 0.1 },
                ],
            },
        });
        const fetchMock = vi
            .fn()
            .mockResolvedValue({ ok: true, blob: () => Promise.resolve(new Blob(['x'], { type: 'image/jpeg' })) });
        vi.stubGlobal('fetch', fetchMock);
        onTestFinished(() => vi.unstubAllGlobals());

        render(
            <MemoryRouter>
                <FacultyDashboard />
            </MemoryRouter>,
        );

        fireEvent.click(await screen.findByRole('button', { name: /Try on sample class photo/i }));

        expect(await screen.findByText(/Preview only — nothing was saved/i)).toBeInTheDocument();
        expect(screen.getByText(/Aarav Sharma/)).toBeInTheDocument();
        expect(fetchMock).toHaveBeenCalledWith('/demo/class-photo.jpg');
        const [url, body] = api.post.mock.calls.find(([u]) => u === '/attendance/demo-preview');
        expect(url).toBe('/attendance/demo-preview');
        expect(body.get('file')).toBeTruthy();
        expect(body.get('session_id')).toBeNull();
        expect(api.post.mock.calls.some(([u]) => u === '/attendance/recognize')).toBe(false);
    });

    it('FacultyDashboard hides the sample photo button for real faculty', async () => {
        useAuth.mockReturnValue({ user: { username: 'prof', role: 'faculty' }, logoutAll: vi.fn() });
        api.get.mockImplementation((url) =>
            Promise.resolve({
                data: url === '/sections/' ? [{ id: 1, name: 'CSE-A', academic_year: '2026-2027' }] : [],
            }),
        );

        render(
            <MemoryRouter>
                <FacultyDashboard />
            </MemoryRouter>,
        );

        await waitFor(() => expect(screen.getByText(/Camera is off/i)).toBeInTheDocument());
        expect(screen.queryByRole('button', { name: /Try on sample class photo/i })).not.toBeInTheDocument();
    });

    it('FacultyDashboard keeps webcam off until Start Session and turns it off on Stop Session', async () => {
        useAuth.mockReturnValue({ user: { username: 'prof', role: 'faculty' }, logoutAll: vi.fn() });
        api.get.mockImplementation((url) => {
            if (url === '/sections/') {
                return Promise.resolve({ data: [{ id: 1, name: 'CSE-A', academic_year: '2026-2027' }] });
            }
            return Promise.resolve({ data: [] });
        });
        api.post.mockResolvedValue({
            data: { message: 'Session completed.', present_students: [], absent_students: [] },
        });

        render(
            <MemoryRouter>
                <FacultyDashboard />
            </MemoryRouter>,
        );

        await waitFor(() => expect(screen.getByText(/Camera is off/i)).toBeInTheDocument());
        expect(screen.queryByTestId('webcam-mock')).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: /start session/i }));
        expect(screen.getByTestId('webcam-mock')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: /stop session/i }));
        await waitFor(() => expect(screen.queryByTestId('webcam-mock')).not.toBeInTheDocument());
        expect(screen.getByText(/Camera is off/i)).toBeInTheDocument();
    });

    it('FacultyDashboard pre-fills Subject/Course from timetable and keeps Camera selectable', async () => {
        useAuth.mockReturnValue({ user: { username: 'prof', role: 'faculty' }, logoutAll: vi.fn() });
        Object.defineProperty(navigator, 'mediaDevices', {
            configurable: true,
            value: {
                enumerateDevices: vi.fn().mockResolvedValue([
                    { kind: 'videoinput', deviceId: 'cam-1', label: 'Integrated Webcam' },
                    { kind: 'videoinput', deviceId: 'cam-2', label: 'External USB Camera' },
                ]),
                addEventListener: vi.fn(),
                removeEventListener: vi.fn(),
            },
        });
        api.get.mockImplementation((url) => {
            if (url === '/sections/') {
                return Promise.resolve({
                    data: [
                        {
                            id: 1,
                            name: '3rd Year - CSE - A',
                            academic_year: '3rd Year',
                            branch: 'CSE',
                            section_code: 'A',
                        },
                        {
                            id: 2,
                            name: '3rd Year - CSE - B',
                            academic_year: '3rd Year',
                            branch: 'CSE',
                            section_code: 'B',
                        },
                    ],
                });
            }
            if (url === '/timetable/') {
                return Promise.resolve({
                    data: [
                        {
                            id: 5,
                            section_id: 1,
                            faculty_username: 'prof',
                            subject: 'Data Structures',
                            day_of_week: 'Monday',
                            start_time: '09:00',
                            end_time: '10:00',
                        },
                        {
                            id: 6,
                            section_id: 1,
                            faculty_username: 'other_prof',
                            subject: 'Chemistry',
                            day_of_week: 'Tuesday',
                            start_time: '10:00',
                            end_time: '11:00',
                        },
                        {
                            id: 7,
                            section_id: 2,
                            faculty_username: 'prof',
                            subject: 'Operating Systems',
                            day_of_week: 'Wednesday',
                            start_time: '11:00',
                            end_time: '12:00',
                        },
                    ],
                });
            }
            return Promise.resolve({ data: [] });
        });

        render(
            <MemoryRouter>
                <FacultyDashboard />
            </MemoryRouter>,
        );

        await waitFor(() => expect(screen.getByLabelText('Subject / Course')).toHaveValue('Data Structures'));
        expect(screen.getByText('Integrated Webcam')).toBeInTheDocument();

        // Only prof's subjects for selected section 1 appear (not Chemistry for other_prof or OS for section 2)
        fireEvent.mouseDown(screen.getByLabelText('Subject / Course'));
        expect(screen.getByRole('option', { name: 'Data Structures' })).toBeInTheDocument();
        expect(screen.queryByRole('option', { name: 'Chemistry' })).not.toBeInTheDocument();
        expect(screen.queryByRole('option', { name: 'Operating Systems' })).not.toBeInTheDocument();
    });

    it('FacultyDashboard switches right panel on Students Detected and Total Logs clicks and returns to Attendance Log', async () => {
        useAuth.mockReturnValue({ user: { username: 'prof', role: 'faculty' }, logoutAll: vi.fn() });
        api.get.mockResolvedValue({ data: [] });

        render(
            <MemoryRouter>
                <FacultyDashboard />
            </MemoryRouter>,
        );

        await waitFor(() => expect(screen.getByText('Attendance Log')).toBeInTheDocument());

        fireEvent.click(screen.getByRole('button', { name: 'View Students Detected list' }));
        expect(screen.getByText('No students detected')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'View Total Logs list' }));
        expect(screen.getByText('No logs recorded')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Attendance Log' }));
        expect(screen.getByText('No attendance records')).toBeInTheDocument();
    });

    it('AdminDashboard filters Students, Sections, and Faculty tabs via dropdown filters', async () => {
        useAuth.mockReturnValue({ user: { username: 'admin', role: 'admin' }, logoutAll: vi.fn() });
        api.get.mockImplementation((url) => {
            if (url === '/sections/') {
                return Promise.resolve({
                    data: [
                        {
                            id: 1,
                            name: '3rd Year - CSE - A',
                            academic_year: '3rd Year',
                            branch: 'CSE',
                            section_code: 'A',
                        },
                        {
                            id: 2,
                            name: '2nd Year - ECE - B',
                            academic_year: '2nd Year',
                            branch: 'ECE',
                            section_code: 'B',
                        },
                    ],
                });
            }
            if (url === '/students/') {
                return Promise.resolve({
                    data: [
                        { id: 1, name: 'Aarav Sharma', roll_number: 'R1', section_id: 1, embeddings: [{ id: 1 }] },
                        { id: 2, name: 'Meera Nair', roll_number: 'R2', section_id: 2, embeddings: [] },
                    ],
                });
            }
            if (url === '/users/') {
                return Promise.resolve({
                    data: [
                        { id: 10, username: 'prof_cse', full_name: 'Prof CSE', role: 'faculty', section_ids: [1] },
                        { id: 11, username: 'prof_none', full_name: 'Prof None', role: 'faculty', section_ids: [] },
                    ],
                });
            }
            return Promise.resolve({ data: [] });
        });

        render(
            <MemoryRouter>
                <AdminDashboard />
            </MemoryRouter>,
        );

        await waitFor(() => expect(screen.getByText('Aarav Sharma')).toBeInTheDocument());
        expect(screen.getByText('Meera Nair')).toBeInTheDocument();

        // Filter Students by Face Status = Pending
        fireEvent.mouseDown(screen.getByText('All Statuses'));
        fireEvent.click(screen.getByRole('option', { name: 'Pending' }));
        await waitFor(() => expect(screen.queryByText('Aarav Sharma')).not.toBeInTheDocument());
        expect(screen.getByText('Meera Nair')).toBeInTheDocument();

        // Filter Sections by Branch = ECE
        fireEvent.click(screen.getByRole('tab', { name: /sections/i }));
        fireEvent.mouseDown(screen.getByText('All Branches'));
        fireEvent.click(screen.getByRole('option', { name: 'ECE' }));
        await waitFor(() => expect(screen.queryByText('3rd Year - CSE - A')).not.toBeInTheDocument());
        expect(screen.getByText('2nd Year - ECE - B')).toBeInTheDocument();

        // Filter Faculty by Assigned Section = No sections assigned
        fireEvent.click(screen.getByRole('tab', { name: /faculty/i }));
        fireEvent.mouseDown(screen.getByRole('combobox'));
        fireEvent.click(screen.getByRole('option', { name: 'No sections assigned' }));
        await waitFor(() => expect(screen.queryByText('Prof CSE')).not.toBeInTheDocument());
        expect(screen.getByText('Prof None')).toBeInTheDocument();
    });

    it('TimetableTab filters slots by subject, day, section, and faculty', () => {
        const slots = [
            {
                id: 1,
                section_id: 1,
                section_name: '3rd Year - CSE - A',
                faculty_id: 10,
                faculty_username: 'prof_sharma',
                subject: 'Data Structures',
                day_of_week: 'Monday',
                start_time: '09:00',
                end_time: '10:00',
            },
            {
                id: 2,
                section_id: 2,
                section_name: '3rd Year - CSE - B',
                faculty_id: 11,
                faculty_username: 'prof_mehta',
                subject: 'Database Systems',
                day_of_week: 'Tuesday',
                start_time: '10:00',
                end_time: '11:00',
            },
        ];

        render(
            <TimetableTab
                sections={[
                    { id: 1, name: '3rd Year - CSE - A' },
                    { id: 2, name: '3rd Year - CSE - B' },
                ]}
                faculty={[
                    { id: 10, username: 'prof_sharma', full_name: 'Dr. Rajesh Sharma' },
                    { id: 11, username: 'prof_mehta', full_name: 'Prof. Priya Mehta' },
                ]}
                timetableSlots={slots}
                newSlot={{
                    section_id: '',
                    faculty_id: '',
                    subject: '',
                    day_of_week: 'Monday',
                    start_time: '09:00',
                    end_time: '10:00',
                }}
                setNewSlot={vi.fn()}
                handleCreateTimetableSlot={vi.fn()}
                handleDeleteTimetableSlot={vi.fn()}
                onOpenImport={vi.fn()}
            />,
        );

        expect(screen.getByText('Data Structures')).toBeInTheDocument();
        expect(screen.getByText('Database Systems')).toBeInTheDocument();

        fireEvent.change(screen.getByPlaceholderText('Search subject'), { target: { value: 'Database' } });
        expect(screen.queryByText('Data Structures')).not.toBeInTheDocument();
        expect(screen.getByText('Database Systems')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
        expect(screen.getByText('Data Structures')).toBeInTheDocument();

        fireEvent.mouseDown(screen.getByText('All Days'));
        fireEvent.click(screen.getByRole('option', { name: 'Tuesday' }));
        expect(screen.queryByText('Data Structures')).not.toBeInTheDocument();
        expect(screen.getByText('Database Systems')).toBeInTheDocument();
    });

    it('FacultyDashboard Requests tab filters by status and search and Analytics filters below-target defaulters', async () => {
        useAuth.mockReturnValue({ user: { username: 'prof', role: 'faculty' }, logoutAll: vi.fn() });
        api.get.mockImplementation((url) => {
            if (url === '/sections/') {
                return Promise.resolve({ data: [{ id: 1, name: '3rd Year - CSE - A' }] });
            }
            if (url === '/attendance/analytics') {
                return Promise.resolve({
                    data: {
                        threshold: 75,
                        students: [
                            {
                                student_id: 1,
                                name: 'Aarav Sharma',
                                roll_number: 'CS24001',
                                section_name: '3rd Year - CSE - A',
                                total_sessions: 10,
                                attended_count: 5,
                                late_count: 0,
                                attendance_percentage: 50,
                                below_threshold: true,
                            },
                            {
                                student_id: 2,
                                name: 'Ananya Rao',
                                roll_number: 'CS24002',
                                section_name: '3rd Year - CSE - A',
                                total_sessions: 10,
                                attended_count: 9,
                                late_count: 0,
                                attendance_percentage: 90,
                                below_threshold: false,
                            },
                        ],
                    },
                });
            }
            if (url === '/attendance/requests') {
                return Promise.resolve({
                    data: [
                        {
                            id: 1,
                            student_name: 'Aarav Sharma',
                            roll_number: 'CS24001',
                            section_name: '3rd Year - CSE - A',
                            session_id: '2026-12-19',
                            subject: 'Data Structures',
                            request_type: 'leave',
                            reason: 'Fever',
                            status: 'Pending',
                        },
                        {
                            id: 2,
                            student_name: 'Ananya Rao',
                            roll_number: 'CS24002',
                            section_name: '3rd Year - CSE - A',
                            session_id: '2026-12-18',
                            subject: 'Data Structures',
                            request_type: 'leave',
                            reason: 'Workshop',
                            status: 'Approved',
                        },
                    ],
                });
            }
            return Promise.resolve({ data: [] });
        });

        render(
            <MemoryRouter>
                <FacultyDashboard />
            </MemoryRouter>,
        );

        await waitFor(() => expect(screen.getByRole('tab', { name: /analytics/i })).toBeInTheDocument());
        fireEvent.click(screen.getByRole('tab', { name: /analytics/i }));
        await waitFor(() => expect(screen.getByText('Aarav Sharma')).toBeInTheDocument());
        expect(screen.getByText('Ananya Rao')).toBeInTheDocument();

        fireEvent.mouseDown(screen.getByText('All Students'));
        fireEvent.click(screen.getByRole('option', { name: 'Below Target' }));
        expect(screen.getByText('Aarav Sharma')).toBeInTheDocument();
        expect(screen.queryByText('Ananya Rao')).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('tab', { name: /requests/i }));
        await waitFor(() => expect(screen.getByText('Fever')).toBeInTheDocument());
        expect(screen.getByText('Workshop')).toBeInTheDocument();

        fireEvent.mouseDown(screen.getByText('All Statuses'));
        fireEvent.click(screen.getByRole('option', { name: 'Pending' }));
        expect(screen.getByText('Fever')).toBeInTheDocument();
        expect(screen.queryByText('Workshop')).not.toBeInTheDocument();
    });

    it('StudentDashboard Request Leave dialog loads classes for selected Class Date and submits selected session', async () => {
        useAuth.mockReturnValue({ user: { username: 'CS24001', role: 'student' }, logoutAll: vi.fn() });
        api.get.mockImplementation((url, config) => {
            if (url === '/attendance/my-sessions' && config?.params?.date === '2026-12-19') {
                return Promise.resolve({
                    data: [
                        {
                            session_id: 'sess-ds-1',
                            subject: 'Data Structures',
                            session_date: '2026-12-19',
                            started_at: '2026-12-19T09:00:00',
                            my_status: 'Absent',
                        },
                        {
                            session_id: 'sess-algo-2',
                            subject: 'Algorithms',
                            session_date: '2026-12-19',
                            started_at: '2026-12-19T11:00:00',
                            my_status: 'Present',
                        },
                    ],
                });
            }
            return Promise.resolve({ data: [] });
        });
        api.post.mockResolvedValue({ data: { id: 1 } });

        render(
            <MemoryRouter>
                <StudentDashboard />
            </MemoryRouter>,
        );

        await waitFor(() =>
            expect(screen.getByRole('button', { name: 'Request Leave / Correction' })).toBeInTheDocument(),
        );
        fireEvent.click(screen.getByRole('button', { name: 'Request Leave / Correction' }));

        const dialog = await screen.findByRole('dialog');
        const dateInput = dialog.querySelector('input[type="date"]');
        fireEvent.change(dateInput, { target: { value: '2026-12-19' } });

        await waitFor(() =>
            expect(api.get).toHaveBeenCalledWith('/attendance/my-sessions', { params: { date: '2026-12-19' } }),
        );

        fireEvent.mouseDown(screen.getByText('Select a class on this date'));
        fireEvent.click(screen.getByRole('option', { name: /Data Structures/i }));
        expect(screen.getByLabelText('Subject (Optional)')).toHaveValue('Data Structures');

        fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Medical appointment' } });
        fireEvent.click(screen.getByRole('button', { name: 'Submit Request' }));

        await waitFor(() =>
            expect(api.post).toHaveBeenCalledWith('/attendance/requests', {
                session_id: 'sess-ds-1',
                subject: 'Data Structures',
                request_type: 'leave',
                reason: 'Medical appointment',
            }),
        );
    });

    it('DemoRolePicker shows an error when the demo is unavailable', async () => {
        const enterDemo = vi.fn(async () => ({ success: false, error: 'unavailable' }));
        useAuth.mockReturnValue({ enterDemo });

        render(
            <MemoryRouter>
                <DemoRolePicker variant="light" />
            </MemoryRouter>,
        );

        fireEvent.click(screen.getByRole('button', { name: /Admin/i }));
        expect(await screen.findByText('The live demo is not available right now.')).toBeInTheDocument();
    });

    it('DemoRolePicker launches read-only demo session for clicked role', () => {
        const enterDemo = vi.fn(async (role) => ({ success: true, role }));
        useAuth.mockReturnValue({ enterDemo });

        render(
            <MemoryRouter>
                <DemoRolePicker variant="light" />
            </MemoryRouter>,
        );

        expect(screen.getByText(/Try the live demo/i)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /Faculty/i }));
        expect(enterDemo).toHaveBeenCalledWith('faculty');
    });

    it('Navbar renders Read-Only Demo banner, switches roles, disables password change, and shows read-only toast', async () => {
        const switchRole = vi.fn(() => true);
        useAuth.mockReturnValue({
            user: {
                username: 'demo_admin',
                full_name: 'Admin Demo',
                role: 'admin',
                readOnly: true,
            },
            logoutAll: vi.fn(),
            switchRole,
        });

        render(
            <MemoryRouter>
                <Navbar title="ClassGlance Admin" />
            </MemoryRouter>,
        );

        expect(screen.getByText(/Read-only demo mode/i)).toBeInTheDocument();
        expect(screen.getAllByRole('button', { name: 'Exit Demo' })).toHaveLength(1);
        expect(screen.queryByRole('button', { name: 'Logout' })).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Student' }));
        expect(switchRole).toHaveBeenCalledWith('student');

        fireEvent.click(screen.getByRole('button', { name: 'Account profile' }));
        expect(await screen.findByText('Account Profile')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Change Password' })).toBeDisabled();

        fireEvent(window, new CustomEvent(READ_ONLY_DEMO_EVENT));
        expect(
            await screen.findByText('Read-only demo: changes are disabled. Explore as much as you like.'),
        ).toBeInTheDocument();
    });
});
