import { configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../api/axios';
import ChangePassword from '../components/ChangePassword';
import FeedbackProvider from '../components/common/FeedbackProvider';
import AddFacultyDialog from '../features/admin/AddFacultyDialog';
import AdminDashboard from '../pages/AdminDashboard';

configure({ asyncUtilTimeout: 10000 });

vi.mock('../api/axios', () => ({
    default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));
vi.mock('../context/AuthContext', () => ({
    useAuth: () => ({ user: { username: 'admin', role: 'admin' }, logoutAll: vi.fn() }),
}));
vi.mock('react-webcam', () => ({ default: () => <div /> }));

const STUDENT = { id: 5, name: 'Asha', roll_number: 'CS1', email: '', section_id: 1, user_id: 9, embeddings: [] };
const refuse = (detail, status = 400, more = {}) => ({ response: { status, data: { detail, ...more } } });
const READ_ONLY = refuse('This is a read-only demo.', 403, { readOnly: true });

beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockImplementation(async (url) => {
        if (url === '/sections/') return { data: [{ id: 1, name: 'CSE-A', academic_year: '3rd Year' }] };
        if (url === '/students/') return { data: [STUDENT] };
        if (url === '/users/') return { data: [{ id: 7, username: 'prof', role: 'faculty', section_ids: [] }] };
        return { data: [] };
    });
    api.post.mockResolvedValue({ data: {} });
    api.put.mockResolvedValue({ data: {} });
    api.delete.mockResolvedValue({ data: {} });
});

const openAdmin = async (tab, button) => {
    render(
        <MemoryRouter>
            <FeedbackProvider>
                <AdminDashboard />
            </FeedbackProvider>
        </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole('tab', { name: tab }));
    if (!button) return null;
    fireEvent.click((await screen.findAllByRole('button', { name: button }))[0]);
    return within(await screen.findByRole('dialog'));
};
const type = (form, label, value) => fireEvent.change(form.getByLabelText(label), { target: { value } });
const press = (form, name) => fireEvent.click(form.getByRole('button', { name }));
const chooseSection = (form) => {
    fireEvent.mouseDown(form.getByRole('combobox', { name: /^Section/ }));
    fireEvent.click(screen.getByRole('option', { name: 'CSE-A' }));
};

describe('Student form', () => {
    it('marks the required fields and shows each error under its field', async () => {
        const form = await openAdmin('Students', 'Add Student');
        for (const label of ['Student Name *', 'Roll Number *']) expect(form.getByLabelText(label)).toBeRequired();
        type(form, 'Email Address', 'asha@college');
        press(form, 'Create Student');
        for (const message of [
            'Student name is required',
            'Roll number is required',
            'Choose a section',
            'Enter a valid email address, like name@college.edu',
        ]) {
            expect(await form.findByText(message)).toBeInTheDocument();
        }
        expect(form.getByLabelText('Email Address')).toHaveValue('asha@college');
        expect(api.post).not.toHaveBeenCalled();
    });

    it('shows a used roll number under the field, keeps the form, and a double click sends once', async () => {
        let answer;
        api.post.mockImplementation(() => new Promise((_resolve, reject) => (answer = reject)));
        const form = await openAdmin('Students', 'Add Student');
        type(form, 'Student Name *', 'Ravi');
        type(form, 'Roll Number *', 'CS1');
        chooseSection(form);
        press(form, 'Create Student');
        press(form, 'Create Student');
        await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
        answer(refuse('Student with this roll number already exists'));
        expect(await form.findByText('Student with this roll number already exists')).toBeInTheDocument();
        expect(form.getByLabelText('Roll Number *')).toBeInvalid();
        expect(form.getByLabelText('Student Name *')).toHaveValue('Ravi');
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('editing checks the same things', async () => {
        const form = await openAdmin('Students', /^Edit Student Info/);
        type(form, 'Student Name *', '  ');
        press(form, 'Save Changes');
        expect(await form.findByText('Student name is required')).toBeInTheDocument();
        expect(api.put).not.toHaveBeenCalled();
    });

    it('the demo keeps the form open and never says it was saved', async () => {
        api.post.mockRejectedValue(READ_ONLY);
        const form = await openAdmin('Students', 'Add Student');
        type(form, 'Student Name *', 'Ravi');
        type(form, 'Roll Number *', 'CS2');
        chooseSection(form);
        press(form, 'Create Student');
        await waitFor(() => expect(form.getByRole('button', { name: 'Create Student' })).toBeEnabled());
        expect(form.getByLabelText('Student Name *')).toHaveValue('Ravi');
        expect(screen.queryByText('Student Account Created')).not.toBeInTheDocument();
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
});

it('a student stays in the section list when the delete was refused, and is asked about once', async () => {
    api.delete.mockRejectedValue(READ_ONLY);
    const list = await openAdmin('Sections', /^View Students/);
    press(list, /^Delete Student/);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete student' }));
    await waitFor(() => expect(api.delete).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Delete student' })).not.toBeInTheDocument());
    expect(list.getByText('Asha')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('section form: year and name are required, a used name is shown under the field', async () => {
    const form = await openAdmin('Sections', 'Add Section');
    press(form, 'Create Section');
    expect(await form.findByText('Year is required')).toBeInTheDocument();
    expect(form.getByText('Enter the branch and section, or a name')).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();

    api.post.mockRejectedValue(refuse('Section with this name already exists'));
    type(form, 'Year *', '3rd Year');
    type(form, 'Branch', 'CSE');
    type(form, 'Section', 'A');
    press(form, 'Create Section');
    expect(await form.findByText('Section with this name already exists')).toBeInTheDocument();
    expect(form.getByLabelText('Combined Section Name *')).toBeInvalid();
    expect(form.getByLabelText('Combined Section Name *')).toHaveValue('3rd Year - CSE - A');
});

it('reset password: an empty password shows the error under the field', async () => {
    const form = await openAdmin('Faculty', /^Reset Password/);
    press(form, 'Reset Password');
    expect(await form.findByText('Enter a new password')).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
});

it('timetable: shows what is missing and a time clash next to the form', async () => {
    await openAdmin('Timetable');
    press(screen, 'Add Slot');
    expect(await screen.findByText('Choose a section')).toBeInTheDocument();
    expect(screen.getByText('Subject is required')).toBeInTheDocument();
    type(screen, 'Subject *', 'DBMS');
    type(screen, 'End *', '08:00');
    chooseSection(screen);
    press(screen, 'Add Slot');
    expect(await screen.findByText('The end time must be after the start time')).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();

    api.post.mockRejectedValue(refuse('This time clashes with CSE-A Maths on Monday 09:00-10:00'));
    type(screen, 'End *', '10:00');
    press(screen, 'Add Slot');
    expect(await screen.findByText(/This time clashes with CSE-A Maths/)).toBeInTheDocument();
    expect(screen.getByLabelText('Subject *')).toHaveValue('DBMS');
});

it('faculty form: shows a missing username, a wrong email and a used username under the fields', async () => {
    render(<AddFacultyDialog open onClose={vi.fn()} sections={[]} takenUsernames={[]} onCreated={vi.fn()} />);
    press(screen, 'Create Faculty');
    expect(await screen.findByText('Username is required')).toBeInTheDocument();
    type(screen, 'Full Name', 'Rajesh Kumar');
    type(screen, 'Email Address (Optional)', 'rajesh@college');
    press(screen, 'Create Faculty');
    expect(await screen.findByText('Enter a valid email address, like name@college.edu')).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();

    api.post.mockRejectedValue(refuse('Username already registered'));
    type(screen, 'Email Address (Optional)', '');
    press(screen, 'Create Faculty');
    expect(await screen.findByText('Username already registered')).toBeInTheDocument();
    expect(screen.getByLabelText('Username *')).toBeInvalid();
});

it('change password: every problem is under its own field', async () => {
    render(<ChangePassword open onClose={vi.fn()} onSuccess={vi.fn()} />);
    press(screen, 'Change Password');
    expect(await screen.findByText('Enter your current password')).toBeInTheDocument();
    type(screen, 'Current Password *', 'old-one');
    type(screen, 'New Password *', '123');
    type(screen, 'Confirm New Password *', '1234');
    press(screen, 'Change Password');
    expect(await screen.findByText('Use at least 6 characters')).toBeInTheDocument();
    expect(screen.getByText('Passwords do not match')).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();

    api.post.mockRejectedValue(refuse('Incorrect old password'));
    type(screen, 'New Password *', '123456');
    type(screen, 'Confirm New Password *', '123456');
    press(screen, 'Change Password');
    expect(await screen.findByText('Incorrect old password')).toBeInTheDocument();
    expect(screen.getByLabelText('Current Password *')).toBeInvalid();
});
