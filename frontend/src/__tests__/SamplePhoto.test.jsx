import { act, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../api/axios';
import FacultyDashboard from '../pages/FacultyDashboard';

configure({ asyncUtilTimeout: 10000 });

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('../context/AuthContext', () => ({
    useAuth: () => ({ user: { username: 'demo_faculty', role: 'faculty', readOnly: true }, logoutAll: vi.fn() }),
}));
vi.mock('react-webcam', async () => {
    const { useImperativeHandle } = await import('react');
    const Camera = ({ ref }) => {
        useImperativeHandle(ref, () => ({ getScreenshot: () => 'data:image/jpeg;base64,AAAA' }));
        return <div data-testid="webcam" />;
    };
    return { default: Camera };
});

const NAMES = ['Karthik Selvam', 'Amara Okafor', 'Rohan Malhotra', 'David Leota', 'Priya Reddy'];
const face = (name, i) => ({
    bbox: [i * 20, 0, 10, 10],
    status: 'Identified',
    name,
    roll_number: `DEMO00${i + 1}`,
    confidence: 0.9 - i / 100,
});
const FACES = NAMES.map(face);
const NOTE = 'Preview: in a real session, these students would be marked Present. Nothing was saved.';

let replies; // one { resolve } for every request to the preview, answered by the test
const answer = (i, faces = FACES) => act(async () => replies[i].resolve({ data: { preview: true, faces } }));
const sampleButton = () => screen.getByRole('button', { name: 'Try on sample class photo' });
const card = (name) => screen.getByRole('button', { name });
const log = () => screen.getByRole('region', { name: 'Attendance log' });

const openPage = async () => {
    render(
        <MemoryRouter>
            <FacultyDashboard />
        </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByRole('button', { name: 'Start Session' })).toBeEnabled());
};
const showSample = async () => {
    fireEvent.click(sampleButton());
    await waitFor(() => expect(replies).toHaveLength(1));
    await answer(0);
};

beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    replies = [];
    api.get.mockImplementation((url) =>
        Promise.resolve({ data: url === '/sections/' ? [{ id: 7, name: 'Demo - CSE - A' }] : [] }),
    );
    api.post.mockImplementation(() => new Promise((resolve) => replies.push({ resolve })));
    vi.stubGlobal(
        'fetch',
        vi.fn(async () => ({ ok: true, blob: async () => new Blob(['x'], { type: 'image/jpeg' }) })),
    );
});
afterEach(() => vi.unstubAllGlobals());

describe('Sample class photo in the demo', () => {
    it('lists the students with roll number, Present and score, and saves nothing', async () => {
        await openPage();
        await showSample();

        NAMES.forEach((name, i) => {
            const row = within(log()).getByText(name).closest('li');
            expect(row).toHaveTextContent(`DEMO00${i + 1}`);
            expect(row).toHaveTextContent('Present');
            expect(row).toHaveTextContent(`${90 - i}%`);
        });
        expect(screen.getByText(NOTE)).toBeInTheDocument();
        expect(card('View Students Detected list')).toHaveTextContent('Students Detected5');
        expect(card('View Total Logs list')).toHaveTextContent('Total Logs5 (preview)');
        expect(screen.queryByRole('button', { name: 'Export options' })).not.toBeInTheDocument();
        expect(api.post.mock.calls.map(([url]) => url)).toEqual(['/attendance/demo-preview']);
    });

    it('"Clear preview" empties the list, the counters and the photo', async () => {
        await openPage();
        await showSample();
        fireEvent.click(screen.getByRole('button', { name: 'Clear preview' }));

        expect(screen.queryByText('Karthik Selvam')).not.toBeInTheDocument();
        expect(screen.queryByText(NOTE)).not.toBeInTheDocument();
        expect(screen.queryByAltText('Uploaded Preview')).not.toBeInTheDocument();
        expect(card('View Total Logs list')).toHaveTextContent(/^Total Logs0$/);
        expect(sampleButton()).toBeEnabled();
    });

    it('starting a session clears it, and a reply that comes later is ignored', async () => {
        await openPage();
        await showSample();
        fireEvent.click(sampleButton());
        await waitFor(() => expect(replies).toHaveLength(2));
        fireEvent.click(screen.getByRole('button', { name: 'Start Session' }));
        expect(screen.queryByText('Karthik Selvam')).not.toBeInTheDocument();
        await answer(1);
        expect(screen.queryByText('Karthik Selvam')).not.toBeInTheDocument();
    });

    it('a double click sends one request', async () => {
        await openPage();
        fireEvent.click(sampleButton());
        fireEvent.click(sampleButton());
        await waitFor(() => expect(replies).toHaveLength(1));
        await answer(0);
        expect(api.post).toHaveBeenCalledTimes(1);
    });
});

describe('While a session runs', () => {
    it('the sample button stays disabled for every camera picture and works again after Stop', async () => {
        await openPage();
        const seen = [];
        const watcher = new MutationObserver(() => seen.push(sampleButton().disabled));
        fireEvent.click(screen.getByRole('button', { name: 'Start Session' }));
        expect(sampleButton()).toBeDisabled();
        expect(screen.getByText('Stop the session to try the sample photo')).toBeInTheDocument();

        watcher.observe(sampleButton(), { attributes: true });
        await waitFor(() => expect(replies).toHaveLength(1));
        await answer(0);
        await waitFor(() => expect(replies).toHaveLength(2));
        expect(sampleButton()).toBeDisabled();
        expect(seen).not.toContain(false);
        watcher.disconnect();

        fireEvent.click(screen.getByRole('button', { name: 'Stop Session' }));
        await waitFor(() => expect(sampleButton()).toBeEnabled());
        expect(screen.queryByText('Stop the session to try the sample photo')).not.toBeInTheDocument();
        await answer(1);
    });

    it('students stay listed when one picture misses them', async () => {
        await openPage();
        fireEvent.click(screen.getByRole('button', { name: 'Start Session' }));
        await waitFor(() => expect(replies).toHaveLength(1));
        await answer(0);
        await waitFor(() => expect(replies).toHaveLength(2));
        await answer(1, FACES.slice(0, 1));
        expect(within(log()).getAllByRole('listitem')).toHaveLength(5);
    });

    it('a camera reply that comes after Stop changes nothing', async () => {
        await openPage();
        fireEvent.click(screen.getByRole('button', { name: 'Start Session' }));
        await waitFor(() => expect(replies).toHaveLength(1));
        fireEvent.click(screen.getByRole('button', { name: 'Stop Session' }));
        await answer(0);
        expect(screen.queryByText('Karthik Selvam')).not.toBeInTheDocument();
        expect(card('View Total Logs list')).toHaveTextContent(/^Total Logs0$/);
    });
});
