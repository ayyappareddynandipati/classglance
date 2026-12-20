import { useEffect } from 'react';

const APP_NAME = 'ClassGlance';

/** Sets the browser tab title for the current page, e.g. "Sign in · ClassGlance". */
export default function usePageTitle(title) {
    useEffect(() => {
        document.title = title ? `${title} · ${APP_NAME}` : `${APP_NAME} — Face recognition classroom attendance`;
    }, [title]);
}
