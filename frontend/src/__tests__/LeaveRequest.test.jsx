import { configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import api from '../api/axios';
import StudentDashboard from '../pages/StudentDashboard';
import { formatLocalDate } from '../utils/dateRange';

configure({ asyncUtilTimeout: 10000 });

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('../context/AuthContext', () => ({
    useAuth: () => ({ user: { username: 'CS1', role: 'student' }, logoutAll: vi.fn() }),
}));

const CLASSES = [
    { session_id: 's-new', subject: 'DBMS', session_date: '2026-12-20', started_at: '2026-12-20T09:00:00' },
    { session_id: 's-old', subject: 'Maths', session_date: '2026-12-18', started_at: '2026-12-18T09:00:00' },
];
let classes;

beforeEach(() => {
    vi.clearAllMocks();
    classes = CLASSES;
    api.get.mockImplementation(async (url, config) => {
        const date = config?.params?.date;
        if (url !== '/attendance/my-sessions') return { data: [] };
        return { data: classes.filter((c) => !date || c.session_date === date) };
    });
    api.post.mockResolvedValue({ data: { id: 1 } });
});

const openDialog = async () => {
    render(
        <MemoryRouter>
            <StudentDashboard />
        </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Request Leave / Correction' }));
    return screen.findByRole('dialog');
};
const chooseCorrection = () => {
    fireEvent.mouseDown(screen.getByRole('combobox', { name: /Request Type/ }));
    fireEvent.click(screen.getByRole('option', { name: 'Attendance Correction' }));
};
const dateBox = () => screen.getByLabelText(/^Class Date/);
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Submit Request' }));

it('leave starts today and may be in the future', async () => {
    const dialog = await openDialog();
    expect(dateBox()).toHaveValue(formatLocalDate(new Date()));
    expect(dateBox()).not.toHaveAttribute('max');
    fireEvent.change(dateBox(), { target: { value: '2027-01-05' } });
    expect(await within(dialog).findByText(/No class is recorded on 05\/01\/2027/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^Reason/), { target: { value: 'Wedding' } });
    submit();
    await waitFor(() =>
        expect(api.post).toHaveBeenCalledWith(
            '/attendance/requests',
            expect.objectContaining({ session_id: '2027-01-05', request_type: 'leave', reason: 'Wedding' }),
        ),
    );
});

it('correction starts on the latest class and offers past dates only', async () => {
    await openDialog();
    chooseCorrection();
    await waitFor(() => expect(dateBox()).toHaveValue('2026-12-20'));
    expect(dateBox()).toHaveAttribute('max', formatLocalDate(new Date()));
    fireEvent.change(screen.getByLabelText(/^Reason/), { target: { value: 'I was there' } });
    submit();
    await waitFor(() =>
        expect(api.post).toHaveBeenCalledWith(
            '/attendance/requests',
            expect.objectContaining({ session_id: 's-new', request_type: 'correction' }),
        ),
    );
});

it('a correction date without a class says what to do next', async () => {
    await openDialog();
    chooseCorrection();
    await waitFor(() => expect(dateBox()).toHaveValue('2026-12-20'));
    fireEvent.change(dateBox(), { target: { value: '2026-12-19' } });
    expect(
        await screen.findByText('No class on 19/12/2026. Choose another date. Your latest class was on 20/12/2026.'),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^Reason/), { target: { value: 'I was there' } });
    submit();
    expect(api.post).not.toHaveBeenCalled();
});

it('a student without any class is told that there is nothing to correct', async () => {
    classes = [];
    await openDialog();
    chooseCorrection();
    expect(await screen.findByText(/You have no past classes to correct yet/)).toBeInTheDocument();
});

it('the reason is required: the error is under the field and nothing is sent', async () => {
    await openDialog();
    expect(screen.getByLabelText('Reason *')).toBeRequired();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Submit Request' })).toBeEnabled());
    submit();
    expect(await screen.findByText('Write a reason for your request')).toBeInTheDocument();
    expect(screen.getByLabelText('Reason *')).toBeInvalid();
    expect(api.post).not.toHaveBeenCalled();
});

it('a refused request keeps the form, and a double click sends it once', async () => {
    let refuse;
    api.post.mockImplementation(() => new Promise((_resolve, reject) => (refuse = reject)));
    await openDialog();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Submit Request' })).toBeEnabled());
    fireEvent.change(screen.getByLabelText(/^Reason/), { target: { value: 'Fever' } });
    submit();
    submit();
    await waitFor(() => expect(refuse).toBeTypeOf('function'));
    expect(api.post).toHaveBeenCalledTimes(1);
    refuse({ response: { status: 400, data: { detail: 'You already sent this request.' } } });
    expect(await screen.findByText('You already sent this request.')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Reason/)).toHaveValue('Fever');
});

it('leave on a day with two classes covers the whole day, or one class when chosen', async () => {
    classes = [
        CLASSES[0],
        { session_id: 's-noon', subject: 'Maths', session_date: '2026-12-20', started_at: '2026-12-20T12:00:00' },
    ];
    await openDialog();
    fireEvent.change(dateBox(), { target: { value: '2026-12-20' } });
    const classBox = await screen.findByRole('combobox', { name: /Class \/ Session/ });
    expect(classBox).toHaveTextContent('Whole day (every class)');
    fireEvent.change(screen.getByLabelText(/^Reason/), { target: { value: 'Fever' } });
    submit();
    await waitFor(() =>
        expect(api.post).toHaveBeenCalledWith(
            '/attendance/requests',
            expect.objectContaining({ session_id: '2026-12-20', request_type: 'leave' }),
        ),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Request Leave / Correction', hidden: true }));
    fireEvent.change(await screen.findByLabelText(/^Class Date/), { target: { value: '2026-12-20' } });
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: /Class \/ Session/ }));
    fireEvent.click(screen.getByRole('option', { name: /Maths/ }));
    fireEvent.change(screen.getByLabelText(/^Reason/), { target: { value: 'Fever' } });
    submit();
    await waitFor(() =>
        expect(api.post).toHaveBeenLastCalledWith(
            '/attendance/requests',
            expect.objectContaining({ session_id: 's-noon', request_type: 'leave', subject: 'Maths' }),
        ),
    );
});
