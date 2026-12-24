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

export const alertError = (error, fallback) => {
    const text = errorText(error, fallback);
    if (text) alert(text);
};
