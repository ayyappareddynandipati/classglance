/** A rule takes (value, all values) and returns an error message, or '' when the value is fine. */
export const required = (message) => (value) => (String(value ?? '').trim() ? '' : message);

export const optionalEmail = (value) =>
    !value?.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
        ? ''
        : 'Enter a valid email address, like name@college.edu';

/** { field: message } for every field that breaks its rule. */
export const checkForm = (values, rules) =>
    Object.fromEntries(
        Object.entries(rules)
            .map(([field, rule]) => [field, rule(values[field], values)])
            .filter(([, message]) => message),
    );

/** The attendance target in percent, shown as "Threshold %" in Analytics. */
export const DEFAULT_THRESHOLD = 75;
export const isValidThreshold = (value) => value !== '' && Number(value) >= 1 && Number(value) <= 100;

export const newPasswordRule = (value) => {
    if (!value) return 'Enter a new password';
    return value.length < 6 ? 'Use at least 6 characters' : '';
};
