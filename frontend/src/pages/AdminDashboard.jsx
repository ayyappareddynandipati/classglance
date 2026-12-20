import React, { useState, useEffect, useRef } from 'react';
import api from '../api/axios';
import Webcam from 'react-webcam';
import {
    Box,
    Button,
    TextField,
    Typography,
    Container,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Paper,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Tabs,
    Tab,
    Select,
    MenuItem,
    FormControl,
    InputLabel,
    IconButton,
    ToggleButtonGroup,
    ToggleButton,
    Chip,
    Card,
    CardContent,
    InputAdornment,
    Tooltip,
    Alert,
    Checkbox,
    FormControlLabel,
    ListItemText,
} from '@mui/material';
import {
    Delete as DeleteIcon,
    Edit as EditIcon,
    CameraAlt as CameraAltIcon,
    Add as AddIcon,
    Search as SearchIcon,
    PersonAdd,
    School,
    Groups,
    CloudUpload,
    Visibility,
    LockReset,
    UploadFile,
    BarChart,
    FolderZip,
    Schedule,
    HistoryEdu,
} from '@mui/icons-material';
import Navbar from '../components/layout/Navbar';
import PageHeader from '../components/layout/PageHeader';
import EmptyState from '../components/common/EmptyState';
import Loader from '../components/common/Loader';
import AdminAnalyticsTab from '../features/admin/AnalyticsTab';
import TimetableTab from '../features/admin/TimetableTab';
import AuditLogTab from '../features/admin/AuditLogTab';
import BulkImportDialog from '../features/admin/BulkImportDialog';
import { downloadCsvText } from '../utils/csvDownload';
import { getLast30DaysRange } from '../utils/dateRange';
import usePageTitle from '../hooks/usePageTitle';

const BULK_IMPORT_META = {
    students: {
        title: 'Import Students (CSV / Excel)',
        endpoint: '/students/import',
        sampleFilename: 'students_template.csv',
        sampleCsv:
            'name,roll_number,email,section\nAarav Sharma,CS24001,aarav.sharma@example.com,3rd Year - CSE - A\n',
        errorMessage: 'Failed to import students',
    },
    sections: {
        title: 'Import Sections (CSV / Excel)',
        endpoint: '/sections/import',
        sampleFilename: 'sections_template.csv',
        sampleCsv: 'year,branch,section\n3rd Year,CSE,A\n3rd Year,CSE,B\n',
        errorMessage: 'Failed to import sections',
    },
    faculty: {
        title: 'Import Faculty (CSV / Excel)',
        endpoint: '/users/import',
        sampleFilename: 'faculty_template.csv',
        sampleCsv:
            'username,full_name,password,email,sections\nprof_sharma,Dr. Rajesh Sharma,Faculty@123,sharma@example.com,3rd Year - CSE - A\nprof_mehta,Prof. Priya Mehta,,mehta@example.com,"3rd Year - CSE - A, 3rd Year - CSE - B"\n',
        errorMessage: 'Failed to import faculty',
    },
    timetable: {
        title: 'Import Timetable (CSV / Excel)',
        endpoint: '/timetable/import',
        sampleFilename: 'timetable_template.csv',
        sampleCsv:
            'section,faculty,subject,day_of_week,start_time,end_time\n3rd Year - CSE - A,prof_sharma,Data Structures,Monday,09:00,10:00\n',
        errorMessage: 'Failed to import timetable slots',
    },
};

const buildSectionDisplayName = (year, branch, sectionCode) =>
    [year, branch, sectionCode]
        .map((part) => (part || '').trim())
        .filter(Boolean)
        .join(' - ');

const AdminDashboard = () => {
    usePageTitle('Admin dashboard');
    const [tabValue, setTabValue] = useState(0);
    const [loading, setLoading] = useState(true);

    // Students state
    const [students, setStudents] = useState([]);
    const [filteredStudents, setFilteredStudents] = useState([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [studentSectionFilter, setStudentSectionFilter] = useState('');
    const [studentStatusFilter, setStudentStatusFilter] = useState('');
    const [open, setOpen] = useState(false);
    const [editStudentOpen, setEditStudentOpen] = useState(false);
    const [newStudent, setNewStudent] = useState({ name: '', roll_number: '', email: '', section_id: '' });
    const [editStudent, setEditStudent] = useState({ id: null, name: '', roll_number: '', email: '', section_id: '' });
    const [enrollOpen, setEnrollOpen] = useState(false);
    const [selectedStudent, setSelectedStudent] = useState(null);
    const [files, setFiles] = useState([]);
    const [isEnrolling, setIsEnrolling] = useState(false);

    // Sections state
    const [sections, setSections] = useState([]);
    const [filteredSections, setFilteredSections] = useState([]);
    const [sectionSearchQuery, setSectionSearchQuery] = useState('');
    const [sectionYearFilter, setSectionYearFilter] = useState('');
    const [sectionBranchFilter, setSectionBranchFilter] = useState('');
    const [sectionOpen, setSectionOpen] = useState(false);
    const [editSectionOpen, setEditSectionOpen] = useState(false);
    const [newSection, setNewSection] = useState({ name: '', academic_year: '', branch: '', section_code: '' });
    const [editSection, setEditSection] = useState({
        id: null,
        name: '',
        academic_year: '',
        branch: '',
        section_code: '',
    });

    // Faculty state
    const [faculty, setFaculty] = useState([]);
    const [filteredFaculty, setFilteredFaculty] = useState([]);
    const [facultySearchQuery, setFacultySearchQuery] = useState('');
    const [facultySectionFilter, setFacultySectionFilter] = useState('');
    const [facultyOpen, setFacultyOpen] = useState(false);
    const [newFaculty, setNewFaculty] = useState({
        username: '',
        full_name: '',
        password: '',
        email: '',
        section_ids: [],
    });
    const [assignSectionsOpen, setAssignSectionsOpen] = useState(false);
    const [assignTarget, setAssignTarget] = useState({ id: null, username: '', section_ids: [] });

    // Bulk import state
    const [bulkImportTarget, setBulkImportTarget] = useState(null);
    const [importFile, setImportFile] = useState(null);
    const [importSectionId, setImportSectionId] = useState('');
    const [importAcademicYear, setImportAcademicYear] = useState('');
    const [importDefaultPassword, setImportDefaultPassword] = useState('');
    const [importResult, setImportResult] = useState(null);
    const [isImporting, setIsImporting] = useState(false);

    // Enrolment quality feedback & replace state
    const [replaceEmbeddings, setReplaceEmbeddings] = useState(false);
    const [enrollResults, setEnrollResults] = useState([]);

    // Analytics state
    const [analyticsData, setAnalyticsData] = useState({ threshold: 75, students: [], defaulters_count: 0 });
    const [analyticsSectionId, setAnalyticsSectionId] = useState('');
    const [analyticsThreshold, setAnalyticsThreshold] = useState(75);
    const [isSendingAlerts, setIsSendingAlerts] = useState(false);

    // Bulk ZIP face enrolment state
    const [zipOpen, setZipOpen] = useState(false);
    const [zipFile, setZipFile] = useState(null);
    const [zipReplace, setZipReplace] = useState(false);
    const [zipResult, setZipResult] = useState(null);
    const [isZipEnrolling, setIsZipEnrolling] = useState(false);

    // Timetable state
    const [timetableSlots, setTimetableSlots] = useState([]);
    const [newSlot, setNewSlot] = useState({
        section_id: '',
        faculty_id: '',
        subject: '',
        day_of_week: 'Monday',
        start_time: '09:00',
        end_time: '10:00',
    });

    // Audit Log state
    const [auditLogs, setAuditLogs] = useState([]);
    const [auditFilters, setAuditFilters] = useState(() => ({
        action: '',
        search: '',
        ...getLast30DaysRange(),
    }));

    // Password reset state
    const [resetPasswordOpen, setResetPasswordOpen] = useState(false);
    const [resetTarget, setResetTarget] = useState({ userId: null, label: '' });
    const [resetForm, setResetForm] = useState({ new_password: '', force_first_login: true });

    // Section Student View state
    const [viewStudentsDialogOpen, setViewStudentsDialogOpen] = useState(false);
    const [viewStudentsList, setViewStudentsList] = useState([]);
    const [selectedSectionName, setSelectedSectionName] = useState('');

    // Webcam enrollment state
    const [enrollMode, setEnrollMode] = useState('upload');
    const [capturedImages, setCapturedImages] = useState([]);
    const webcamRef = useRef(null);

    useEffect(() => {
        const init = async () => {
            setLoading(true);
            await Promise.all([fetchStudents(), fetchSections(), fetchFaculty()]);
            setLoading(false);
        };
        init();
    }, []);

    useEffect(() => {
        const q = searchQuery.toLowerCase();
        const filtered = students.filter((student) => {
            const matchesSearch =
                student.name.toLowerCase().includes(q) || student.roll_number.toLowerCase().includes(q);
            const matchesSection = !studentSectionFilter || Number(student.section_id) === Number(studentSectionFilter);
            const isEnrolled = (student.embeddings?.length || 0) > 0;
            const matchesStatus =
                !studentStatusFilter ||
                (studentStatusFilter === 'enrolled' && isEnrolled) ||
                (studentStatusFilter === 'pending' && !isEnrolled);
            return matchesSearch && matchesSection && matchesStatus;
        });
        setFilteredStudents(filtered);
    }, [searchQuery, studentSectionFilter, studentStatusFilter, students]);

    useEffect(() => {
        const q = sectionSearchQuery.toLowerCase();
        const filtered = sections.filter((section) => {
            const matchesSearch =
                section.name.toLowerCase().includes(q) ||
                (section.academic_year || '').toLowerCase().includes(q) ||
                (section.branch || '').toLowerCase().includes(q) ||
                (section.section_code || '').toLowerCase().includes(q);
            const matchesYear = !sectionYearFilter || section.academic_year === sectionYearFilter;
            const matchesBranch = !sectionBranchFilter || section.branch === sectionBranchFilter;
            return matchesSearch && matchesYear && matchesBranch;
        });
        setFilteredSections(filtered);
    }, [sectionSearchQuery, sectionYearFilter, sectionBranchFilter, sections]);

    useEffect(() => {
        const q = facultySearchQuery.toLowerCase();
        const filtered = faculty.filter((f) => {
            const matchesSearch = f.username.toLowerCase().includes(q) || (f.full_name || '').toLowerCase().includes(q);
            const matchesSection =
                !facultySectionFilter ||
                (facultySectionFilter === 'all_access'
                    ? (f.section_ids?.length || 0) === 0
                    : (f.section_ids || []).includes(Number(facultySectionFilter)));
            return matchesSearch && matchesSection;
        });
        setFilteredFaculty(filtered);
    }, [facultySearchQuery, facultySectionFilter, faculty]);

    const fetchFaculty = async () => {
        try {
            const res = await api.get('/users/');
            const facultyList = res.data.filter((u) => u.role === 'faculty');
            setFaculty(facultyList);
            setFilteredFaculty(facultyList);
        } catch (err) {
            console.error(err);
        }
    };

    const fetchStudents = async () => {
        try {
            const res = await api.get('/students/');
            setStudents(res.data);
            setFilteredStudents(res.data);
        } catch (err) {
            console.error(err);
        }
    };

    const fetchSections = async () => {
        try {
            const res = await api.get('/sections/');
            setSections(res.data);
            setFilteredSections(res.data);
        } catch (err) {
            console.error(err);
        }
    };

    const [credentialsDialog, setCredentialsDialog] = useState(false);
    const [studentCredentials, setStudentCredentials] = useState(null);

    const handleCreateStudent = async () => {
        if (!newStudent.section_id) {
            alert('Please select a section');
            return;
        }
        const formData = new FormData();
        formData.append('name', newStudent.name);
        formData.append('roll_number', newStudent.roll_number);
        formData.append('email', newStudent.email || '');
        formData.append('section_id', newStudent.section_id);
        try {
            const response = await api.post('/students/', formData);
            setOpen(false);
            setNewStudent({ name: '', roll_number: '', section_id: '' });

            // Show credentials dialog
            setStudentCredentials(response.data);
            setCredentialsDialog(true);

            fetchStudents();
        } catch (error) {
            alert(error.response?.data?.detail || 'Failed to create student');
        }
    };

    const openEditStudentDialog = (student) => {
        setEditStudent({
            id: student.id,
            name: student.name,
            roll_number: student.roll_number,
            email: student.email || '',
            section_id: student.section_id,
        });
        setEditStudentOpen(true);
    };

    const handleUpdateStudent = async () => {
        const formData = new FormData();
        formData.append('name', editStudent.name);
        formData.append('roll_number', editStudent.roll_number);
        formData.append('email', editStudent.email || '');
        formData.append('section_id', editStudent.section_id);

        try {
            await api.put(`/students/${editStudent.id}`, formData);
            setEditStudentOpen(false);
            setEditStudent({ id: null, name: '', roll_number: '', email: '', section_id: '' });
            alert('Student updated successfully');
            fetchStudents();
        } catch (error) {
            alert(error.response?.data?.detail || 'Failed to update student');
        }
    };

    const handleEnroll = async () => {
        const formData = new FormData();
        formData.append('replace', String(replaceEmbeddings));

        if (enrollMode === 'upload') {
            if (!files.length) {
                alert('Please select files');
                return;
            }
            for (let i = 0; i < files.length; i++) {
                formData.append('files', files[i]);
            }
        } else {
            if (capturedImages.length === 0) {
                alert('Please capture at least one image');
                return;
            }
            for (let i = 0; i < capturedImages.length; i++) {
                const blob = await fetch(capturedImages[i]).then((res) => res.blob());
                formData.append('files', blob, `capture_${i}.jpg`);
            }
        }

        try {
            setIsEnrolling(true);
            const res = await api.post(`/students/${selectedStudent}/enroll`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            const results = res.data?.results || [];
            setEnrollResults(results);
            fetchStudents();

            const enrolledCount = res.data?.enrolled_count ?? results.filter((r) => r.status === 'enrolled').length;
            const totalFiles = res.data?.total_files ?? results.length;

            if (enrolledCount > 0 && enrolledCount === totalFiles) {
                alert(res.data?.message || 'Enrollment successful');
                setEnrollOpen(false);
                setFiles([]);
                setCapturedImages([]);
                setEnrollResults([]);
                setReplaceEmbeddings(false);
                setEnrollMode('upload');
            }
        } catch (error) {
            alert(error.response?.data?.detail || 'Enrollment failed');
        } finally {
            setIsEnrolling(false);
        }
    };

    const handleClearEmbeddings = async () => {
        if (!selectedStudent) return;
        if (!window.confirm('Clear all enrolled face data for this student?')) return;
        try {
            setIsEnrolling(true);
            const res = await api.delete(`/students/${selectedStudent}/embeddings`);
            alert(res.data?.message || 'Cleared face data');
            setEnrollResults([]);
            fetchStudents();
        } catch (error) {
            alert(error.response?.data?.detail || 'Failed to clear face data');
        } finally {
            setIsEnrolling(false);
        }
    };

    const openBulkImport = (target) => {
        setImportResult(null);
        setImportFile(null);
        setImportSectionId('');
        setImportAcademicYear('');
        setImportDefaultPassword('');
        setBulkImportTarget(target);
    };

    const handleBulkImport = async () => {
        const meta = BULK_IMPORT_META[bulkImportTarget];
        if (!meta) return;
        if (!importFile) {
            alert('Please select a CSV or Excel file');
            return;
        }
        const formData = new FormData();
        formData.append('file', importFile);
        if (bulkImportTarget === 'students' && importSectionId) {
            formData.append('section_id', importSectionId);
        }
        if (bulkImportTarget === 'sections' && importAcademicYear.trim()) {
            formData.append('academic_year', importAcademicYear.trim());
        }
        if (bulkImportTarget === 'faculty' && importDefaultPassword.trim()) {
            formData.append('default_password', importDefaultPassword.trim());
        }
        try {
            setIsImporting(true);
            const res = await api.post(meta.endpoint, formData);
            setImportResult(res.data);
            if (bulkImportTarget === 'students') fetchStudents();
            if (bulkImportTarget === 'sections') fetchSections();
            if (bulkImportTarget === 'faculty') fetchFaculty();
            if (bulkImportTarget === 'timetable') fetchTimetable();
        } catch (error) {
            alert(error.response?.data?.detail || meta.errorMessage);
        } finally {
            setIsImporting(false);
        }
    };

    const downloadImportedFacultyCredentials = () => {
        const rows = importResult?.created || [];
        if (!rows.length) return;
        const lines = [
            'username,full_name,role,email,sections,password',
            ...rows.map((u) =>
                [
                    u.username,
                    `"${u.full_name || ''}"`,
                    u.role,
                    u.email || '',
                    `"${(u.sections || []).join(', ') || 'All Sections'}"`,
                    `"${u.password || ''}"`,
                ].join(','),
            ),
        ];
        downloadCsvText('imported_faculty_credentials.csv', lines.join('\n'));
    };

    const downloadSampleExcel = async () => {
        if (!bulkImportTarget) return;
        try {
            const res = await api.get('/students/import-template', {
                params: { target: bulkImportTarget },
                responseType: 'blob',
            });
            const url = window.URL.createObjectURL(new Blob([res.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `${bulkImportTarget}_template.xlsx`);
            document.body.appendChild(link);
            link.click();
            link.remove();
        } catch (error) {
            alert(error.response?.data?.detail || 'Failed to download Excel template');
        }
    };

    const fetchAnalytics = async (secId = analyticsSectionId, thresh = analyticsThreshold) => {
        try {
            const params = { threshold: thresh };
            if (secId) params.section_id = secId;
            const res = await api.get('/attendance/analytics', { params });
            setAnalyticsData(res.data);
        } catch (err) {
            console.error('Failed to fetch analytics', err);
        }
    };

    const handleSendLowAttendanceAlerts = async () => {
        if (!analyticsSectionId) {
            alert('Select a section first to send low-attendance alerts.');
            return;
        }
        try {
            setIsSendingAlerts(true);
            const res = await api.post('/attendance/alerts/low-attendance', {
                section_id: Number(analyticsSectionId),
                threshold: Number(analyticsThreshold),
            });
            alert(res.data?.message || 'Alerts sent');
        } catch (error) {
            alert(error.response?.data?.detail || 'Failed to send alerts');
        } finally {
            setIsSendingAlerts(false);
        }
    };

    const downloadAnalyticsCsv = () => {
        const rows = analyticsData.students || [];
        const headers = ['Name', 'Roll Number', 'Section', 'Sessions', 'Present', 'Late', 'Attendance %'];
        const lines = [
            headers.join(','),
            ...rows.map((r) =>
                [
                    `"${r.name}"`,
                    r.roll_number,
                    `"${r.section_name}"`,
                    r.total_sessions,
                    r.present_count,
                    r.late_count,
                    r.attendance_percentage,
                ].join(','),
            ),
        ];
        const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', 'attendance_analytics.csv');
        document.body.appendChild(link);
        link.click();
        link.remove();
    };

    const downloadRegisterExcel = async () => {
        if (!analyticsSectionId) {
            alert('Select a section first to export the register.');
            return;
        }
        try {
            const res = await api.get('/attendance/register', {
                params: { section_id: analyticsSectionId, format: 'excel' },
                responseType: 'blob',
            });
            const url = window.URL.createObjectURL(new Blob([res.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `register_section_${analyticsSectionId}.xlsx`);
            document.body.appendChild(link);
            link.click();
            link.remove();
        } catch (error) {
            alert(error.response?.data?.detail || 'No sessions found to export');
        }
    };

    const handleBulkZipEnroll = async () => {
        if (!zipFile) {
            alert('Please select a .zip archive');
            return;
        }
        const formData = new FormData();
        formData.append('file', zipFile);
        formData.append('replace', String(zipReplace));
        try {
            setIsZipEnrolling(true);
            const res = await api.post('/students/enroll-zip', formData);
            setZipResult(res.data);
            fetchStudents();
        } catch (error) {
            alert(error.response?.data?.detail || 'Bulk ZIP enrolment failed');
        } finally {
            setIsZipEnrolling(false);
        }
    };

    const fetchTimetable = async () => {
        try {
            const res = await api.get('/timetable/');
            setTimetableSlots(res.data || []);
        } catch (error) {
            console.error('Failed to fetch timetable', error);
        }
    };

    const handleCreateTimetableSlot = async () => {
        if (!newSlot.section_id || !newSlot.subject.trim()) {
            alert('Section and subject are required');
            return;
        }
        try {
            await api.post('/timetable/', {
                section_id: Number(newSlot.section_id),
                faculty_id: newSlot.faculty_id ? Number(newSlot.faculty_id) : null,
                subject: newSlot.subject.trim(),
                day_of_week: newSlot.day_of_week,
                start_time: newSlot.start_time,
                end_time: newSlot.end_time,
            });
            setNewSlot({ ...newSlot, subject: '' });
            fetchTimetable();
        } catch (error) {
            alert(error.response?.data?.detail || 'Failed to add timetable slot');
        }
    };

    const handleDeleteTimetableSlot = async (slotId) => {
        try {
            await api.delete(`/timetable/${slotId}`);
            fetchTimetable();
        } catch (error) {
            alert(error.response?.data?.detail || 'Failed to delete slot');
        }
    };

    const fetchAuditLogs = async (filters = auditFilters) => {
        try {
            const params = {};
            if (filters.action) params.action = filters.action;
            if (filters.search?.trim()) params.search = filters.search.trim();
            if (filters.start_date) params.start_date = filters.start_date;
            if (filters.end_date) params.end_date = filters.end_date;
            const res = await api.get('/audit-logs/', { params });
            setAuditLogs(res.data || []);
        } catch (error) {
            console.error('Failed to fetch audit logs', error);
        }
    };

    const captureImage = () => {
        if (webcamRef.current) {
            const imageSrc = webcamRef.current.getScreenshot();
            if (imageSrc) {
                setCapturedImages([...capturedImages, imageSrc]);
            }
        }
    };

    const removeCapturedImage = (index) => {
        setCapturedImages(capturedImages.filter((_, i) => i !== index));
    };

    const handleCreateSection = async () => {
        try {
            await api.post('/sections/', newSection);
            setSectionOpen(false);
            setNewSection({ name: '', academic_year: '', branch: '', section_code: '' });
            fetchSections();
        } catch (error) {
            alert(error.response?.data?.detail || 'Failed to create section');
        }
    };

    const handleUpdateSection = async () => {
        try {
            await api.put(`/sections/${editSection.id}`, {
                name: editSection.name,
                academic_year: editSection.academic_year,
                branch: editSection.branch || null,
                section_code: editSection.section_code || null,
            });
            setEditSectionOpen(false);
            setEditSection({ id: null, name: '', academic_year: '', branch: '', section_code: '' });
            fetchSections();
        } catch (error) {
            alert(error.response?.data?.detail || 'Failed to update section');
        }
    };

    const handleDeleteSection = async (sectionId) => {
        if (!window.confirm('Are you sure you want to delete this section?')) return;
        try {
            await api.delete(`/sections/${sectionId}`);
            fetchSections();
        } catch (error) {
            alert(error.response?.data?.detail || 'Failed to delete section');
        }
    };

    const openEditDialog = (section) => {
        setEditSection({
            id: section.id,
            name: section.name,
            academic_year: section.academic_year,
            branch: section.branch || '',
            section_code: section.section_code || '',
        });
        setEditSectionOpen(true);
    };

    const handleDeleteStudent = async (studentId) => {
        if (!window.confirm('Are you sure you want to delete this student? This action cannot be undone.')) return;
        try {
            await api.delete(`/students/${studentId}`);
            alert('Student deleted successfully');
            fetchStudents();
        } catch (error) {
            alert(error.response?.data?.detail || 'Failed to delete student');
        }
    };

    const handleCreateFaculty = async () => {
        try {
            await api.post('/users/', {
                username: newFaculty.username,
                full_name: newFaculty.full_name || null,
                password: newFaculty.password,
                role: 'faculty',
                email: newFaculty.email || null,
                section_ids: newFaculty.section_ids || [],
            });
            setFacultyOpen(false);
            setNewFaculty({ username: '', full_name: '', password: '', email: '', section_ids: [] });
            fetchFaculty();
        } catch (error) {
            alert(error.response?.data?.detail || 'Failed to create faculty');
        }
    };

    const openAssignSectionsDialog = (fac) => {
        setAssignTarget({
            id: fac.id,
            username: fac.username,
            section_ids: fac.section_ids || [],
        });
        setAssignSectionsOpen(true);
    };

    const handleSaveFacultySections = async () => {
        try {
            await api.put(`/users/${assignTarget.id}/sections`, {
                section_ids: assignTarget.section_ids || [],
            });
            setAssignSectionsOpen(false);
            fetchFaculty();
        } catch (error) {
            alert(error.response?.data?.detail || 'Failed to update faculty sections');
        }
    };

    const openResetPasswordDialog = (userId, label) => {
        setResetTarget({ userId, label });
        setResetForm({ new_password: '', force_first_login: true });
        setResetPasswordOpen(true);
    };

    const handleResetPassword = async () => {
        if (!resetForm.new_password) {
            alert('Please enter a new password');
            return;
        }
        try {
            await api.post(`/users/${resetTarget.userId}/reset-password`, {
                new_password: resetForm.new_password,
                force_first_login: resetForm.force_first_login,
            });
            setResetPasswordOpen(false);
            alert(`Password reset successfully for ${resetTarget.label}`);
        } catch (error) {
            alert(error.response?.data?.detail || 'Failed to reset password');
        }
    };

    const handleDeleteFaculty = async (userId) => {
        if (!window.confirm('Are you sure you want to delete this faculty member?')) return;
        try {
            await api.delete(`/users/${userId}`);
            alert('Faculty deleted successfully');
            fetchFaculty();
        } catch (error) {
            alert(error.response?.data?.detail || 'Failed to delete faculty');
        }
    };

    const handleViewStudents = (section) => {
        const sectionStudents = students.filter((s) => s.section_id === section.id);
        setViewStudentsList(sectionStudents);
        setSelectedSectionName(section.name);
        setViewStudentsDialogOpen(true);
    };

    if (loading) {
        return <Loader fullScreen />;
    }

    const enrolledCount = students.filter((s) => s.embeddings?.length > 0).length;
    const pendingCount = students.length - enrolledCount;
    const sectionYearOptions = Array.from(new Set(sections.map((s) => s.academic_year).filter(Boolean)));
    const sectionBranchOptions = Array.from(new Set(sections.map((s) => s.branch).filter(Boolean)));

    return (
        <Box sx={{ minHeight: '100vh', backgroundColor: 'background.default' }}>
            <Navbar title="Admin Dashboard" />

            <PageHeader
                title="Administration"
                subtitle="Manage students, sections, face enrolments, and faculty access"
            />

            <Container maxWidth="xl" sx={{ py: 4 }}>
                {/* Stats Cards */}
                <Box
                    sx={{
                        display: 'grid',
                        gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' },
                        gap: 2.5,
                        mb: 3,
                    }}
                >
                    <Card>
                        <CardContent sx={{ p: 3 }}>
                            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                                Total Students
                            </Typography>
                            <Typography
                                variant="h3"
                                sx={{ fontWeight: 500, fontVariantNumeric: 'tabular-nums', color: 'text.primary' }}
                            >
                                {students.length}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                                Across {sections.length} sections
                            </Typography>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardContent sx={{ p: 3 }}>
                            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                                Enrolled Faces
                            </Typography>
                            <Typography
                                variant="h3"
                                sx={{ fontWeight: 500, fontVariantNumeric: 'tabular-nums', color: 'primary.main' }}
                            >
                                {enrolledCount}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                                {pendingCount} pending enrolment
                            </Typography>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardContent sx={{ p: 3 }}>
                            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                                Faculty Accounts
                            </Typography>
                            <Typography
                                variant="h3"
                                sx={{ fontWeight: 500, fontVariantNumeric: 'tabular-nums', color: 'text.primary' }}
                            >
                                {faculty.length}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                                {sections.length} active sections
                            </Typography>
                        </CardContent>
                    </Card>
                </Box>

                {/* Tabs */}
                <Paper elevation={1} sx={{ mb: 3, borderRadius: '12px' }}>
                    <Tabs
                        value={tabValue}
                        onChange={(e, newValue) => {
                            setTabValue(newValue);
                            if (newValue === 3) fetchAnalytics();
                            if (newValue === 4) fetchTimetable();
                            if (newValue === 5) fetchAuditLogs();
                        }}
                        variant="scrollable"
                        scrollButtons="auto"
                        sx={{
                            borderBottom: 1,
                            borderColor: 'divider',
                            px: 1,
                        }}
                    >
                        <Tab label="Students" icon={<PersonAdd sx={{ fontSize: 18 }} />} iconPosition="start" />
                        <Tab label="Sections" icon={<School sx={{ fontSize: 18 }} />} iconPosition="start" />
                        <Tab label="Faculty" icon={<Groups sx={{ fontSize: 18 }} />} iconPosition="start" />
                        <Tab label="Analytics" icon={<BarChart sx={{ fontSize: 18 }} />} iconPosition="start" />
                        <Tab label="Timetable" icon={<Schedule sx={{ fontSize: 18 }} />} iconPosition="start" />
                        <Tab label="Audit Log" icon={<HistoryEdu sx={{ fontSize: 18 }} />} iconPosition="start" />
                    </Tabs>
                </Paper>

                {/* Students Tab */}
                {tabValue === 0 && (
                    <Paper elevation={1} sx={{ p: 3, borderRadius: '12px' }}>
                        <Box
                            sx={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                flexWrap: 'wrap',
                                gap: 2,
                                mb: 3,
                            }}
                        >
                            <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
                                <TextField
                                    placeholder="Search students"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    size="small"
                                    sx={{ width: 240 }}
                                    InputProps={{
                                        startAdornment: (
                                            <InputAdornment position="start">
                                                <SearchIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
                                            </InputAdornment>
                                        ),
                                    }}
                                />
                                <FormControl size="small" sx={{ minWidth: 180 }}>
                                    <InputLabel id="admin-section-label" shrink>
                                        Section
                                    </InputLabel>
                                    <Select
                                        labelId="admin-section-label"
                                        displayEmpty
                                        notched
                                        value={studentSectionFilter}
                                        label="Section"
                                        onChange={(e) => setStudentSectionFilter(e.target.value)}
                                    >
                                        <MenuItem value="">All Sections</MenuItem>
                                        {sections.map((section) => (
                                            <MenuItem key={section.id} value={section.id}>
                                                {section.name}
                                            </MenuItem>
                                        ))}
                                    </Select>
                                </FormControl>
                                <FormControl size="small" sx={{ minWidth: 150 }}>
                                    <InputLabel id="admin-face-status-label" shrink>
                                        Face Status
                                    </InputLabel>
                                    <Select
                                        labelId="admin-face-status-label"
                                        displayEmpty
                                        notched
                                        value={studentStatusFilter}
                                        label="Face Status"
                                        onChange={(e) => setStudentStatusFilter(e.target.value)}
                                    >
                                        <MenuItem value="">All Statuses</MenuItem>
                                        <MenuItem value="enrolled">Enrolled</MenuItem>
                                        <MenuItem value="pending">Pending</MenuItem>
                                    </Select>
                                </FormControl>
                            </Box>
                            <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
                                <Button
                                    variant="outlined"
                                    startIcon={<UploadFile sx={{ fontSize: 18 }} />}
                                    onClick={() => openBulkImport('students')}
                                >
                                    Import CSV / Excel
                                </Button>
                                <Button
                                    variant="outlined"
                                    startIcon={<FolderZip sx={{ fontSize: 18 }} />}
                                    onClick={() => {
                                        setZipResult(null);
                                        setZipFile(null);
                                        setZipOpen(true);
                                    }}
                                >
                                    Bulk Face ZIP
                                </Button>
                                <Button
                                    variant="contained"
                                    startIcon={<AddIcon sx={{ fontSize: 18 }} />}
                                    onClick={() => setOpen(true)}
                                >
                                    Add Student
                                </Button>
                            </Box>
                        </Box>

                        {filteredStudents.length === 0 ? (
                            <EmptyState
                                title="No students found"
                                description="Get started by adding your first student"
                                action={
                                    <Button variant="contained" startIcon={<AddIcon />} onClick={() => setOpen(true)}>
                                        Add Student
                                    </Button>
                                }
                            />
                        ) : (
                            <TableContainer>
                                <Table>
                                    <TableHead>
                                        <TableRow>
                                            <TableCell sx={{ fontWeight: 600 }}>Name</TableCell>
                                            <TableCell sx={{ fontWeight: 600 }}>Roll Number</TableCell>
                                            <TableCell sx={{ fontWeight: 600 }}>Section</TableCell>
                                            <TableCell sx={{ fontWeight: 600 }}>Status</TableCell>
                                            <TableCell align="right" sx={{ fontWeight: 600 }}>
                                                Actions
                                            </TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {filteredStudents.map((student) => (
                                            <TableRow key={student.id} hover>
                                                <TableCell>{student.name}</TableCell>
                                                <TableCell>{student.roll_number}</TableCell>
                                                <TableCell>
                                                    {sections.find((s) => s.id === student.section_id)?.name || 'N/A'}
                                                </TableCell>
                                                <TableCell>
                                                    <Chip
                                                        label={student.embeddings?.length > 0 ? 'Enrolled' : 'Pending'}
                                                        size="small"
                                                        color={student.embeddings?.length > 0 ? 'success' : 'default'}
                                                    />
                                                </TableCell>
                                                <TableCell align="right">
                                                    <Tooltip title="Enroll Face">
                                                        <IconButton
                                                            size="small"
                                                            color="primary"
                                                            onClick={() => {
                                                                setSelectedStudent(student.id);
                                                                setEnrollOpen(true);
                                                            }}
                                                        >
                                                            <CameraAltIcon />
                                                        </IconButton>
                                                    </Tooltip>
                                                    <Tooltip title="Edit Student Info">
                                                        <IconButton
                                                            size="small"
                                                            color="primary"
                                                            onClick={() => openEditStudentDialog(student)}
                                                        >
                                                            <EditIcon />
                                                        </IconButton>
                                                    </Tooltip>
                                                    {student.user_id && (
                                                        <Tooltip title="Reset Password">
                                                            <IconButton
                                                                size="small"
                                                                color="warning"
                                                                onClick={() =>
                                                                    openResetPasswordDialog(
                                                                        student.user_id,
                                                                        `${student.name} (${student.roll_number})`,
                                                                    )
                                                                }
                                                            >
                                                                <LockReset />
                                                            </IconButton>
                                                        </Tooltip>
                                                    )}
                                                    <Tooltip title="Delete Student">
                                                        <IconButton
                                                            size="small"
                                                            color="error"
                                                            onClick={() => handleDeleteStudent(student.id)}
                                                        >
                                                            <DeleteIcon />
                                                        </IconButton>
                                                    </Tooltip>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </TableContainer>
                        )}
                    </Paper>
                )}

                {/* Sections Tab */}
                {tabValue === 1 && (
                    <Paper elevation={1} sx={{ p: 3, borderRadius: '12px' }}>
                        <Box
                            sx={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                flexWrap: 'wrap',
                                gap: 2,
                                mb: 3,
                            }}
                        >
                            <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
                                <TextField
                                    placeholder="Search sections"
                                    value={sectionSearchQuery}
                                    onChange={(e) => setSectionSearchQuery(e.target.value)}
                                    size="small"
                                    sx={{ width: 240 }}
                                    InputProps={{
                                        startAdornment: (
                                            <InputAdornment position="start">
                                                <SearchIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
                                            </InputAdornment>
                                        ),
                                    }}
                                />
                                <FormControl size="small" sx={{ minWidth: 140 }}>
                                    <InputLabel id="admin-year-label" shrink>
                                        Year
                                    </InputLabel>
                                    <Select
                                        labelId="admin-year-label"
                                        displayEmpty
                                        notched
                                        value={sectionYearFilter}
                                        label="Year"
                                        onChange={(e) => setSectionYearFilter(e.target.value)}
                                    >
                                        <MenuItem value="">All Years</MenuItem>
                                        {sectionYearOptions.map((yr) => (
                                            <MenuItem key={yr} value={yr}>
                                                {yr}
                                            </MenuItem>
                                        ))}
                                    </Select>
                                </FormControl>
                                <FormControl size="small" sx={{ minWidth: 140 }}>
                                    <InputLabel id="admin-branch-label" shrink>
                                        Branch
                                    </InputLabel>
                                    <Select
                                        labelId="admin-branch-label"
                                        displayEmpty
                                        notched
                                        value={sectionBranchFilter}
                                        label="Branch"
                                        onChange={(e) => setSectionBranchFilter(e.target.value)}
                                    >
                                        <MenuItem value="">All Branches</MenuItem>
                                        {sectionBranchOptions.map((br) => (
                                            <MenuItem key={br} value={br}>
                                                {br}
                                            </MenuItem>
                                        ))}
                                    </Select>
                                </FormControl>
                            </Box>
                            <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
                                <Button
                                    variant="outlined"
                                    startIcon={<UploadFile sx={{ fontSize: 18 }} />}
                                    onClick={() => openBulkImport('sections')}
                                >
                                    Import CSV / Excel
                                </Button>
                                <Button
                                    variant="contained"
                                    startIcon={<AddIcon sx={{ fontSize: 18 }} />}
                                    onClick={() => setSectionOpen(true)}
                                >
                                    Add Section
                                </Button>
                            </Box>
                        </Box>

                        {filteredSections.length === 0 ? (
                            <EmptyState
                                icon={School}
                                title="No sections found"
                                description="Create your first section to organize students"
                                action={
                                    <Button
                                        variant="contained"
                                        startIcon={<AddIcon />}
                                        onClick={() => setSectionOpen(true)}
                                    >
                                        Add Section
                                    </Button>
                                }
                            />
                        ) : (
                            <TableContainer>
                                <Table>
                                    <TableHead>
                                        <TableRow>
                                            <TableCell sx={{ fontWeight: 600 }}>Section Name</TableCell>
                                            <TableCell sx={{ fontWeight: 600 }}>Year</TableCell>
                                            <TableCell sx={{ fontWeight: 600 }}>Branch</TableCell>
                                            <TableCell sx={{ fontWeight: 600 }}>Section</TableCell>
                                            <TableCell align="right" sx={{ fontWeight: 600 }}>
                                                Actions
                                            </TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {filteredSections.map((section) => (
                                            <TableRow key={section.id} hover>
                                                <TableCell>{section.name}</TableCell>
                                                <TableCell>{section.academic_year}</TableCell>
                                                <TableCell>{section.branch || '—'}</TableCell>
                                                <TableCell>{section.section_code || '—'}</TableCell>
                                                <TableCell align="right">
                                                    <Tooltip title="View Students">
                                                        <IconButton
                                                            size="small"
                                                            color="info"
                                                            onClick={() => handleViewStudents(section)}
                                                        >
                                                            <Visibility />
                                                        </IconButton>
                                                    </Tooltip>
                                                    <Tooltip title="Edit">
                                                        <IconButton
                                                            size="small"
                                                            color="primary"
                                                            onClick={() => openEditDialog(section)}
                                                        >
                                                            <EditIcon />
                                                        </IconButton>
                                                    </Tooltip>
                                                    <Tooltip title="Delete">
                                                        <IconButton
                                                            size="small"
                                                            color="error"
                                                            onClick={() => handleDeleteSection(section.id)}
                                                        >
                                                            <DeleteIcon />
                                                        </IconButton>
                                                    </Tooltip>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </TableContainer>
                        )}
                    </Paper>
                )}

                {/* Faculty Tab */}
                {tabValue === 2 && (
                    <Paper elevation={1} sx={{ p: 3, borderRadius: '12px' }}>
                        <Box
                            sx={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                flexWrap: 'wrap',
                                gap: 2,
                                mb: 3,
                            }}
                        >
                            <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
                                <TextField
                                    placeholder="Search faculty"
                                    value={facultySearchQuery}
                                    onChange={(e) => setFacultySearchQuery(e.target.value)}
                                    size="small"
                                    sx={{ width: 240 }}
                                    InputProps={{
                                        startAdornment: (
                                            <InputAdornment position="start">
                                                <SearchIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
                                            </InputAdornment>
                                        ),
                                    }}
                                />
                                <FormControl size="small" sx={{ minWidth: 200 }}>
                                    <InputLabel id="admin-assigned-section-label" shrink>
                                        Assigned Section
                                    </InputLabel>
                                    <Select
                                        labelId="admin-assigned-section-label"
                                        displayEmpty
                                        notched
                                        value={facultySectionFilter}
                                        label="Assigned Section"
                                        onChange={(e) => setFacultySectionFilter(e.target.value)}
                                    >
                                        <MenuItem value="">All Sections</MenuItem>
                                        <MenuItem value="all_access">Unrestricted (All)</MenuItem>
                                        {sections.map((section) => (
                                            <MenuItem key={section.id} value={section.id}>
                                                {section.name}
                                            </MenuItem>
                                        ))}
                                    </Select>
                                </FormControl>
                            </Box>
                            <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
                                <Button
                                    variant="outlined"
                                    startIcon={<UploadFile sx={{ fontSize: 18 }} />}
                                    onClick={() => openBulkImport('faculty')}
                                >
                                    Import CSV / Excel
                                </Button>
                                <Button
                                    variant="contained"
                                    startIcon={<AddIcon sx={{ fontSize: 18 }} />}
                                    onClick={() => setFacultyOpen(true)}
                                >
                                    Add Faculty
                                </Button>
                            </Box>
                        </Box>

                        {filteredFaculty.length === 0 ? (
                            <EmptyState
                                icon={Groups}
                                title="No faculty found"
                                description="Add faculty members to the system"
                                action={
                                    <Button
                                        variant="contained"
                                        startIcon={<AddIcon />}
                                        onClick={() => setFacultyOpen(true)}
                                    >
                                        Add Faculty
                                    </Button>
                                }
                            />
                        ) : (
                            <TableContainer>
                                <Table>
                                    <TableHead>
                                        <TableRow>
                                            <TableCell sx={{ fontWeight: 600 }}>Name</TableCell>
                                            <TableCell sx={{ fontWeight: 600 }}>Username</TableCell>
                                            <TableCell sx={{ fontWeight: 600 }}>Role</TableCell>
                                            <TableCell sx={{ fontWeight: 600 }}>Assigned Sections</TableCell>
                                            <TableCell align="right" sx={{ fontWeight: 600 }}>
                                                Actions
                                            </TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {filteredFaculty.map((fac) => (
                                            <TableRow key={fac.id} hover>
                                                <TableCell>{fac.full_name || '—'}</TableCell>
                                                <TableCell>{fac.username}</TableCell>
                                                <TableCell>
                                                    <Chip label="Faculty" size="small" color="primary" />
                                                </TableCell>
                                                <TableCell>
                                                    {fac.section_ids?.length > 0 ? (
                                                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                                                            {fac.section_ids.map((sid) => (
                                                                <Chip
                                                                    key={sid}
                                                                    size="small"
                                                                    variant="outlined"
                                                                    label={
                                                                        sections.find((s) => s.id === sid)?.name ||
                                                                        `Section ${sid}`
                                                                    }
                                                                />
                                                            ))}
                                                        </Box>
                                                    ) : (
                                                        <Chip label="All Sections" size="small" variant="outlined" />
                                                    )}
                                                </TableCell>
                                                <TableCell align="right">
                                                    <Tooltip title="Assign Sections">
                                                        <IconButton
                                                            size="small"
                                                            color="primary"
                                                            onClick={() => openAssignSectionsDialog(fac)}
                                                        >
                                                            <School />
                                                        </IconButton>
                                                    </Tooltip>
                                                    <Tooltip title="Reset Password">
                                                        <IconButton
                                                            size="small"
                                                            color="warning"
                                                            onClick={() =>
                                                                openResetPasswordDialog(fac.id, fac.username)
                                                            }
                                                        >
                                                            <LockReset />
                                                        </IconButton>
                                                    </Tooltip>
                                                    <Tooltip title="Delete">
                                                        <IconButton
                                                            size="small"
                                                            color="error"
                                                            onClick={() => handleDeleteFaculty(fac.id)}
                                                        >
                                                            <DeleteIcon />
                                                        </IconButton>
                                                    </Tooltip>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </TableContainer>
                        )}
                    </Paper>
                )}

                {/* Analytics Tab */}
                {tabValue === 3 && (
                    <AdminAnalyticsTab
                        sections={sections}
                        analyticsData={analyticsData}
                        analyticsSectionId={analyticsSectionId}
                        setAnalyticsSectionId={setAnalyticsSectionId}
                        analyticsThreshold={analyticsThreshold}
                        setAnalyticsThreshold={setAnalyticsThreshold}
                        fetchAnalytics={fetchAnalytics}
                        downloadAnalyticsCsv={downloadAnalyticsCsv}
                        downloadRegisterExcel={downloadRegisterExcel}
                        handleSendLowAttendanceAlerts={handleSendLowAttendanceAlerts}
                        isSendingAlerts={isSendingAlerts}
                    />
                )}

                {/* Timetable Tab */}
                {tabValue === 4 && (
                    <TimetableTab
                        sections={sections}
                        faculty={faculty}
                        timetableSlots={timetableSlots}
                        newSlot={newSlot}
                        setNewSlot={setNewSlot}
                        handleCreateTimetableSlot={handleCreateTimetableSlot}
                        handleDeleteTimetableSlot={handleDeleteTimetableSlot}
                        onOpenImport={() => openBulkImport('timetable')}
                    />
                )}

                {/* Audit Log Tab */}
                {tabValue === 5 && (
                    <AuditLogTab
                        auditLogs={auditLogs}
                        auditFilters={auditFilters}
                        setAuditFilters={setAuditFilters}
                        fetchAuditLogs={fetchAuditLogs}
                    />
                )}
            </Container>

            {/* Bulk ZIP Face Enrolment Dialog */}
            <Dialog open={zipOpen} onClose={() => !isZipEnrolling && setZipOpen(false)} maxWidth="sm" fullWidth>
                <DialogTitle sx={{ fontWeight: 500 }}>Bulk Face Enrolment (ZIP)</DialogTitle>
                <DialogContent>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
                        <Alert severity="info">
                            Upload a <strong>.zip</strong> containing photos named by roll number (e.g.{' '}
                            <code>CS24012.jpg</code> or <code>CS24012/front.jpg</code>).
                        </Alert>
                        <Button component="label" variant="outlined" size="small">
                            Choose ZIP File
                            <input
                                type="file"
                                hidden
                                accept=".zip"
                                onChange={(e) => setZipFile(e.target.files?.[0] || null)}
                            />
                        </Button>
                        {zipFile && (
                            <Typography variant="caption" color="text.secondary">
                                Selected: {zipFile.name}
                            </Typography>
                        )}
                        <FormControlLabel
                            control={
                                <Checkbox checked={zipReplace} onChange={(e) => setZipReplace(e.target.checked)} />
                            }
                            label="Replace existing face embeddings for matched students"
                        />
                        {zipResult && (
                            <Alert severity={zipResult.enrolled_images > 0 ? 'success' : 'warning'}>
                                {zipResult.message}
                                {zipResult.errors?.length > 0 && (
                                    <Box sx={{ mt: 1, fontSize: '0.75rem' }}>
                                        {zipResult.errors.slice(0, 5).map((err, i) => (
                                            <div key={i}>{err}</div>
                                        ))}
                                    </Box>
                                )}
                            </Alert>
                        )}
                    </Box>
                </DialogContent>
                <DialogActions sx={{ p: 2 }}>
                    <Button onClick={() => setZipOpen(false)} disabled={isZipEnrolling}>
                        Close
                    </Button>
                    <Button variant="contained" onClick={handleBulkZipEnroll} disabled={isZipEnrolling || !zipFile}>
                        {isZipEnrolling ? 'Enrolling...' : 'Upload & Enrol'}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Shared Bulk CSV / Excel Import Dialog */}
            <BulkImportDialog
                open={Boolean(bulkImportTarget)}
                onClose={() => setBulkImportTarget(null)}
                title={BULK_IMPORT_META[bulkImportTarget]?.title || 'Import CSV / Excel'}
                description={
                    bulkImportTarget === 'sections' ? (
                        <>
                            Upload a <code>.csv</code> or <code>.xlsx</code> file with columns <strong>year</strong>,{' '}
                            <strong>branch</strong>, and <strong>section</strong> (or <strong>name</strong> +{' '}
                            <strong>academic_year</strong>). Combined names like <code>3rd Year - CSE - A</code> are
                            generated automatically.
                        </>
                    ) : bulkImportTarget === 'faculty' ? (
                        <>
                            Upload a <code>.csv</code> or <code>.xlsx</code> file with column <strong>username</strong>,
                            plus optional <strong>full_name</strong>, <strong>password</strong>, <strong>email</strong>,
                            and comma-separated <strong>sections</strong> (blank = All Sections). If password is empty,
                            the default below or an auto-generated password is used.
                        </>
                    ) : bulkImportTarget === 'timetable' ? (
                        <>
                            Upload a <code>.csv</code> or <code>.xlsx</code> file with columns <strong>section</strong>,{' '}
                            <strong>subject</strong>, <strong>day_of_week</strong>, <strong>start_time</strong>,{' '}
                            <strong>end_time</strong>, and optional <strong>faculty</strong>.
                        </>
                    ) : (
                        <>
                            Upload a <code>.csv</code> or <code>.xlsx</code> file with columns <strong>name</strong>,{' '}
                            <strong>roll_number</strong>, optional <strong>email</strong>, and <strong>section</strong>{' '}
                            (or pick a default section below).
                        </>
                    )
                }
                sampleCsvFilename={BULK_IMPORT_META[bulkImportTarget]?.sampleFilename}
                sampleCsvContent={BULK_IMPORT_META[bulkImportTarget]?.sampleCsv}
                onDownloadExcel={downloadSampleExcel}
                file={importFile}
                onFileChange={setImportFile}
                isImporting={isImporting}
                onSubmit={handleBulkImport}
                result={importResult}
                extraResultAction={
                    bulkImportTarget === 'faculty' && importResult?.created?.length > 0 ? (
                        <Button size="small" variant="outlined" onClick={downloadImportedFacultyCredentials}>
                            Download Faculty Credentials CSV
                        </Button>
                    ) : null
                }
                extraFields={
                    bulkImportTarget === 'students' ? (
                        <FormControl fullWidth size="small">
                            <InputLabel id="admin-default-section-optional-label">
                                Default Section (Optional)
                            </InputLabel>
                            <Select
                                labelId="admin-default-section-optional-label"
                                value={importSectionId}
                                label="Default Section (Optional)"
                                onChange={(e) => setImportSectionId(e.target.value)}
                            >
                                <MenuItem value="">Use file column</MenuItem>
                                {sections.map((section) => (
                                    <MenuItem key={section.id} value={section.id}>
                                        {section.name}
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>
                    ) : bulkImportTarget === 'sections' ? (
                        <TextField
                            label="Default Academic Year (Optional)"
                            size="small"
                            placeholder="e.g. 2026-2027"
                            fullWidth
                            value={importAcademicYear}
                            onChange={(e) => setImportAcademicYear(e.target.value)}
                        />
                    ) : bulkImportTarget === 'faculty' ? (
                        <TextField
                            label="Default Password for Blank Rows (Optional)"
                            size="small"
                            type="password"
                            placeholder="Leave empty to auto-generate per faculty"
                            fullWidth
                            value={importDefaultPassword}
                            onChange={(e) => setImportDefaultPassword(e.target.value)}
                        />
                    ) : null
                }
            />

            {/* Create Student Dialog */}
            <Dialog open={open} onClose={() => setOpen(false)} maxWidth="sm" fullWidth>
                <DialogTitle sx={{ fontWeight: 600 }}>Add New Student</DialogTitle>
                <DialogContent>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 2 }}>
                        <TextField
                            label="Student Name"
                            fullWidth
                            value={newStudent.name}
                            onChange={(e) => setNewStudent({ ...newStudent, name: e.target.value })}
                        />
                        <TextField
                            label="Roll Number"
                            fullWidth
                            value={newStudent.roll_number}
                            onChange={(e) => setNewStudent({ ...newStudent, roll_number: e.target.value })}
                        />
                        <TextField
                            label="Email Address"
                            type="email"
                            fullWidth
                            value={newStudent.email}
                            onChange={(e) => setNewStudent({ ...newStudent, email: e.target.value })}
                        />
                        <FormControl fullWidth>
                            <InputLabel id="admin-section-label-2">Section</InputLabel>
                            <Select
                                labelId="admin-section-label-2"
                                value={newStudent.section_id}
                                label="Section"
                                onChange={(e) => setNewStudent({ ...newStudent, section_id: e.target.value })}
                            >
                                {sections.map((section) => (
                                    <MenuItem key={section.id} value={section.id}>
                                        {section.name}
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>
                    </Box>
                </DialogContent>
                <DialogActions sx={{ p: 2.5 }}>
                    <Button onClick={() => setOpen(false)}>Cancel</Button>
                    <Button variant="contained" onClick={handleCreateStudent}>
                        Create Student
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Edit Student Dialog */}
            <Dialog open={editStudentOpen} onClose={() => setEditStudentOpen(false)} maxWidth="sm" fullWidth>
                <DialogTitle sx={{ fontWeight: 600 }}>Edit Student</DialogTitle>
                <DialogContent>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 2 }}>
                        <TextField
                            label="Student Name"
                            fullWidth
                            value={editStudent.name}
                            onChange={(e) => setEditStudent({ ...editStudent, name: e.target.value })}
                        />
                        <TextField
                            label="Roll Number"
                            fullWidth
                            value={editStudent.roll_number}
                            onChange={(e) => setEditStudent({ ...editStudent, roll_number: e.target.value })}
                        />
                        <TextField
                            label="Email Address"
                            type="email"
                            fullWidth
                            value={editStudent.email}
                            onChange={(e) => setEditStudent({ ...editStudent, email: e.target.value })}
                        />
                        <FormControl fullWidth>
                            <InputLabel id="admin-section-label-3">Section</InputLabel>
                            <Select
                                labelId="admin-section-label-3"
                                value={editStudent.section_id}
                                label="Section"
                                onChange={(e) => setEditStudent({ ...editStudent, section_id: e.target.value })}
                            >
                                {sections.map((section) => (
                                    <MenuItem key={section.id} value={section.id}>
                                        {section.name}
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>
                    </Box>
                </DialogContent>
                <DialogActions sx={{ p: 2.5 }}>
                    <Button onClick={() => setEditStudentOpen(false)}>Cancel</Button>
                    <Button variant="contained" onClick={handleUpdateStudent}>
                        Save Changes
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Enroll Dialog */}
            <Dialog
                open={enrollOpen}
                onClose={() => {
                    if (isEnrolling) return;
                    setEnrollOpen(false);
                    setCapturedImages([]);
                    setFiles([]);
                    setEnrollResults([]);
                    setReplaceEmbeddings(false);
                }}
                maxWidth="md"
                fullWidth
            >
                <DialogTitle sx={{ fontWeight: 600 }}>Enroll Student Face</DialogTitle>
                <DialogContent>
                    <Box sx={{ pt: 2 }}>
                        {isEnrolling && (
                            <Alert severity="info" sx={{ mb: 2 }}>
                                Please wait, face enrollment is processing...
                            </Alert>
                        )}

                        <ToggleButtonGroup
                            value={enrollMode}
                            exclusive
                            onChange={(e, newMode) => {
                                if (newMode) setEnrollMode(newMode);
                            }}
                            sx={{ mb: 3 }}
                            fullWidth
                            disabled={isEnrolling}
                        >
                            <ToggleButton value="upload">
                                <CloudUpload sx={{ mr: 1 }} />
                                Upload Files
                            </ToggleButton>
                            <ToggleButton value="webcam">
                                <CameraAltIcon sx={{ mr: 1 }} />
                                Webcam Capture
                            </ToggleButton>
                        </ToggleButtonGroup>

                        {enrollMode === 'upload' ? (
                            <Box
                                sx={{
                                    border: '2px dashed',
                                    borderColor: 'divider',
                                    borderRadius: 2,
                                    p: 4,
                                    textAlign: 'center',
                                    backgroundColor: 'background.default',
                                }}
                            >
                                <CloudUpload sx={{ fontSize: 48, color: 'text.disabled', mb: 2 }} />
                                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                                    Select multiple images of the student's face
                                </Typography>
                                <input
                                    type="file"
                                    multiple
                                    accept="image/*"
                                    onChange={(e) => setFiles(e.target.files)}
                                    disabled={isEnrolling}
                                    style={{ display: 'none' }}
                                    id="file-upload"
                                />
                                <label htmlFor="file-upload">
                                    <Button variant="outlined" component="span" disabled={isEnrolling}>
                                        Choose Files
                                    </Button>
                                </label>
                                {files.length > 0 && (
                                    <Typography variant="caption" display="block" sx={{ mt: 2 }}>
                                        {files.length} file(s) selected
                                    </Typography>
                                )}
                            </Box>
                        ) : (
                            <Box>
                                <Paper sx={{ p: 2, mb: 2, bgcolor: 'black', borderRadius: 2 }}>
                                    <Webcam
                                        ref={webcamRef}
                                        audio={false}
                                        screenshotFormat="image/jpeg"
                                        width="100%"
                                        videoConstraints={{ facingMode: 'user' }}
                                        style={{ borderRadius: 8 }}
                                    />
                                </Paper>
                                <Button
                                    variant="contained"
                                    startIcon={<CameraAltIcon />}
                                    onClick={captureImage}
                                    fullWidth
                                    sx={{ mb: 2 }}
                                    disabled={capturedImages.length >= 5 || isEnrolling}
                                >
                                    Capture Image ({capturedImages.length}/5)
                                </Button>
                                {capturedImages.length > 0 && (
                                    <Box>
                                        <Typography variant="subtitle2" sx={{ mb: 1 }}>
                                            Captured Images:
                                        </Typography>
                                        <Box
                                            sx={{
                                                display: 'grid',
                                                gridTemplateColumns: 'repeat(3, 1fr)',
                                                gap: 1.5,
                                            }}
                                        >
                                            {capturedImages.map((img, index) => (
                                                <Box key={index} sx={{ position: 'relative' }}>
                                                    <img
                                                        src={img}
                                                        alt={`Capture ${index + 1}`}
                                                        style={{ width: '100%', borderRadius: 8 }}
                                                    />
                                                    <IconButton
                                                        size="small"
                                                        onClick={() => removeCapturedImage(index)}
                                                        disabled={isEnrolling}
                                                        sx={{
                                                            position: 'absolute',
                                                            top: 4,
                                                            right: 4,
                                                            bgcolor: 'background.paper',
                                                            '&:hover': { bgcolor: 'error.main', color: 'white' },
                                                        }}
                                                    >
                                                        <DeleteIcon fontSize="small" />
                                                    </IconButton>
                                                </Box>
                                            ))}
                                        </Box>
                                    </Box>
                                )}
                            </Box>
                        )}
                        <FormControlLabel
                            sx={{ mt: 2 }}
                            control={
                                <Checkbox
                                    checked={replaceEmbeddings}
                                    onChange={(e) => setReplaceEmbeddings(e.target.checked)}
                                    disabled={isEnrolling}
                                />
                            }
                            label="Replace existing face embeddings"
                        />
                        {enrollResults.length > 0 && (
                            <Box sx={{ mt: 2 }}>
                                <Typography variant="subtitle2" sx={{ mb: 1 }}>
                                    Photo Processing Results
                                </Typography>
                                {enrollResults.map((res, idx) => (
                                    <Alert
                                        key={idx}
                                        severity={res.status === 'enrolled' ? 'success' : 'warning'}
                                        sx={{ mb: 1, py: 0.5 }}
                                    >
                                        {res.filename}: {res.status}
                                        {res.face_width ? ` (${res.face_width} px)` : ''}
                                    </Alert>
                                ))}
                            </Box>
                        )}
                    </Box>
                </DialogContent>
                <DialogActions sx={{ p: 2.5, justifyContent: 'space-between' }}>
                    <Button color="error" onClick={handleClearEmbeddings} disabled={isEnrolling}>
                        Clear Face Data
                    </Button>
                    <Box sx={{ display: 'flex', gap: 1 }}>
                        <Button
                            disabled={isEnrolling}
                            onClick={() => {
                                setEnrollOpen(false);
                                setCapturedImages([]);
                                setFiles([]);
                                setEnrollResults([]);
                            }}
                        >
                            Cancel
                        </Button>
                        <Button variant="contained" onClick={handleEnroll} disabled={isEnrolling}>
                            {isEnrolling ? 'Please wait...' : 'Enroll'}
                        </Button>
                    </Box>
                </DialogActions>
            </Dialog>

            {/* Create Faculty Dialog */}
            <Dialog open={facultyOpen} onClose={() => setFacultyOpen(false)} maxWidth="sm" fullWidth>
                <DialogTitle sx={{ fontWeight: 600 }}>Add New Faculty</DialogTitle>
                <DialogContent>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 2 }}>
                        <TextField
                            label="Full Name (Optional)"
                            fullWidth
                            value={newFaculty.full_name}
                            onChange={(e) => setNewFaculty({ ...newFaculty, full_name: e.target.value })}
                        />
                        <TextField
                            label="Username"
                            fullWidth
                            value={newFaculty.username}
                            onChange={(e) => setNewFaculty({ ...newFaculty, username: e.target.value })}
                        />
                        <TextField
                            label="Password"
                            type="password"
                            fullWidth
                            value={newFaculty.password}
                            onChange={(e) => setNewFaculty({ ...newFaculty, password: e.target.value })}
                        />
                        <TextField
                            label="Email Address (Optional)"
                            type="email"
                            fullWidth
                            value={newFaculty.email}
                            onChange={(e) => setNewFaculty({ ...newFaculty, email: e.target.value })}
                        />
                        <FormControl fullWidth>
                            <InputLabel id="admin-assigned-sections-optional-label">
                                Assigned Sections (Optional)
                            </InputLabel>
                            <Select
                                labelId="admin-assigned-sections-optional-label"
                                multiple
                                value={newFaculty.section_ids || []}
                                label="Assigned Sections (Optional)"
                                onChange={(e) => setNewFaculty({ ...newFaculty, section_ids: e.target.value })}
                                renderValue={(selected) =>
                                    selected.length === 0
                                        ? 'All Sections'
                                        : selected
                                              .map((id) => sections.find((s) => s.id === id)?.name || `Section ${id}`)
                                              .join(', ')
                                }
                            >
                                {sections.map((section) => (
                                    <MenuItem key={section.id} value={section.id}>
                                        <Checkbox checked={(newFaculty.section_ids || []).includes(section.id)} />
                                        <ListItemText primary={section.name} secondary={section.academic_year} />
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>
                    </Box>
                </DialogContent>
                <DialogActions sx={{ p: 2.5 }}>
                    <Button onClick={() => setFacultyOpen(false)}>Cancel</Button>
                    <Button variant="contained" onClick={handleCreateFaculty}>
                        Create Faculty
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Assign Faculty Sections Dialog */}
            <Dialog open={assignSectionsOpen} onClose={() => setAssignSectionsOpen(false)} maxWidth="sm" fullWidth>
                <DialogTitle sx={{ fontWeight: 600 }}>Assign Sections to {assignTarget.username}</DialogTitle>
                <DialogContent>
                    <Box sx={{ pt: 2 }}>
                        <Alert severity="info" sx={{ mb: 2 }}>
                            Leave all sections unchecked to allow access to all sections.
                        </Alert>
                        <FormControl fullWidth>
                            <InputLabel id="admin-assigned-sections-label">Assigned Sections</InputLabel>
                            <Select
                                labelId="admin-assigned-sections-label"
                                multiple
                                value={assignTarget.section_ids || []}
                                label="Assigned Sections"
                                onChange={(e) => setAssignTarget({ ...assignTarget, section_ids: e.target.value })}
                                renderValue={(selected) =>
                                    selected.length === 0
                                        ? 'All Sections'
                                        : selected
                                              .map((id) => sections.find((s) => s.id === id)?.name || `Section ${id}`)
                                              .join(', ')
                                }
                            >
                                {sections.map((section) => (
                                    <MenuItem key={section.id} value={section.id}>
                                        <Checkbox checked={(assignTarget.section_ids || []).includes(section.id)} />
                                        <ListItemText primary={section.name} secondary={section.academic_year} />
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>
                    </Box>
                </DialogContent>
                <DialogActions sx={{ p: 2.5 }}>
                    <Button onClick={() => setAssignSectionsOpen(false)}>Cancel</Button>
                    <Button variant="contained" onClick={handleSaveFacultySections}>
                        Save Assignments
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Reset Password Dialog */}
            <Dialog open={resetPasswordOpen} onClose={() => setResetPasswordOpen(false)} maxWidth="xs" fullWidth>
                <DialogTitle sx={{ fontWeight: 600 }}>Reset Password</DialogTitle>
                <DialogContent>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
                        <Typography variant="body2" color="text.secondary">
                            Set a new password for <strong>{resetTarget.label}</strong>.
                        </Typography>
                        <TextField
                            label="New Password"
                            type="password"
                            fullWidth
                            value={resetForm.new_password}
                            onChange={(e) => setResetForm({ ...resetForm, new_password: e.target.value })}
                        />
                        <FormControlLabel
                            control={
                                <Checkbox
                                    checked={resetForm.force_first_login}
                                    onChange={(e) =>
                                        setResetForm({ ...resetForm, force_first_login: e.target.checked })
                                    }
                                />
                            }
                            label="Require password change on next login"
                        />
                    </Box>
                </DialogContent>
                <DialogActions sx={{ p: 2.5 }}>
                    <Button onClick={() => setResetPasswordOpen(false)}>Cancel</Button>
                    <Button variant="contained" color="warning" onClick={handleResetPassword}>
                        Reset Password
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Create Section Dialog */}
            <Dialog open={sectionOpen} onClose={() => setSectionOpen(false)} maxWidth="sm" fullWidth>
                <DialogTitle sx={{ fontWeight: 600 }}>Add New Section</DialogTitle>
                <DialogContent>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 2 }}>
                        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1.5 }}>
                            <TextField
                                label="Year"
                                placeholder="e.g. 3rd Year"
                                fullWidth
                                value={newSection.academic_year}
                                onChange={(e) => {
                                    const academic_year = e.target.value;
                                    setNewSection({
                                        ...newSection,
                                        academic_year,
                                        name: buildSectionDisplayName(
                                            academic_year,
                                            newSection.branch,
                                            newSection.section_code,
                                        ),
                                    });
                                }}
                            />
                            <TextField
                                label="Branch"
                                placeholder="e.g. CSE"
                                fullWidth
                                value={newSection.branch}
                                onChange={(e) => {
                                    const branch = e.target.value;
                                    setNewSection({
                                        ...newSection,
                                        branch,
                                        name: buildSectionDisplayName(
                                            newSection.academic_year,
                                            branch,
                                            newSection.section_code,
                                        ),
                                    });
                                }}
                            />
                            <TextField
                                label="Section"
                                placeholder="e.g. A"
                                fullWidth
                                value={newSection.section_code}
                                onChange={(e) => {
                                    const section_code = e.target.value;
                                    setNewSection({
                                        ...newSection,
                                        section_code,
                                        name: buildSectionDisplayName(
                                            newSection.academic_year,
                                            newSection.branch,
                                            section_code,
                                        ),
                                    });
                                }}
                            />
                        </Box>
                        <TextField
                            label="Combined Section Name"
                            placeholder="e.g. 3rd Year - CSE - A"
                            fullWidth
                            value={newSection.name}
                            onChange={(e) => setNewSection({ ...newSection, name: e.target.value })}
                        />
                    </Box>
                </DialogContent>
                <DialogActions sx={{ p: 2.5 }}>
                    <Button onClick={() => setSectionOpen(false)}>Cancel</Button>
                    <Button variant="contained" onClick={handleCreateSection}>
                        Create Section
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Edit Section Dialog */}
            <Dialog open={editSectionOpen} onClose={() => setEditSectionOpen(false)} maxWidth="sm" fullWidth>
                <DialogTitle sx={{ fontWeight: 600 }}>Edit Section</DialogTitle>
                <DialogContent>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 2 }}>
                        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1.5 }}>
                            <TextField
                                label="Year"
                                fullWidth
                                value={editSection.academic_year}
                                onChange={(e) => {
                                    const academic_year = e.target.value;
                                    setEditSection({
                                        ...editSection,
                                        academic_year,
                                        name:
                                            buildSectionDisplayName(
                                                academic_year,
                                                editSection.branch,
                                                editSection.section_code,
                                            ) || editSection.name,
                                    });
                                }}
                            />
                            <TextField
                                label="Branch"
                                fullWidth
                                value={editSection.branch}
                                onChange={(e) => {
                                    const branch = e.target.value;
                                    setEditSection({
                                        ...editSection,
                                        branch,
                                        name:
                                            buildSectionDisplayName(
                                                editSection.academic_year,
                                                branch,
                                                editSection.section_code,
                                            ) || editSection.name,
                                    });
                                }}
                            />
                            <TextField
                                label="Section"
                                fullWidth
                                value={editSection.section_code}
                                onChange={(e) => {
                                    const section_code = e.target.value;
                                    setEditSection({
                                        ...editSection,
                                        section_code,
                                        name:
                                            buildSectionDisplayName(
                                                editSection.academic_year,
                                                editSection.branch,
                                                section_code,
                                            ) || editSection.name,
                                    });
                                }}
                            />
                        </Box>
                        <TextField
                            label="Combined Section Name"
                            fullWidth
                            value={editSection.name}
                            onChange={(e) => setEditSection({ ...editSection, name: e.target.value })}
                        />
                    </Box>
                </DialogContent>
                <DialogActions sx={{ p: 2.5 }}>
                    <Button onClick={() => setEditSectionOpen(false)}>Cancel</Button>
                    <Button variant="contained" onClick={handleUpdateSection}>
                        Update Section
                    </Button>
                </DialogActions>
            </Dialog>

            {/* View Students in Section Dialog */}
            <Dialog
                open={viewStudentsDialogOpen}
                onClose={() => setViewStudentsDialogOpen(false)}
                maxWidth="md"
                fullWidth
            >
                <DialogTitle sx={{ fontWeight: 600 }}>Students in {selectedSectionName}</DialogTitle>
                <DialogContent>
                    {viewStudentsList.length === 0 ? (
                        <EmptyState
                            title="No students found"
                            description="There are no students enrolled in this section yet."
                        />
                    ) : (
                        <TableContainer component={Paper} elevation={0} variant="outlined" sx={{ mt: 2 }}>
                            <Table size="small">
                                <TableHead>
                                    <TableRow>
                                        <TableCell sx={{ fontWeight: 600 }}>Name</TableCell>
                                        <TableCell sx={{ fontWeight: 600 }}>Roll Number</TableCell>
                                        <TableCell sx={{ fontWeight: 600 }}>Status</TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 600 }}>
                                            Actions
                                        </TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {viewStudentsList.map((student) => (
                                        <TableRow key={student.id} hover>
                                            <TableCell>{student.name}</TableCell>
                                            <TableCell>{student.roll_number}</TableCell>
                                            <TableCell>
                                                <Chip
                                                    label={student.embeddings?.length > 0 ? 'Enrolled' : 'Pending'}
                                                    size="small"
                                                    color={student.embeddings?.length > 0 ? 'success' : 'default'}
                                                />
                                            </TableCell>
                                            <TableCell align="right">
                                                <Tooltip title="Delete Student">
                                                    <IconButton
                                                        size="small"
                                                        color="error"
                                                        onClick={() => {
                                                            if (
                                                                window.confirm('Delete this student from the section?')
                                                            ) {
                                                                handleDeleteStudent(student.id);
                                                                // Update the local list to reflect deletion immediately
                                                                setViewStudentsList((prev) =>
                                                                    prev.filter((s) => s.id !== student.id),
                                                                );
                                                            }
                                                        }}
                                                    >
                                                        <DeleteIcon fontSize="small" />
                                                    </IconButton>
                                                </Tooltip>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    )}
                </DialogContent>
                <DialogActions sx={{ p: 2 }}>
                    <Button onClick={() => setViewStudentsDialogOpen(false)}>Close</Button>
                </DialogActions>
            </Dialog>

            {/* Student Credentials Dialog */}
            <Dialog open={credentialsDialog} onClose={() => setCredentialsDialog(false)} maxWidth="sm" fullWidth>
                <DialogTitle sx={{ fontWeight: 500, borderBottom: '1px solid', borderColor: 'divider' }}>
                    Student Account Created
                </DialogTitle>
                <DialogContent sx={{ pt: 3 }}>
                    {studentCredentials && (
                        <Box sx={{ pt: 1 }}>
                            <Alert severity="info" sx={{ mb: 2.5 }}>
                                Share these credentials with the student. They must change their password on first
                                login.
                            </Alert>

                            <Paper
                                elevation={0}
                                sx={{ p: 2.5, bgcolor: '#fafafa', border: '1px solid', borderColor: 'divider' }}
                            >
                                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                    <Box>
                                        <Typography variant="caption" color="text.secondary">
                                            Student Name
                                        </Typography>
                                        <Typography variant="h6" sx={{ fontWeight: 500 }}>
                                            {studentCredentials.name}
                                        </Typography>
                                    </Box>
                                    <Box>
                                        <Typography variant="caption" color="text.secondary">
                                            Username
                                        </Typography>
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                            <Typography
                                                variant="h6"
                                                sx={{ fontWeight: 500, fontFamily: "'IBM Plex Mono', monospace" }}
                                            >
                                                {studentCredentials.username}
                                            </Typography>
                                            <Chip label="Username" size="small" variant="outlined" />
                                        </Box>
                                    </Box>
                                    <Box>
                                        <Typography variant="caption" color="text.secondary">
                                            Initial Password
                                        </Typography>
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                            <Typography
                                                variant="h6"
                                                sx={{ fontWeight: 500, fontFamily: "'IBM Plex Mono', monospace" }}
                                            >
                                                {studentCredentials.initial_password}
                                            </Typography>
                                            <Chip label="Temporary" size="small" variant="outlined" />
                                        </Box>
                                    </Box>
                                </Box>
                            </Paper>
                        </Box>
                    )}
                </DialogContent>
                <DialogActions sx={{ p: 2.5 }}>
                    <Button variant="contained" onClick={() => setCredentialsDialog(false)} fullWidth>
                        Got it
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
};

export default AdminDashboard;
