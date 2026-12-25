import api from '../../api/axios';
import { useFeedback } from '../../context/FeedbackContext';
import { logError } from '../../utils/apiError';
import { saveFile } from '../../utils/saveFile';

/** Returns downloadReport('csv' or 'excel', sessionId). */
export default function useReportDownload() {
    const { notifyError } = useFeedback();
    return async (format, sessionId) => {
        try {
            const res = await api.get(`/attendance/export/${sessionId}?format=${format}`, { responseType: 'blob' });
            saveFile(`attendance_${sessionId}.${format === 'excel' ? 'xlsx' : 'csv'}`, res.data);
        } catch (error) {
            logError('Download failed', error);
            notifyError(error, 'Failed to download report');
        }
    };
}
