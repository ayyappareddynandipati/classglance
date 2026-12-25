import { createContext, useContext } from 'react';

/** Filled in by FeedbackProvider. Without it (in small tests) messages go nowhere and every question is a No. */
export const FeedbackContext = createContext({
    notify: () => {},
    notifyError: () => {},
    confirm: async () => false,
});

/**
 * Messages and questions in the style of the app, instead of alert() and confirm(), which freeze the page.
 *   notify('Student updated')                  a short message, green
 *   notifyError(error, 'Could not save')       the server's reason, or the fallback
 *   await confirm({ title, text, action })     true when the user agrees
 */
export const useFeedback = () => useContext(FeedbackContext);
