import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import Landing from '../pages/Landing';

vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: null, startDemo: vi.fn() }) }));

it('labels the session preview as an example, not real results', () => {
    render(
        <MemoryRouter>
            <Landing />
        </MemoryRouter>,
    );
    const preview = screen.getByRole('figure', { name: /example/i });
    expect(within(preview).getByText('42 / 45')).toBeInTheDocument();
    expect(within(preview).getByText('Example')).toBeInTheDocument();
    expect(screen.queryByText('Wrong matches')).not.toBeInTheDocument();
});
