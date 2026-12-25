import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import FeedbackProvider from '../components/common/FeedbackProvider';
import { useFeedback } from '../context/FeedbackContext';

const answered = vi.fn();
const refuse = (data, status = 400) => ({ response: { status, data } });

const Page = () => {
    const { notify, notifyError, confirm } = useFeedback();
    const ask = async () => answered(await confirm({ title: 'Delete Asha?', text: 'Gone forever.', action: 'Delete' }));
    return (
        <>
            <button onClick={() => notify('Saved')}>save</button>
            <button onClick={() => notifyError(refuse({ detail: 'Name is taken' }), 'Could not save')}>reason</button>
            <button onClick={() => notifyError(new Error('offline'), 'Could not save')}>offline</button>
            <button onClick={() => notifyError(refuse({ detail: 'Demo', readOnly: true }, 403), 'No')}>demo</button>
            <button onClick={ask}>ask</button>
        </>
    );
};
const click = (name) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
    answered.mockClear();
    render(
        <FeedbackProvider>
            <Page />
        </FeedbackProvider>,
    );
});

it('shows a message, and a newer one takes its place', async () => {
    click('save');
    expect(screen.getByRole('alert')).toHaveTextContent('Saved');
    click('reason');
    expect(screen.getByRole('alert')).toHaveTextContent('Name is taken');
    click('Close');
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
});

it('an error without a reason from the server shows the fallback', () => {
    click('offline');
    expect(screen.getByRole('alert')).toHaveTextContent('Could not save');
});

it('a refused change in the demo shows nothing here, because the demo has its own message', () => {
    click('demo');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it.each([
    ['the red button', () => click('Delete'), true],
    ['Cancel', () => click('Cancel'), false],
    ['Escape', () => fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' }), false],
])('a question answered with %s', async (_name, reply, expected) => {
    click('ask');
    expect(screen.getByRole('dialog', { name: 'Delete Asha?' })).toHaveTextContent('Gone forever.');
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    reply();
    await waitFor(() => expect(answered).toHaveBeenCalledTimes(1));
    expect(answered).toHaveBeenCalledWith(expected);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
});
