import { useEffect, useState } from 'react';
import { Box, Container, Paper, Tab, Tabs } from '@mui/material';
import BarChart from '@mui/icons-material/BarChart';
import Groups from '@mui/icons-material/Groups';
import HistoryEdu from '@mui/icons-material/HistoryEdu';
import PersonAdd from '@mui/icons-material/PersonAdd';
import Schedule from '@mui/icons-material/Schedule';
import School from '@mui/icons-material/School';
import api from '../api/axios';
import Loader from '../components/common/Loader';
import StatCard from '../components/common/StatCard';
import Navbar from '../components/layout/Navbar';
import PageHeader from '../components/layout/PageHeader';
import { useFeedback } from '../context/FeedbackContext';
import AdminAnalyticsTab from '../features/admin/AnalyticsTab';
import AuditLogTab from '../features/admin/AuditLogTab';
import FacultyTab from '../features/admin/FacultyTab';
import ImportDialog from '../features/admin/ImportDialog';
import SectionsTab from '../features/admin/SectionsTab';
import StudentsTab from '../features/admin/StudentsTab';
import TimetableTab from '../features/admin/TimetableTab';
import { NO_FACULTY_FILTERS, NO_SECTION_FILTERS, NO_STUDENT_FILTERS, isEnrolled } from '../features/admin/filters';
import useAnalytics from '../hooks/useAnalytics';
import useAutoLoad from '../hooks/useAutoLoad';
import useDialog from '../hooks/useDialog';
import usePageTitle from '../hooks/usePageTitle';
import { logError } from '../utils/apiError';
import { getLast30DaysRange } from '../utils/dateRange';

const STUDENTS = 0;
const SECTIONS = 1;
const FACULTY = 2;
const ANALYTICS = 3;
const TIMETABLE = 4;
const AUDIT = 5;

const TABS = [
    { label: 'Students', icon: PersonAdd },
    { label: 'Sections', icon: School },
    { label: 'Faculty', icon: Groups },
    { label: 'Analytics', icon: BarChart },
    { label: 'Timetable', icon: Schedule },
    { label: 'Audit Log', icon: HistoryEdu },
];

/** Puts the list from `url` into `setList`. The old list stays when loading fails. */
const loadInto = async (url, setList) => {
    try {
        const res = await api.get(url);
        setList(res.data || []);
    } catch (error) {
        logError(`Failed to load ${url}`, error);
    }
};

const plural = (n, noun) => `${n} ${noun}${n === 1 ? '' : 's'}`;

/**
 * Loads the lists that several tabs share and shows the tabs. The work of each tab is in features/admin.
 * The filters are kept here, so they are still set after a visit to another tab.
 */
const AdminDashboard = () => {
    usePageTitle('Admin dashboard');
    const { confirm, notify, notifyError } = useFeedback();
    const [activeTab, setActiveTab] = useState(STUDENTS);
    const [loading, setLoading] = useState(true);
    const [students, setStudents] = useState([]);
    const [sections, setSections] = useState([]);
    const [users, setUsers] = useState([]);
    const [timetableSlots, setTimetableSlots] = useState([]);
    const [auditLogs, setAuditLogs] = useState([]);

    const [studentFilters, setStudentFilters] = useState(NO_STUDENT_FILTERS);
    const [sectionFilters, setSectionFilters] = useState(NO_SECTION_FILTERS);
    const [facultyFilters, setFacultyFilters] = useState(NO_FACULTY_FILTERS);
    const [auditFilters, setAuditFilters] = useState(() => ({ action: '', search: '', ...getLast30DaysRange() }));

    const analytics = useAnalytics({ active: activeTab === ANALYTICS });
    const importer = useDialog();

    const reload = {
        students: () => loadInto('/students/', setStudents),
        sections: () => loadInto('/sections/', setSections),
        faculty: () => loadInto('/users/', setUsers),
        timetable: () => loadInto('/timetable/', setTimetableSlots),
    };

    useEffect(() => {
        const load = async () => {
            await Promise.all([
                loadInto('/students/', setStudents),
                loadInto('/sections/', setSections),
                loadInto('/users/', setUsers),
            ]);
            setLoading(false);
        };
        load();
    }, []);

    useAutoLoad({
        active: activeTab === AUDIT,
        filters: auditFilters,
        typed: 'search',
        load: async (filters, isLatest) => {
            try {
                const search = filters.search.trim();
                const params = Object.fromEntries(Object.entries({ ...filters, search }).filter(([, value]) => value));
                const res = await api.get('/audit-logs/', { params });
                if (isLatest()) setAuditLogs(res.data || []);
            } catch (error) {
                logError('Failed to fetch audit logs', error);
            }
        },
    });

    const handleDeleteStudent = async (student) => {
        const agreed = await confirm({
            title: `Delete ${student.name}?`,
            text: 'Are you sure you want to delete this student? This action cannot be undone.',
            action: 'Delete student',
        });
        if (!agreed) return;
        try {
            await api.delete(`/students/${student.id}`);
            notify('Student deleted successfully');
            reload.students();
        } catch (error) {
            notifyError(error, 'Failed to delete student');
        }
    };

    const handleDeleteTimetableSlot = async (slotId) => {
        try {
            await api.delete(`/timetable/${slotId}`);
            reload.timetable();
        } catch (error) {
            notifyError(error, 'Failed to delete slot');
        }
    };

    if (loading) return <Loader fullScreen />;

    const faculty = users.filter((user) => user.role === 'faculty');
    const enrolledCount = students.filter(isEnrolled).length;

    return (
        <Box sx={{ minHeight: '100vh', backgroundColor: 'background.default' }}>
            <Navbar title="Admin Dashboard" />

            <main id="main" tabIndex={-1}>
                <PageHeader
                    title="Administration"
                    subtitle="Manage students, sections, face enrolments, and faculty access"
                />

                <Container maxWidth="xl" sx={{ py: { xs: 2, md: 4 } }}>
                    <Box
                        sx={{
                            display: 'grid',
                            gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(3, 1fr)' },
                            gap: { xs: 1.5, sm: 2.5 },
                            mb: 3,
                        }}
                    >
                        <StatCard
                            label="Total Students"
                            value={students.length}
                            caption={`Across ${plural(sections.length, 'section')}`}
                        />
                        <StatCard
                            label="Enrolled Faces"
                            value={enrolledCount}
                            color="primary.main"
                            caption={`${students.length - enrolledCount} pending enrolment`}
                        />
                        <StatCard
                            label="Faculty Accounts"
                            value={faculty.length}
                            caption={plural(sections.length, 'active section')}
                        />
                    </Box>

                    <Paper elevation={1} sx={{ mb: 3, borderRadius: '12px' }}>
                        <Tabs
                            value={activeTab}
                            onChange={(_event, tab) => {
                                setActiveTab(tab);
                                if (tab === TIMETABLE) reload.timetable();
                            }}
                            variant="scrollable"
                            scrollButtons="auto"
                            sx={{ borderBottom: 1, borderColor: 'divider', px: 1 }}
                        >
                            {TABS.map(({ label, icon: Icon }) => (
                                <Tab
                                    key={label}
                                    label={label}
                                    icon={<Icon sx={{ fontSize: 18 }} />}
                                    iconPosition="start"
                                />
                            ))}
                        </Tabs>
                    </Paper>

                    {activeTab === STUDENTS && (
                        <StudentsTab
                            students={students}
                            sections={sections}
                            filters={studentFilters}
                            setFilters={setStudentFilters}
                            onChanged={reload.students}
                            onDelete={handleDeleteStudent}
                            onOpenImport={() => importer.show('students')}
                        />
                    )}
                    {activeTab === SECTIONS && (
                        <SectionsTab
                            sections={sections}
                            students={students}
                            filters={sectionFilters}
                            setFilters={setSectionFilters}
                            onChanged={reload.sections}
                            onDeleteStudent={handleDeleteStudent}
                            onOpenImport={() => importer.show('sections')}
                        />
                    )}
                    {activeTab === FACULTY && (
                        <FacultyTab
                            faculty={faculty}
                            takenUsernames={users.map((user) => user.username)}
                            sections={sections}
                            filters={facultyFilters}
                            setFilters={setFacultyFilters}
                            onChanged={reload.faculty}
                            onOpenImport={() => importer.show('faculty')}
                        />
                    )}
                    {activeTab === ANALYTICS && <AdminAnalyticsTab sections={sections} {...analytics} />}
                    {activeTab === TIMETABLE && (
                        <TimetableTab
                            sections={sections}
                            faculty={faculty}
                            timetableSlots={timetableSlots}
                            onSlotCreated={reload.timetable}
                            handleDeleteTimetableSlot={handleDeleteTimetableSlot}
                            onOpenImport={() => importer.show('timetable')}
                        />
                    )}
                    {activeTab === AUDIT && (
                        <AuditLogTab
                            auditLogs={auditLogs}
                            auditFilters={auditFilters}
                            setAuditFilters={setAuditFilters}
                        />
                    )}
                </Container>
            </main>

            <ImportDialog
                key={importer.count}
                open={importer.open}
                target={importer.value}
                sections={sections}
                onClose={importer.hide}
                onImported={(target) => reload[target]()}
            />
        </Box>
    );
};

export default AdminDashboard;
