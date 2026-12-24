import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import api from '../api/axios';
import FacultyDashboard from '../pages/FacultyDashboard';

const webcamProps = vi.hoisted(() => vi.fn());
vi.mock('react-webcam', () => ({
    default: (props) => {
        webcamProps(props);
        return <div data-testid="webcam" />;
    },
}));
vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('../context/AuthContext', () => ({
    useAuth: () => ({ user: { username: 'prof', role: 'faculty' }, logoutAll: vi.fn() }),
}));

// The face boxes are drawn from the camera's own size, so the picture sent must have that size too.
// Without this the boxes land away from the faces.
it('sends camera pictures at the full size of the camera', async () => {
    api.get.mockImplementation((url) =>
        Promise.resolve({ data: url === '/sections/' ? [{ id: 1, name: 'CSE-A' }] : [] }),
    );
    render(
        <MemoryRouter>
            <FacultyDashboard />
        </MemoryRouter>,
    );
    const start = await screen.findByRole('button', { name: /start session/i });
    await waitFor(() => expect(start).toBeEnabled());
    fireEvent.click(start);
    expect(screen.getByTestId('webcam')).toBeInTheDocument();
    expect(webcamProps).toHaveBeenLastCalledWith(expect.objectContaining({ forceScreenshotSourceSize: true }));
});
