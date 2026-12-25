import { useState } from 'react';
import api from '../api/axios';
import { useFeedback } from '../context/FeedbackContext';
import { logError } from '../utils/apiError';
import { DEFAULT_THRESHOLD, isValidThreshold } from '../utils/formRules';
import { saveFile } from '../utils/saveFile';
import useAutoLoad from './useAutoLoad';

/** Everything the Analytics tab needs, for admins and teachers. `active` is true while the tab is open. */
export default function useAnalytics({ active }) {
    const { notify, notifyError } = useFeedback();
    const [analyticsData, setAnalyticsData] = useState({ threshold: 75, students: [], defaulters_count: 0 });
    const [analyticsSectionId, setAnalyticsSectionId] = useState('');
    const [analyticsThreshold, setAnalyticsThreshold] = useState(DEFAULT_THRESHOLD);
    const [isSendingAlerts, setIsSendingAlerts] = useState(false);

    useAutoLoad({
        active: active && isValidThreshold(analyticsThreshold),
        filters: { threshold: Number(analyticsThreshold), section_id: analyticsSectionId || undefined },
        typed: 'threshold',
        load: async (params, isLatest) => {
            try {
                const res = await api.get('/attendance/analytics', { params });
                if (isLatest()) setAnalyticsData(res.data);
            } catch (error) {
                logError('Failed to fetch analytics', error);
            }
        },
    });

    const downloadRegisterExcel = async () => {
        try {
            const res = await api.get('/attendance/register', {
                params: { section_id: analyticsSectionId, format: 'excel' },
                responseType: 'blob',
            });
            saveFile(`register_section_${analyticsSectionId}.xlsx`, res.data);
        } catch (error) {
            notifyError(error, 'No sessions found to export');
        }
    };

    const handleSendLowAttendanceAlerts = async () => {
        setIsSendingAlerts(true);
        try {
            const res = await api.post('/attendance/alerts/low-attendance', {
                section_id: Number(analyticsSectionId),
                threshold: Number(analyticsThreshold),
            });
            notify(res.data?.message || 'Alerts sent');
        } catch (error) {
            notifyError(error, 'Failed to send alerts');
        } finally {
            setIsSendingAlerts(false);
        }
    };

    return {
        analyticsData,
        analyticsSectionId,
        setAnalyticsSectionId,
        analyticsThreshold,
        setAnalyticsThreshold,
        downloadRegisterExcel,
        handleSendLowAttendanceAlerts,
        isSendingAlerts,
    };
}
