import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import FacultyDashboard from '../pages/FacultyDashboard';

// The camera is drawn whenever the page is drawn, so it shows if a camera picture redraws the page.
const cameraDrawn = vi.hoisted(() => vi.fn());
vi.mock('react-webcam', async () => {
    const { useImperativeHandle } = await import('react');
    const Camera = ({ ref }) => {
        cameraDrawn();
        useImperativeHandle(ref, () => ({ getCanvas: () => ({ toBlob: (done) => done(new Blob(['x'])) }) }));
        return <div />;
    };
    return { default: Camera };
});
vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('../context/AuthContext', () => ({ useAuth: vi.fn() }));

const FACE = { bbox: [10, 10, 40, 40], status: 'Identified', name: 'Asha', roll_number: 'CS1', confidence: 0.9 };
const LOG = { student_id: 5, student_name: 'Asha', roll_number: 'CS1', status: 'Present', confidence_score: 0.9 };

let faces;
let logs;
const wait = (ms) => act(() => vi.advanceTimersByTimeAsync(ms));
const pictures = () => api.post.mock.calls.length;
const startSession = async (readOnly) => {
    useAuth.mockReturnValue({ user: { username: 'prof', role: 'faculty', readOnly }, logoutAll: vi.fn() });
    render(
        <MemoryRouter>
            <FacultyDashboard />
        </MemoryRouter>,
    );
    await wait(100);
    fireEvent.click(screen.getByRole('button', { name: 'Start Session' }));
    await wait(1500); // the first picture
};

beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    faces = [];
    logs = [];
    // A new copy every time, like answers from the server
    api.get.mockImplementation(async (url) => {
        if (url === '/sections/') return { data: [{ id: 1, name: 'CSE-A' }] };
        return { data: url.startsWith('/attendance/logs/') ? structuredClone(logs) : [] };
    });
    api.post.mockImplementation(async () => ({ data: { faces: structuredClone(faces) } }));
});
afterEach(() => vi.useRealTimers());

it.each([
    ['demo, nobody in view', true, false],
    ['demo, the same student in the same place', true, true],
    ['real login, nobody in view', false, false],
    ['real login, the same student in the same place', false, true],
])('%s: only the timer is drawn again', async (_name, readOnly, inView) => {
    if (inView) {
        faces = [FACE];
        logs = [LOG];
    }
    await startSession(readOnly);
    const [drawn, sent] = [cameraDrawn.mock.calls.length, pictures()];
    await wait(4000);
    expect(pictures()).toBeGreaterThanOrEqual(sent + 4);
    expect(screen.getByText('00:05')).toBeInTheDocument();
    expect(cameraDrawn).toHaveBeenCalledTimes(drawn);
});

it.each([
    ['demo', true],
    ['real login', false],
])('%s: a student who comes into view is still shown', async (_name, readOnly) => {
    await startSession(readOnly);
    expect(screen.queryByText('Asha')).not.toBeInTheDocument();
    faces = [FACE];
    logs = [LOG];
    await wait(1000);
    expect(screen.getByText('Asha')).toBeInTheDocument();
});
