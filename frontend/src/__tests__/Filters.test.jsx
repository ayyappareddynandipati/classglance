import { act, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../api/axios';
import AdminDashboard from '../pages/AdminDashboard';
import FacultyDashboard from '../pages/FacultyDashboard';
import StudentDashboard from '../pages/StudentDashboard';

configure({ asyncUtilTimeout: 10000 });

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('../context/AuthContext', () => ({
    useAuth: () => ({ user: { username: 'someone', role: 'admin' }, logoutAll: vi.fn() }),
}));
vi.mock('react-webcam', () => ({ default: () => <div /> }));

const RANGE_ERROR = 'The start date must be on or before the end date.';
const session = (id, subject) => ({
    session_id: id,
    section_id: 1,
    section_name: 'CSE-A',
    subject,
    started_at: '2026-12-23T09:00:00',
    present_count: 1,
    total_students: 2,
});

let answers; // url -> function(params) giving the reply
const calls = (url) => api.get.mock.calls.filter(([u]) => u === url).map(([, config]) => config?.params);
const open = async (Page, tab) => {
    render(
        <MemoryRouter>
            <Page />
        </MemoryRouter>,
    );
    if (tab) fireEvent.click(await screen.findByRole('tab', { name: tab }));
};
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
    vi.clearAllMocks();
    answers = { '/sections/': () => [{ id: 1, name: 'CSE-A', academic_year: '3rd Year' }] };
    api.get.mockImplementation(async (url, config) => ({ data: (await answers[url]?.(config?.params)) ?? [] }));
});

describe('Filters work by themselves', () => {
    it.each([
        ['past sessions', FacultyDashboard, 'Past Sessions', '/attendance/sessions'],
        ['audit log', AdminDashboard, 'Audit Log', '/audit-logs/'],
        ['student record', StudentDashboard, null, '/attendance/my-logs'],
    ])('%s: a date loads at once, wrong dates load nothing and say why', async (_, Page, tab, url) => {
        await open(Page, tab);
        await waitFor(() => expect(calls(url)).toHaveLength(1));
        expect(await screen.findByLabelText('Start Date')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /^(Apply|Clear)$/ })).not.toBeInTheDocument();

        type('Start Date', '2026-12-10');
        type('End Date', '2026-12-20');
        await waitFor(() =>
            expect(calls(url).at(-1)).toMatchObject({ start_date: '2026-12-10', end_date: '2026-12-20' }),
        );

        const before = calls(url).length;
        type('Start Date', '2026-12-24');
        expect(await screen.findByText(RANGE_ERROR)).toBeInTheDocument();
        expect(calls(url)).toHaveLength(before);

        fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
        await waitFor(() => expect(calls(url)).toHaveLength(before + 1));
        expect(calls(url).at(-1)).not.toHaveProperty('start_date');
        expect(screen.queryByText(RANGE_ERROR)).not.toBeInTheDocument();
    });

    it('audit search waits for a pause in typing and sends one request', async () => {
        await open(AdminDashboard, 'Audit Log');
        await waitFor(() => expect(calls('/audit-logs/')).toHaveLength(1));
        for (const text of ['p', 'pr', 'prof']) type('Search', text);
        expect(calls('/audit-logs/')).toHaveLength(1);
        await waitFor(() => expect(calls('/audit-logs/')).toHaveLength(2));
        expect(calls('/audit-logs/')[1]).toMatchObject({ search: 'prof' });
    });

    it('an old slow reply does not replace the newer result', async () => {
        let sendOld;
        answers['/attendance/sessions'] = ({ start_date }) => {
            if (start_date === '2026-12-01') return new Promise((resolve) => (sendOld = resolve));
            return start_date === '2026-12-02' ? [session('new', 'New result')] : [];
        };
        await open(FacultyDashboard, 'Past Sessions');
        await screen.findByLabelText('Start Date');
        type('Start Date', '2026-12-01');
        await waitFor(() => expect(sendOld).toBeTypeOf('function'));
        type('Start Date', '2026-12-02');
        expect(await screen.findByText('New result')).toBeInTheDocument();
        await act(async () => sendOld([session('old', 'Old result')]));
        expect(screen.queryByText('Old result')).not.toBeInTheDocument();
        expect(screen.getByText('New result')).toBeInTheDocument();
    });

    it('the analytics threshold loads after a pause and must be from 1 to 100', async () => {
        await open(AdminDashboard, 'Analytics');
        await waitFor(() => expect(calls('/attendance/analytics')).toHaveLength(1));
        type('Threshold %', '');
        expect(screen.getByLabelText('Threshold %')).toHaveValue(null);
        expect(screen.getByText('Enter a number from 1 to 100')).toBeInTheDocument();
        type('Threshold %', '60');
        await waitFor(() => expect(calls('/attendance/analytics')).toHaveLength(2));
        expect(calls('/attendance/analytics')[1]).toMatchObject({ threshold: 60 });
        fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
        expect(screen.getByLabelText('Threshold %')).toHaveValue(75);
    });

    it.each(['Students', 'Sections', 'Faculty', 'Timetable'])('the %s tab has a Reset button', async (tab) => {
        await open(AdminDashboard, tab);
        const search = await screen.findByPlaceholderText(/^Search/);
        fireEvent.change(search, { target: { value: 'zzz' } });
        fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
        expect(search).toHaveValue('');
    });
});

it('Past Sessions shows a readable session and still sends the stored code', async () => {
    const id = new Date(2026, 11, 23, 9, 0).toISOString();
    answers['/attendance/sessions'] = () => [session(id, 'DBMS')];
    await open(FacultyDashboard, 'Past Sessions');
    expect((await screen.findAllByText(/^23\/12\/2026, 0?9:00\sam$/i)).length).toBeGreaterThan(0);
    expect(screen.queryByText(id)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^View Logs/ }));
    await waitFor(() => expect(api.get).toHaveBeenCalledWith(`/attendance/logs/${id}`));
});
