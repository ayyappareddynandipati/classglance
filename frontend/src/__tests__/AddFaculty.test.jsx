import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import api from '../api/axios';
import AddFacultyDialog from '../features/admin/AddFacultyDialog';

vi.mock('../api/axios', () => ({ default: { post: vi.fn() } }));

const onCreated = vi.fn();
const open = (taken = []) =>
    render(<AddFacultyDialog open onClose={vi.fn()} sections={[]} takenUsernames={taken} onCreated={onCreated} />);
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => vi.clearAllMocks());

it('fills in the login from the name and shows it once after saving', async () => {
    api.post.mockResolvedValue({ data: { username: 'rajesh.kumar2' } });
    open(['rajesh.kumar']);
    fireEvent.click(screen.getByRole('button', { name: 'Create Faculty' }));
    expect(screen.getByText('Username is required')).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
    type('Full Name', 'Dr. Rajesh Kumar');
    expect(screen.queryByText('Username is required')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Username *')).toHaveValue('rajesh.kumar2');
    const password = screen.getByLabelText('First Password *').value;
    expect(password).toBe('Faculty@123');

    fireEvent.click(screen.getByRole('button', { name: 'Create Faculty' }));
    expect(await screen.findByText('Faculty login created')).toBeInTheDocument();
    expect(screen.getByText('rajesh.kumar2')).toBeInTheDocument();
    expect(screen.getByText(password)).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith(
        '/users/',
        expect.objectContaining({
            username: 'rajesh.kumar2',
            password,
            role: 'faculty',
            full_name: 'Dr. Rajesh Kumar',
        }),
    );
    expect(onCreated).toHaveBeenCalled();
});

it('keeps what the admin typed when the name changes', () => {
    open();
    type('Full Name', 'Rajesh Kumar');
    type('Username *', 'hod.cse');
    type('First Password *', 'Own@123');
    type('Full Name', 'Rajesh Reddy');
    expect(screen.getByLabelText('Username *')).toHaveValue('hod.cse');
    expect(screen.getByLabelText('First Password *')).toHaveValue('Own@123');
});

it('shows why a login was refused and keeps the form', async () => {
    api.post.mockRejectedValue({ response: { data: { detail: 'Username already registered' } } });
    open();
    type('Full Name', 'Rajesh Kumar');
    fireEvent.click(screen.getByRole('button', { name: 'Create Faculty' }));
    expect(await screen.findByText('Username already registered')).toBeInTheDocument();
    expect(screen.getByLabelText('Full Name')).toHaveValue('Rajesh Kumar');
});
