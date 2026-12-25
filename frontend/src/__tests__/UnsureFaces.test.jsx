import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../api/axios';
import FeedbackProvider from '../components/common/FeedbackProvider';
import { useAuth } from '../context/AuthContext';
import FacultyDashboard from '../pages/FacultyDashboard';

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('../context/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('react-webcam', () => ({ default: () => <div /> }));

const unsureFace = {
    bbox: [0, 0, 60, 60],
    status: 'Unknown',
    confidence: 0.33,
    suggestion: {
        student: { id: 5, name: 'Ravi', roll_number: 'R5' },
        photo: 'data:image/jpeg;base64,AAAA',
    },
};

describe('Faces the app is not sure about', () => {
    let logs;
    let manualMark;

    beforeEach(() => {
        vi.clearAllMocks();
        logs = [];
        manualMark = () => {
            logs = [{ student_id: 5, student_name: 'Ravi', roll_number: 'R5', status: 'Present' }];
            return Promise.resolve({ data: {} });
        };
        useAuth.mockReturnValue({ user: { username: 'prof', role: 'faculty' }, logoutAll: vi.fn() });
        api.get.mockImplementation((url) => {
            if (url === '/sections/') return Promise.resolve({ data: [{ id: 1, name: 'CSE-A' }] });
            if (url.startsWith('/attendance/logs/')) return Promise.resolve({ data: logs });
            return Promise.resolve({ data: [] });
        });
        api.post.mockImplementation((url) =>
            url === '/attendance/manual' ? manualMark() : Promise.resolve({ data: { faces: [unsureFace] } }),
        );
    });

    const uploadPhoto = async (container) => {
        const count = api.post.mock.calls.length;
        fireEvent.change(container.querySelector('input[type="file"]'), {
            target: { files: [new File(['x'], 'class.jpg', { type: 'image/jpeg' })] },
        });
        await waitFor(() => expect(api.post.mock.calls.length).toBeGreaterThan(count));
    };

    const openWithUnsureFace = async () => {
        const { container } = render(
            <MemoryRouter>
                <FeedbackProvider>
                    <FacultyDashboard />
                </FeedbackProvider>
            </MemoryRouter>,
        );
        await waitFor(() => expect(screen.getByRole('button', { name: /start session/i })).toBeEnabled());
        await uploadPhoto(container);
        expect(await screen.findByText('Is this Ravi?')).toBeInTheDocument();
        return container;
    };

    it('marks the student Present when the teacher says yes', async () => {
        await openWithUnsureFace();
        expect(screen.getByAltText('Face to check for Ravi')).toHaveAttribute('src', unsureFace.suggestion.photo);

        fireEvent.click(screen.getByRole('button', { name: 'Yes, this is Ravi' }));

        await waitFor(() => expect(screen.queryByText('Is this Ravi?')).not.toBeInTheDocument());
        expect(api.post).toHaveBeenCalledWith(
            '/attendance/manual',
            expect.objectContaining({ section_id: 1, student_id: 5, status: 'Present' }),
        );
    });

    it('marks nobody and does not ask again when the teacher says no', async () => {
        const container = await openWithUnsureFace();
        fireEvent.click(screen.getByRole('button', { name: 'No, this is not Ravi' }));
        expect(screen.queryByText('Is this Ravi?')).not.toBeInTheDocument();

        await uploadPhoto(container);
        await waitFor(() => expect(screen.getByRole('button', { name: /stop session/i })).toBeInTheDocument());
        expect(screen.queryByText('Is this Ravi?')).not.toBeInTheDocument();
        expect(api.post.mock.calls.some(([url]) => url === '/attendance/manual')).toBe(false);
    });

    it('keeps the question when saving fails', async () => {
        manualMark = () => Promise.reject(new Error('offline'));
        await openWithUnsureFace();
        fireEvent.click(screen.getByRole('button', { name: 'Yes, this is Ravi' }));
        expect(await screen.findByText('Failed to update attendance')).toBeInTheDocument();
        expect(screen.getByText('Is this Ravi?')).toBeInTheDocument();
    });

    it('clears the questions when the session stops', async () => {
        await openWithUnsureFace();
        fireEvent.click(screen.getByRole('button', { name: /stop session/i }));
        await waitFor(() => expect(screen.queryByText('Is this Ravi?')).not.toBeInTheDocument());
    });

    it('shows the live demo an unsure label without Yes and No buttons', async () => {
        useAuth.mockReturnValue({
            user: { username: 'demo_faculty', role: 'faculty', readOnly: true },
            logoutAll: vi.fn(),
        });
        const { container } = render(
            <MemoryRouter>
                <FacultyDashboard />
            </MemoryRouter>,
        );
        await waitFor(() => expect(screen.getByRole('button', { name: /start session/i })).toBeEnabled());
        await uploadPhoto(container);
        expect(await screen.findByText('Not sure: Ravi?')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /this is Ravi/ })).not.toBeInTheDocument();
    });
});
