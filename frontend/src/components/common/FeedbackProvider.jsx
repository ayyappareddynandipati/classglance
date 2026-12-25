import { useMemo, useState } from 'react';
import {
    Alert,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
    Portal,
    Snackbar,
} from '@mui/material';
import { FeedbackContext } from '../../context/FeedbackContext';
import useLastValue from '../../hooks/useLastValue';
import { errorText } from '../../utils/apiError';

const SHOW_MS = { success: 4000, warning: 6000, error: 8000 };

const FeedbackProvider = ({ children }) => {
    const [message, setMessage] = useState(null); // { id, text, severity }
    const [question, setQuestion] = useState(null); // { title, text, action, answer }
    const shownMessage = useLastValue(message);
    const shownQuestion = useLastValue(question);

    const feedback = useMemo(() => {
        // A new id restarts the waiting time when one message follows another.
        const notify = (text, severity = 'success') =>
            setMessage((prev) => ({ id: (prev?.id ?? 0) + 1, text, severity }));
        return {
            notify,
            notifyError: (error, fallback) => {
                const text = errorText(error, fallback);
                if (text) notify(text, 'error');
            },
            confirm: (options) => new Promise((answer) => setQuestion({ ...options, answer })),
        };
    }, []);

    const reply = (yes) => {
        question?.answer(yes);
        setQuestion(null);
    };

    return (
        <FeedbackContext.Provider value={feedback}>
            {children}

            <Dialog
                open={Boolean(question)}
                onClose={() => reply(false)}
                maxWidth="xs"
                fullWidth
                aria-describedby="confirm-text"
            >
                <DialogTitle sx={{ fontWeight: 600 }}>{shownQuestion?.title}</DialogTitle>
                <DialogContent>
                    <DialogContentText id="confirm-text">{shownQuestion?.text}</DialogContentText>
                </DialogContent>
                <DialogActions sx={{ p: 2.5 }}>
                    <Button onClick={() => reply(false)} autoFocus>
                        Cancel
                    </Button>
                    <Button variant="contained" color="error" onClick={() => reply(true)}>
                        {shownQuestion?.action}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* An open dialog hides the rest of the page from screen readers, so the message goes next to it. */}
            <Portal>
                <Snackbar
                    key={shownMessage?.id}
                    open={Boolean(message)}
                    autoHideDuration={SHOW_MS[shownMessage?.severity]}
                    onClose={(_event, reason) => reason !== 'clickaway' && setMessage(null)}
                    anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
                >
                    <Alert severity={shownMessage?.severity} variant="filled" onClose={() => setMessage(null)}>
                        {shownMessage?.text}
                    </Alert>
                </Snackbar>
            </Portal>
        </FeedbackContext.Provider>
    );
};

export default FeedbackProvider;
