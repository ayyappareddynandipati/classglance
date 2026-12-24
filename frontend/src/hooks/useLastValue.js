import { useState } from 'react';

/** Keeps the last value while a dialog fades out, so its content does not vanish first. */
export default function useLastValue(value) {
    const [last, setLast] = useState(value);
    if (value && value !== last) setLast(value);
    return value || last;
}
