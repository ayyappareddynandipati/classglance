import React, { useState } from 'react';
import api from '../api/axios';
import {
    Alert,
    Box,
    Container,
    Card,
    CardContent,
    Typography,
    Chip,
    Paper,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    LinearProgress,
    TextField,
    FormControl,
    InputLabel,
    Select,
    MenuItem,
    Button,
} from '@mui/material';
import Navbar from '../components/layout/Navbar';
import PageHeader from '../components/layout/PageHeader';
import EmptyState from '../components/common/EmptyState';
import Loader from '../components/common/Loader';
import SubjectSummaryCard from '../features/student/SubjectSummaryCard';
import LeaveRequestDialog from '../features/student/LeaveRequestDialog';
import DateRangeFields from '../components/common/DateRangeFields';
import useAutoLoad from '../hooks/useAutoLoad';
import { getLast30DaysRange } from '../utils/dateRange';
import usePageTitle from '../hooks/usePageTitle';
import { formatDateTime, formatSession } from '../utils/formatDateTime';

const getDefaultFilters = () => ({
    status: '',
    ...getLast30DaysRange(),
});

const STATUS_CHIP_COLOR = {
    Present: 'success',
    Late: 'warning',
    Excused: 'info',
    Absent: 'error',
};

const StudentDashboard = () => {
    usePageTitle('Student dashboard');
    const [logs, setLogs] = useState([]);
    const [subjectSummary, setSubjectSummary] = useState([]);
    const [myRequests, setMyRequests] = useState([]);
    const [loading, setLoading] = useState(true);
    const [filters, setFilters] = useState(getDefaultFilters);
    const [subjectFilter, setSubjectFilter] = useState('');
    const [stats, setStats] = useState({
        totalClasses: 0,
        present: 0,
        attendancePercentage: 0,
    });
    const [requestOpen, setRequestOpen] = useState(false);

    const fetchLogs = async (activeFilters, isLatest) => {
        try {
            const params = {};
            if (activeFilters.status) params.status = activeFilters.status;
            if (activeFilters.start_date) params.start_date = activeFilters.start_date;
            if (activeFilters.end_date) params.end_date = activeFilters.end_date;

            const [logsRes, summaryRes, reqRes] = await Promise.all([
                api.get('/attendance/my-logs', { params }),
                api.get('/attendance/my-summary').catch(() => ({ data: [] })),
                api.get('/attendance/requests').catch(() => ({ data: [] })),
            ]);
            if (!isLatest()) return;

            const data = Array.isArray(logsRes.data) ? logsRes.data : [];
            const summaryData = Array.isArray(summaryRes?.data) ? summaryRes.data : [];
            setLogs(data);
            setSubjectSummary(summaryData);
            setMyRequests(Array.isArray(reqRes?.data) ? reqRes.data : []);

            const hasSummary = summaryData.length > 0;
            const total = hasSummary
                ? summaryData.reduce((acc, row) => acc + (row.total_sessions || 0), 0)
                : data.length;
            const attended = hasSummary
                ? summaryData.reduce((acc, row) => acc + (row.attended_count || 0), 0)
                : data.filter((log) => log.status === 'Present' || log.status === 'Late' || log.status === 'Excused')
                      .length;
            const percentage = total > 0 ? (attended / total) * 100 : 0;

            setStats({
                totalClasses: total,
                present: attended,
                attendancePercentage: percentage,
            });
        } catch (error) {
            console.error('Failed to fetch attendance logs', error);
        } finally {
            if (isLatest()) setLoading(false);
        }
    };

    const reload = useAutoLoad({ filters, load: fetchLogs });

    if (loading) return <Loader fullScreen />;

    const normalizedSubjectFilter = subjectFilter.trim().toLowerCase();
    const filteredLogs = logs.filter((log) => {
        if (!normalizedSubjectFilter) return true;
        const subjectLabel = (log.subject || 'General').toLowerCase();
        return subjectLabel.includes(normalizedSubjectFilter);
    });

    return (
        <Box sx={{ minHeight: '100vh', backgroundColor: 'background.default' }}>
            <Navbar title="Student Dashboard" />

            <PageHeader
                title="My Attendance"
                subtitle="Track your recorded class sessions and attendance rate"
                action={
                    <Button variant="outlined" onClick={() => setRequestOpen(true)}>
                        Request Leave / Correction
                    </Button>
                }
            />

            <Container maxWidth="xl" sx={{ py: 4 }}>
                {stats.totalClasses > 0 && stats.attendancePercentage < 75 && (
                    <Alert severity="warning" sx={{ mb: 3 }}>
                        Your recorded attendance ({stats.attendancePercentage.toFixed(1)}%) is below the 75% target.
                    </Alert>
                )}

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
                            <Box
                                sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', mb: 1 }}
                            >
                                <Typography variant="body2" color="text.secondary">
                                    Overall Attendance
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                    75% target
                                </Typography>
                            </Box>
                            <Typography
                                variant="h3"
                                sx={{
                                    fontWeight: 500,
                                    fontVariantNumeric: 'tabular-nums',
                                    color: stats.attendancePercentage >= 75 ? 'primary.main' : 'warning.main',
                                }}
                            >
                                {stats.attendancePercentage.toFixed(1)}%
                            </Typography>
                            <LinearProgress
                                aria-label="Attendance percentage"
                                variant="determinate"
                                value={stats.attendancePercentage}
                                sx={{
                                    mt: 2,
                                    height: 6,
                                    borderRadius: 3,
                                    backgroundColor: '#f4f4f5',
                                }}
                                color={stats.attendancePercentage >= 75 ? 'success' : 'warning'}
                            />
                        </CardContent>
                    </Card>

                    <Card>
                        <CardContent sx={{ p: 3 }}>
                            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                                Classes Attended
                            </Typography>
                            <Typography
                                variant="h3"
                                sx={{
                                    fontWeight: 500,
                                    fontVariantNumeric: 'tabular-nums',
                                    color: 'success.main',
                                }}
                            >
                                {stats.present}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                                Present, late, or excused
                            </Typography>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardContent sx={{ p: 3 }}>
                            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                                Total Classes
                            </Typography>
                            <Typography
                                variant="h3"
                                sx={{
                                    fontWeight: 500,
                                    fontVariantNumeric: 'tabular-nums',
                                    color: 'text.primary',
                                }}
                            >
                                {stats.totalClasses}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                                Recorded sessions
                            </Typography>
                        </CardContent>
                    </Card>
                </Box>

                {/* Subject-wise Breakdown */}
                <SubjectSummaryCard subjectSummary={subjectSummary} />

                {/* Attendance Table */}
                <Paper elevation={1} sx={{ borderRadius: '12px', overflow: 'hidden', mb: 3 }}>
                    <Box
                        sx={{
                            p: 3,
                            borderBottom: '1px solid',
                            borderColor: 'divider',
                            display: 'flex',
                            flexWrap: 'wrap',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 2,
                        }}
                    >
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                            <Typography variant="h6" sx={{ fontWeight: 500 }}>
                                Recent Activity
                            </Typography>
                            <Chip
                                size="small"
                                variant="outlined"
                                label={
                                    normalizedSubjectFilter
                                        ? `${filteredLogs.length} of ${logs.length}`
                                        : `${logs.length} total`
                                }
                            />
                        </Box>
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center' }}>
                            <TextField
                                placeholder="Search subject"
                                size="small"
                                sx={{ minWidth: 160 }}
                                value={subjectFilter}
                                onChange={(e) => setSubjectFilter(e.target.value)}
                            />
                            <FormControl size="small" sx={{ minWidth: 140 }}>
                                <InputLabel id="student-status-label" shrink>
                                    Status
                                </InputLabel>
                                <Select
                                    labelId="student-status-label"
                                    displayEmpty
                                    notched
                                    value={filters.status}
                                    label="Status"
                                    onChange={(e) => setFilters({ ...filters, status: e.target.value })}
                                >
                                    <MenuItem value="">All</MenuItem>
                                    <MenuItem value="Present">Present</MenuItem>
                                    <MenuItem value="Excused">Excused</MenuItem>
                                    <MenuItem value="Absent">Absent</MenuItem>
                                </Select>
                            </FormControl>
                            <DateRangeFields filters={filters} onChange={setFilters} />
                            <Button
                                variant="outlined"
                                size="small"
                                onClick={() => {
                                    setSubjectFilter('');
                                    setFilters({ status: '', start_date: '', end_date: '' });
                                }}
                            >
                                Reset
                            </Button>
                        </Box>
                    </Box>

                    {filteredLogs.length === 0 ? (
                        <EmptyState
                            title="No records found"
                            description="You have not been marked present in any classes yet."
                        />
                    ) : (
                        <TableContainer>
                            <Table>
                                <TableHead>
                                    <TableRow>
                                        <TableCell>Date & Time</TableCell>
                                        <TableCell>Subject</TableCell>
                                        <TableCell>Status</TableCell>
                                        <TableCell>Session</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {filteredLogs.map((log, index) => (
                                        <TableRow key={index} hover>
                                            <TableCell sx={{ fontVariantNumeric: 'tabular-nums' }}>
                                                {formatDateTime(log.timestamp)}
                                            </TableCell>
                                            <TableCell>{log.subject || 'General'}</TableCell>
                                            <TableCell>
                                                <Chip
                                                    label={log.status}
                                                    color={STATUS_CHIP_COLOR[log.status] || 'default'}
                                                    variant="outlined"
                                                    size="small"
                                                />
                                            </TableCell>
                                            <TableCell>
                                                <Typography
                                                    variant="body2"
                                                    sx={{
                                                        fontFamily: "'IBM Plex Mono', monospace",
                                                        color: 'text.secondary',
                                                    }}
                                                >
                                                    {formatSession(log.session_id)}
                                                </Typography>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    )}
                </Paper>

                {/* My Requests */}
                {myRequests.length > 0 && (
                    <Paper elevation={1} sx={{ borderRadius: '12px', overflow: 'hidden' }}>
                        <Box sx={{ p: 3, borderBottom: '1px solid', borderColor: 'divider' }}>
                            <Typography variant="h6" sx={{ fontWeight: 500 }}>
                                My Leave & Correction Requests
                            </Typography>
                        </Box>
                        <TableContainer>
                            <Table size="small">
                                <TableHead>
                                    <TableRow>
                                        <TableCell>Session</TableCell>
                                        <TableCell>Type</TableCell>
                                        <TableCell>Reason</TableCell>
                                        <TableCell>Status</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {myRequests.map((req) => (
                                        <TableRow key={req.id} hover>
                                            <TableCell sx={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                                                {formatSession(req.session_id)}
                                                {req.subject ? ` · ${req.subject}` : ''}
                                            </TableCell>
                                            <TableCell sx={{ textTransform: 'capitalize' }}>
                                                {req.request_type}
                                            </TableCell>
                                            <TableCell>{req.reason}</TableCell>
                                            <TableCell>
                                                <Chip
                                                    size="small"
                                                    variant="outlined"
                                                    color={
                                                        req.status === 'Approved'
                                                            ? 'success'
                                                            : req.status === 'Rejected'
                                                              ? 'error'
                                                              : 'warning'
                                                    }
                                                    label={req.status}
                                                />
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    </Paper>
                )}
            </Container>

            {/* Request Leave / Correction Dialog */}
            <LeaveRequestDialog
                open={requestOpen}
                onClose={() => setRequestOpen(false)}
                onSent={() => {
                    setRequestOpen(false);
                    reload();
                }}
            />
        </Box>
    );
};

export default StudentDashboard;
