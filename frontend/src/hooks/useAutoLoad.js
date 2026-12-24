import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { dateRangeError } from '../utils/dateRange';

const TYPING_PAUSE_MS = 400;

/**
 * Calls `load(filters, isLatest)` when the screen opens and whenever a filter changes: dropdowns and
 * dates at once, the `typed` filter after a short pause. Wrong dates load nothing.
 * `isLatest()` is false once a newer load has started, so an old slow reply can be dropped.
 * Returns a function that loads again with the same filters.
 */
export default function useAutoLoad({ active = true, filters, typed, load }) {
    const [round, setRound] = useState(0);
    const lastTyped = useRef(filters[typed]);
    const run = useEffectEvent((isLatest) => load(filters, isLatest));
    const key = JSON.stringify(filters);

    useEffect(() => {
        const current = JSON.parse(key);
        const wasTyping = lastTyped.current !== current[typed];
        lastTyped.current = current[typed];
        if (!active || dateRangeError(current)) return undefined;

        let latest = true;
        const timer = wasTyping ? setTimeout(() => run(() => latest), TYPING_PAUSE_MS) : null;
        if (!wasTyping) run(() => latest);
        return () => {
            latest = false;
            clearTimeout(timer);
        };
    }, [active, key, typed, round]);

    return () => setRound((n) => n + 1);
}
