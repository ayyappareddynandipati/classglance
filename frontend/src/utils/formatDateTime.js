/** Day/month/year and time, e.g. "21/12/2026, 10:02 am". */
export const formatDateTime = (value) => {
    const date = value ? new Date(value) : null;
    if (!date || Number.isNaN(date.getTime())) return 'N/A';
    return date.toLocaleString('en-IN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
};

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** "2026-12-24" becomes "24/12/2026". */
export const formatDate = (day) => (day || '').replace(DAY, '$3/$2/$1');

/**
 * A readable name for a session code. A class is saved under its start time, a leave under its day:
 * "2026-12-23T03:30:00.000Z" becomes "23/12/2026, 09:00 am" and "2026-12-24" becomes "24/12/2026".
 */
export const formatSession = (sessionId) => {
    if (!sessionId) return 'N/A';
    if (DAY.test(sessionId)) return formatDate(sessionId);
    return /^\d{4}-\d{2}-\d{2}T/.test(sessionId) ? formatDateTime(sessionId) : sessionId;
};
