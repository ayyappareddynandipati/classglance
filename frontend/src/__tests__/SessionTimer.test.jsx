import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import api from '../api/axios';
import FacultyDashboard from '../pages/FacultyDashboard';

const cameraDrawn = vi.hoisted(() => vi.fn());
vi.mock('react-webcam', () => ({
    default: () => {
        cameraDrawn();
        return <div />;
    },
}));
vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('../context/AuthContext', () => ({
    useAuth: () => ({ user: { username: 'demo_faculty', role: 'faculty', readOnly: true }, logoutAll: vi.fn() }),
}));

const wait = (ms) => act(() => vi.advanceTimersByTimeAsync(ms));
const click = (role, name) => fireEvent.click(screen.getByRole(role, { name }));

beforeEach(async () => {
    vi.useFakeTimers();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    api.get.mockImplementation(async (url) => ({ data: url === '/sections/' ? [{ id: 1, name: 'CSE-A' }] : [] }));
    api.post.mockResolvedValue({ data: { faces: [] } });
    render(
        <MemoryRouter>
            <FacultyDashboard />
        </MemoryRouter>,
    );
    await wait(100);
    click('button', 'Start Session');
});
afterEach(() => vi.useRealTimers());

it('counts the seconds without drawing the rest of the page again', async () => {
    const before = cameraDrawn.mock.calls.length;
    await wait(3000);
    expect(screen.getByText('00:03')).toBeInTheDocument();
    expect(cameraDrawn).toHaveBeenCalledTimes(before);
});

it('goes on while another tab is open, and Stop sets it to zero', async () => {
    await wait(60_000);
    click('tab', 'Past Sessions');
    expect(screen.queryByText('01:00')).not.toBeInTheDocument();
    await wait(5000);
    click('tab', 'Live Session');
    expect(screen.getByText('01:05')).toBeInTheDocument();
    click('button', 'Stop Session');
    expect(screen.getByText('00:00')).toBeInTheDocument();
});

it('waits while a photo is shown', async () => {
    await wait(2000);
    vi.useRealTimers(); // the photo is read with the browser's own FileReader
    const upload = document.querySelector('input[type="file"]');
    fireEvent.change(upload, { target: { files: [new File(['x'], 'class.jpg', { type: 'image/jpeg' })] } });
    expect(await screen.findByAltText('Class photo being checked')).toBeInTheDocument();
    const shown = screen.getByText(/^00:0\d$/).textContent;
    await act(() => new Promise((resolve) => setTimeout(resolve, 1200)));
    expect(screen.getByText(/^00:0\d$/)).toHaveTextContent(shown);
});
