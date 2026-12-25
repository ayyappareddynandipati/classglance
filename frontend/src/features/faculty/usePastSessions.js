import { useRef, useState } from 'react';
import api from '../../api/axios';
import { useFeedback } from '../../context/FeedbackContext';
import useAutoLoad from '../../hooks/useAutoLoad';
import { logError } from '../../utils/apiError';
import { getLast30DaysRange } from '../../utils/dateRange';

/** The Past Sessions tab and its dialog with the log of one session. `mark` comes from useLiveSession. */
export default function usePastSessions({ active, mark }) {
    const { notifyError } = useFeedback();
    const [pastSessions, setPastSessions] = useState([]);
    const [historyFilters, setHistoryFilters] = useState(() => ({ section_id: '', ...getLast30DaysRange() }));
    const [opened, setOpened] = useState(null); // { session, logs }
    const asked = useRef(0);

    useAutoLoad({
        active,
        filters: historyFilters,
        load: async (filters, isLatest) => {
            try {
                const params = Object.fromEntries(Object.entries(filters).filter(([, value]) => value));
                const res = await api.get('/attendance/sessions', { params });
                if (isLatest()) setPastSessions(res.data || []);
            } catch (error) {
                logError('Failed to fetch past sessions', error);
            }
        },
    });

    const openSession = async (session) => {
        asked.current += 1;
        const request = asked.current;
        try {
            const res = await api.get(`/attendance/logs/${session.session_id}`);
            // Another class may have been opened meanwhile.
            if (request === asked.current) setOpened({ session, logs: res.data || [] });
        } catch (error) {
            logError('Failed to fetch session logs', error);
            notifyError(error, 'Failed to load session logs');
        }
    };

    const markInSession = async (student_id, status) => {
        const { session } = opened;
        const { session_id, section_id, subject } = session;
        if (await mark({ session_id, section_id, student_id, status, subject })) await openSession(session);
    };

    const closeSession = () => {
        asked.current += 1; // a reload that is still on its way must not open it again
        setOpened(null);
    };

    return {
        pastSessions,
        historyFilters,
        setHistoryFilters,
        opened,
        openSession,
        closeSession,
        markInSession,
    };
}
