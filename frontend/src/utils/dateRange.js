/** Format a Date in local calendar YYYY-MM-DD without UTC midnight drift. */
export const formatLocalDate = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

/** Return a { start_date, end_date } range covering the last 30 days through today. */
export const getLast30DaysRange = () => {
    const end = new Date();
    const start = new Date(end);
    start.setDate(start.getDate() - 30);
    return {
        start_date: formatLocalDate(start),
        end_date: formatLocalDate(end),
    };
};

/** The message for a start date after the end date, or '' when the range is fine. */
export const dateRangeError = ({ start_date, end_date }) =>
    start_date && end_date && start_date > end_date ? 'The start date must be on or before the end date.' : '';
