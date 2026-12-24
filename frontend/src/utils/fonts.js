export const FONT_WAIT_MS = 1000;

const loads = (font) =>
    document.fonts.load(font).then(
        (faces) => faces.length > 0,
        () => false,
    );

/**
 * Wait for the fonts before the first render, for FONT_WAIT_MS at most.
 * If Inter is late or fails, this visit keeps the fallback font. Switching later would move the page
 * under the visitor's mouse, and clicks were lost that way.
 */
export const prepareFonts = () => {
    if (!document.fonts?.load) return Promise.resolve();
    let expired = false;
    const inter = loads('1em Inter').then((ok) => {
        if (ok && !expired) document.documentElement.classList.add('fonts-ready');
    });
    const limit = new Promise((resolve) => {
        setTimeout(() => {
            expired = true;
            resolve();
        }, FONT_WAIT_MS);
    });
    return Promise.race([Promise.all([inter, loads("1em 'IBM Plex Mono'"), loads("500 1em 'IBM Plex Mono'")]), limit]);
};
