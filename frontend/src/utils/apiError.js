/**
 * The server's reason in plain words, or `fallback`.
 * Empty for a refused change in the demo: the read-only message is already on the screen.
 */
export const errorText = (error, fallback) => {
    const { status, data } = error?.response || {};
    if (data?.readOnly) return '';
    // 422 is a technical list of wrong fields, not a message for people.
    return status !== 422 && typeof data?.detail === 'string' ? data.detail : fallback;
};

/** Every technical error goes through here, so it can later be sent to a logging service in one place. */
export const logError = (what, error) => console.error(what, error);
