import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import Landing from '../pages/Landing';
import { formatDateTime } from '../utils/formatDateTime';

vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: null, enterDemo: vi.fn() }) }));

const renderLanding = () =>
    render(
        <MemoryRouter>
            <Landing />
        </MemoryRouter>,
    );

it('tells visitors that the app asks the teacher about unsure faces', () => {
    renderLanding();
    expect(screen.getByText('Asks the teacher when unsure')).toBeInTheDocument();
});

it('explains the steps without model jargon', () => {
    renderLanding();
    expect(screen.queryByText(/cosine similarity|embeddings|ONNX|landmarks/i)).not.toBeInTheDocument();
});

it('links to the API docs in the footer', () => {
    renderLanding();
    const footer = screen.getByRole('navigation', { name: 'Project links' });
    expect(within(footer).getByRole('link', { name: 'API docs' })).toHaveAttribute(
        'href',
        expect.stringMatching(/\/docs$/),
    );
});

it('shows dates with the day before the month', () => {
    expect(formatDateTime('2026-12-21T10:02:00')).toMatch(/^21\/12\/2026, 10:02\sam$/i);
    expect(formatDateTime(null)).toBe('N/A');
    expect(formatDateTime('not a date')).toBe('N/A');
});
