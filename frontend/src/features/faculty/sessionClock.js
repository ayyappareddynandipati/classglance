/**
 * Counts the seconds of a session outside React state, so a tick redraws only the component that shows
 * the time (SessionTimer) and not the whole page. It keeps counting while another tab is open.
 */
export const createSessionClock = () => {
    let seconds = 0;
    let timer = null;
    const listeners = new Set();
    const set = (value) => {
        seconds = value;
        listeners.forEach((listener) => listener());
    };

    return {
        getSeconds: () => seconds,
        subscribe: (listener) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        start: () => {
            if (timer === null) timer = setInterval(() => set(seconds + 1), 1000);
        },
        pause: () => {
            clearInterval(timer);
            timer = null;
        },
        reset: () => set(0),
    };
};
