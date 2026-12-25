import { useSyncExternalStore } from 'react';

const twoDigits = (n) => String(n).padStart(2, '0');

/** The only component that redraws every second. */
const SessionTimer = ({ clock }) => {
    const seconds = useSyncExternalStore(clock.subscribe, clock.getSeconds);
    return `${twoDigits(Math.floor(seconds / 60))}:${twoDigits(seconds % 60)}`;
};

export default SessionTimer;
