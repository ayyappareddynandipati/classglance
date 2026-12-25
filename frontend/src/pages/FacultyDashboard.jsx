import { useEffect, useRef, useState } from 'react';
import { Box, Container, Paper, Tab, Tabs } from '@mui/material';
import AssignmentTurnedIn from '@mui/icons-material/AssignmentTurnedIn';
import BarChart from '@mui/icons-material/BarChart';
import History from '@mui/icons-material/History';
import PlayArrow from '@mui/icons-material/PlayArrow';
import api from '../api/axios';
import Navbar from '../components/layout/Navbar';
import PageHeader from '../components/layout/PageHeader';
import { useAuth } from '../context/AuthContext';
import { useFeedback } from '../context/FeedbackContext';
import FacultyAnalyticsTab from '../features/faculty/AnalyticsTab';
import LiveSessionTab from '../features/faculty/LiveSessionTab';
import PastSessionsTab from '../features/faculty/PastSessionsTab';
import RequestsTab from '../features/faculty/RequestsTab';
import SessionLogsDialog from '../features/faculty/SessionLogsDialog';
import SessionSummaryDialog from '../features/faculty/SessionSummaryDialog';
import { slotsOf } from '../features/faculty/schedule';
import useCameras from '../features/faculty/useCameras';
import useLiveSession from '../features/faculty/useLiveSession';
import usePastSessions from '../features/faculty/usePastSessions';
import useReportDownload from '../features/faculty/useReportDownload';
import useAnalytics from '../hooks/useAnalytics';
import usePageTitle from '../hooks/usePageTitle';
import { logError } from '../utils/apiError';

const LIVE = 0;
const PAST = 1;
const ANALYTICS = 2;
const REQUESTS = 3;

/** Loads the teacher's classes and shows the tabs. The work of each tab is in features/faculty. */
const FacultyDashboard = () => {
    usePageTitle('Faculty dashboard');
    const { user } = useAuth();
    const { notifyError } = useFeedback();
    const isDemo = Boolean(user?.readOnly);
    const [activeTab, setActiveTab] = useState(LIVE);
    const [classes, setClasses] = useState({ loadState: 'loading', sections: [], students: [], slots: [] });
    const [requestsList, setRequestsList] = useState([]);

    const { sections, loadState } = classes;
    const slots = slotsOf(classes.slots, user?.username);
    const cameras = useCameras();
    const cameraRef = useRef(null);
    const live = useLiveSession({ sections, students: classes.students, slots, isDemo, cameraRef });
    const history = usePastSessions({ active: activeTab === PAST, mark: live.mark });
    const analytics = useAnalytics({ active: activeTab === ANALYTICS });
    const downloadReport = useReportDownload();

    const { setAnalyticsSectionId } = analytics;
    const { setHistoryFilters } = history;
    useEffect(() => {
        const load = async () => {
            try {
                const [sectionsRes, studentsRes, slotsRes] = await Promise.all([
                    api.get('/sections/'),
                    api.get('/students/'),
                    api.get('/timetable/'),
                ]);
                const loaded = sectionsRes.data || [];
                setClasses({
                    loadState: 'ready',
                    sections: loaded,
                    students: studentsRes.data || [],
                    slots: slotsRes.data || [],
                });
                if (loaded.length > 0) setAnalyticsSectionId(loaded[0].id);
                if (loaded.length === 1) {
                    setHistoryFilters((prev) => ({ ...prev, section_id: prev.section_id || loaded[0].id }));
                }
            } catch (error) {
                logError('Failed to fetch sections', error);
                setClasses((prev) => ({ ...prev, loadState: 'failed' }));
            }
        };
        load();
    }, [setAnalyticsSectionId, setHistoryFilters]);

    const fetchRequests = async () => {
        try {
            const res = await api.get('/attendance/requests');
            setRequestsList(res.data || []);
        } catch (error) {
            logError('Failed to fetch requests', error);
        }
    };

    const handleReviewRequest = async (requestId, status) => {
        try {
            await api.put(`/attendance/requests/${requestId}`, { status });
            await fetchRequests();
        } catch (error) {
            notifyError(error, 'Failed to update request');
        }
    };

    const handleTabChange = (_event, tab) => {
        setActiveTab(tab);
        if (tab === REQUESTS) fetchRequests();
    };

    return (
        <Box sx={{ minHeight: '100vh', backgroundColor: 'background.default' }}>
            <Navbar title="Faculty Dashboard" />

            <main id="main" tabIndex={-1}>
                <PageHeader title="Attendance Session" subtitle="Real-time face recognition attendance tracking" />

                <Container maxWidth="xl" sx={{ py: { xs: 2, md: 4 } }}>
                    <Paper elevation={1} sx={{ mb: 3, borderRadius: '12px' }}>
                        <Tabs
                            value={activeTab}
                            onChange={handleTabChange}
                            variant="scrollable"
                            scrollButtons="auto"
                            sx={{ borderBottom: 1, borderColor: 'divider' }}
                        >
                            <Tab label="Live Session" icon={<PlayArrow />} iconPosition="start" />
                            <Tab label="Past Sessions" icon={<History />} iconPosition="start" />
                            <Tab label="Analytics" icon={<BarChart />} iconPosition="start" />
                            <Tab label="Requests" icon={<AssignmentTurnedIn />} iconPosition="start" />
                        </Tabs>
                    </Paper>

                    {activeTab === LIVE && (
                        <LiveSessionTab
                            live={live}
                            cameraRef={cameraRef}
                            cameras={cameras}
                            sections={sections}
                            loadState={loadState}
                            slots={slots}
                            isDemo={isDemo}
                        />
                    )}
                    {activeTab === PAST && (
                        <PastSessionsTab
                            sections={sections}
                            pastSessions={history.pastSessions}
                            historyFilters={history.historyFilters}
                            setHistoryFilters={setHistoryFilters}
                            openHistorySessionLogs={history.openSession}
                            downloadReport={downloadReport}
                        />
                    )}
                    {activeTab === ANALYTICS && <FacultyAnalyticsTab sections={sections} {...analytics} />}
                    {activeTab === REQUESTS && (
                        <RequestsTab
                            requestsList={requestsList}
                            fetchRequests={fetchRequests}
                            handleReviewRequest={handleReviewRequest}
                        />
                    )}
                </Container>
            </main>

            <SessionLogsDialog opened={history.opened} onClose={history.closeSession} onMark={history.markInSession} />
            <SessionSummaryDialog
                open={live.summaryOpen}
                onClose={live.closeSummary}
                sessionSummary={live.summary}
                summaryFilter={live.summaryFilter}
                setSummaryFilter={live.setSummaryFilter}
                onUpdateStatus={live.markInSummary}
            />
        </Box>
    );
};

export default FacultyDashboard;
