import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import api from '../api/axios';
import AutoFaceCapture from '../features/admin/AutoFaceCapture';

vi.mock('../api/axios', () => ({ default: { post: vi.fn() } }));
vi.mock('react-webcam', async () => {
    const { forwardRef, useImperativeHandle } = await import('react');
    return {
        default: forwardRef((props, ref) => {
            useImperativeHandle(ref, () => ({ getScreenshot: () => 'data:image/jpeg;base64,AAAA' }));
            return <div data-testid="webcam" />;
        }),
    };
});

let checks;
const saves = () => api.post.mock.calls.filter(([url]) => url === '/students/7/enroll');
const tick = () => act(() => vi.advanceTimersByTimeAsync(600));
const show = (props = {}) =>
    render(
        <AutoFaceCapture
            studentId={7}
            studentName="Asha"
            replace={false}
            onBusyChange={vi.fn()}
            onSaved={vi.fn()}
            {...props}
        />,
    );

beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', () => Promise.resolve({ blob: () => Promise.resolve(new Blob(['x'])) }));
    api.post.mockReset();
    api.post.mockImplementation((url) =>
        Promise.resolve({ data: url === '/students/face-check' ? checks.shift() : { enrolled_count: 5 } }),
    );
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});
const ok = (turn) => ({ status: 'ok', turn });

it('takes five photos by itself, then saves them once', async () => {
    const onSaved = vi.fn();
    checks = [ok(0), ok(0.05), ok(0.3), ok(-0.3), ok(0)];
    show({ onSaved });
    expect(screen.queryByTestId('webcam')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    for (let i = 0; i < 5; i += 1) await tick();
    expect(screen.getByText(/Face saved for Asha/)).toBeInTheDocument();
    expect(saves()).toHaveLength(1);
    expect(saves()[0][1].getAll('files')).toHaveLength(5);
    expect(saves()[0][1].get('replace')).toBe('false');
    expect(onSaved).toHaveBeenCalledTimes(1);

    checks = [ok(0), ok(0), ok(-0.3), ok(0.3), ok(0)];
    fireEvent.click(screen.getByRole('button', { name: 'Retake' }));
    for (let i = 0; i < 5; i += 1) await tick();
    expect(saves()[1][1].get('replace')).toBe('true');
});

it('says what is wrong and does not keep that picture', async () => {
    checks = [{ status: 'too_far', turn: 0 }, { status: 'many_faces', turn: 0 }, ok(0), ok(0), ok(0.3), ok(0.3)];
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await tick();
    expect(screen.getByText('Come closer to the camera.')).toBeInTheDocument();
    await tick();
    expect(screen.getByText('Only one person please.')).toBeInTheDocument();
    for (let i = 0; i < 4; i += 1) await tick();
    // The same side twice is not the other side.
    expect(screen.getByText('Now a little to the other side')).toBeInTheDocument();
    expect(screen.getByText('Photo 3 of 5 taken')).toBeInTheDocument();
    expect(saves()).toHaveLength(0);
});

it('stops when the window is closed, and saves nothing', async () => {
    checks = Array.from({ length: 9 }, () => ok(0));
    const { unmount } = show();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await tick();
    unmount();
    const before = api.post.mock.calls.length;
    await vi.advanceTimersByTimeAsync(3000);
    expect(api.post.mock.calls.length).toBe(before);
    expect(saves()).toHaveLength(0);
});
