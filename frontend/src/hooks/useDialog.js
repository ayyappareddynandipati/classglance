import { useState } from 'react';

/**
 * State of one dialog. `value` is what it was opened for, and stays while the dialog fades out.
 * Give `count` to the dialog as its key: every opening then starts with an empty form.
 */
export default function useDialog() {
    const [state, setState] = useState({ open: false, value: null, count: 0 });
    return {
        ...state,
        show: (value = null) => setState((prev) => ({ open: true, value, count: prev.count + 1 })),
        hide: () => setState((prev) => ({ ...prev, open: false })),
    };
}
