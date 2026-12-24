import { expect, it } from 'vitest';
import { dateRangeError } from '../utils/dateRange';
import { formatDate, formatSession } from '../utils/formatDateTime';

it('shows a date as day/month/year', () => {
    expect(formatDate('2026-12-24')).toBe('24/12/2026');
    expect(formatDate('')).toBe('');
});

it('shows a session code as a date and time, a leave day as a date, and any other code as it is', () => {
    const start = new Date(2026, 11, 23, 9, 0);
    expect(formatSession(start.toISOString())).toMatch(/^23\/12\/2026, 0?9:00\sam$/i);
    expect(formatSession('2026-12-24')).toBe('24/12/2026');
    expect(formatSession('sess-1')).toBe('sess-1');
    expect(formatSession(null)).toBe('N/A');
});

it('finds a start date after the end date', () => {
    expect(dateRangeError({ start_date: '2026-12-24', end_date: '2026-12-01' })).toBe(
        'The start date must be on or before the end date.',
    );
    for (const range of [
        { start_date: '2026-12-01', end_date: '2026-12-01' },
        { start_date: '2026-12-24', end_date: '' },
        { start_date: '', end_date: '' },
    ]) {
        expect(dateRangeError(range)).toBe('');
    }
});
