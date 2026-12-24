import { configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import App from '../App';

// The page loads on demand, which is slow while every test file runs at once.
configure({ asyncUtilTimeout: 10000 });

it('opens the privacy page from the footer and covers storage, photos, consent and deleting', async () => {
    window.history.pushState({}, '', '/');
    render(<App />);
    const footer = screen.getByRole('navigation', { name: 'Project links' });
    fireEvent.click(within(footer).getByRole('link', { name: 'Privacy' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Privacy' })).toBeInTheDocument();
    for (const title of [/stored about a face/, /Photos are not kept/, /Consent/, /admin deletes face data/]) {
        expect(screen.getByRole('heading', { level: 2, name: title })).toBeInTheDocument();
    }
    expect(screen.getByText(/Clear Face Data/)).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('Privacy · ClassGlance'));
    window.history.pushState({}, '', '/');
});
