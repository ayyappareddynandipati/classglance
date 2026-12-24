import React, { useMemo, useState } from 'react';
import {
    Box,
    Button,
    Chip,
    FormControl,
    InputAdornment,
    InputLabel,
    MenuItem,
    Paper,
    Select,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    TextField,
    Typography,
} from '@mui/material';
import { Download, NotificationsActive, Search as SearchIcon } from '@mui/icons-material';
import EmptyState from './EmptyState';
import { DEFAULT_THRESHOLD, isValidThreshold } from '../../utils/formRules';

/** Shared Attendance Analytics tab used by both Admin and Faculty dashboards. */
const AnalyticsView = ({
    sections,
    allowAllSections = false,
    analyticsData,
    analyticsSectionId,
    setAnalyticsSectionId,
    analyticsThreshold,
    setAnalyticsThreshold,
    downloadAnalyticsCsv = null,
    downloadRegisterExcel,
    handleSendLowAttendanceAlerts,
    isSendingAlerts,
    emptyDescription,
}) => {
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('');

    const filteredStudents = useMemo(() => {
        const rows = analyticsData.students || [];
        const q = searchQuery.trim().toLowerCase();
        return rows.filter((row) => {
            const matchesSearch =
                !q || (row.name || '').toLowerCase().includes(q) || (row.roll_number || '').toLowerCase().includes(q);
            const matchesStatus =
                !statusFilter ||
                (statusFilter === 'below' && row.below_threshold) ||
                (statusFilter === 'on_track' && !row.below_threshold);
            return matchesSearch && matchesStatus;
        });
    }, [analyticsData.students, searchQuery, statusFilter]);

    const hasLocalFilter = Boolean(searchQuery || statusFilter);
    const thresholdOk = isValidThreshold(analyticsThreshold);

    return (
        <Paper elevation={1} sx={{ p: 3, borderRadius: '12px' }}>
            <Box
                sx={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 2,
                    mb: 2,
                }}
            >
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center' }}>
                    <FormControl size="small" sx={{ minWidth: 200 }}>
                        <InputLabel shrink={allowAllSections}>Section</InputLabel>
                        <Select
                            displayEmpty={allowAllSections}
                            notched={allowAllSections}
                            value={analyticsSectionId}
                            label="Section"
                            onChange={(e) => setAnalyticsSectionId(e.target.value)}
                        >
                            {allowAllSections && <MenuItem value="">All Sections</MenuItem>}
                            {sections.map((section) => (
                                <MenuItem key={section.id} value={section.id}>
                                    {section.name}
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                    <TextField
                        label="Threshold %"
                        type="number"
                        size="small"
                        sx={{ width: 120 }}
                        inputProps={{ min: 1, max: 100 }}
                        error={!thresholdOk}
                        value={analyticsThreshold}
                        onChange={(e) => setAnalyticsThreshold(e.target.value)}
                    />
                    {!thresholdOk && (
                        <Typography role="alert" variant="body2" color="error">
                            Enter a number from 1 to 100
                        </Typography>
                    )}
                </Box>
                <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
                    {downloadAnalyticsCsv && (
                        <Button
                            variant="outlined"
                            startIcon={<Download sx={{ fontSize: 18 }} />}
                            onClick={downloadAnalyticsCsv}
                            disabled={(analyticsData.students || []).length === 0}
                        >
                            Export CSV
                        </Button>
                    )}
                    <Button
                        variant="outlined"
                        startIcon={<Download sx={{ fontSize: 18 }} />}
                        onClick={downloadRegisterExcel}
                        disabled={!analyticsSectionId}
                    >
                        Export Register (Excel)
                    </Button>
                    <Button
                        variant="contained"
                        color="warning"
                        startIcon={<NotificationsActive sx={{ fontSize: 18 }} />}
                        onClick={handleSendLowAttendanceAlerts}
                        disabled={!analyticsSectionId || !thresholdOk || isSendingAlerts}
                    >
                        {isSendingAlerts ? 'Sending...' : 'Send Low-Attendance Alerts'}
                    </Button>
                </Box>
            </Box>

            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, mb: 3, alignItems: 'center' }}>
                <TextField
                    placeholder="Search student or roll"
                    size="small"
                    sx={{ minWidth: 220 }}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    InputProps={{
                        startAdornment: (
                            <InputAdornment position="start">
                                <SearchIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
                            </InputAdornment>
                        ),
                    }}
                />
                <FormControl size="small" sx={{ minWidth: 165 }}>
                    <InputLabel shrink>Status</InputLabel>
                    <Select
                        displayEmpty
                        notched
                        value={statusFilter}
                        label="Status"
                        onChange={(e) => setStatusFilter(e.target.value)}
                    >
                        <MenuItem value="">All Students</MenuItem>
                        <MenuItem value="below">Below Target</MenuItem>
                        <MenuItem value="on_track">On Track</MenuItem>
                    </Select>
                </FormControl>
                <Button
                    size="small"
                    variant="outlined"
                    onClick={() => {
                        setSearchQuery('');
                        setStatusFilter('');
                        setAnalyticsThreshold(DEFAULT_THRESHOLD);
                        setAnalyticsSectionId(allowAllSections ? '' : (sections[0]?.id ?? ''));
                    }}
                >
                    Reset
                </Button>
            </Box>

            {filteredStudents.length === 0 ? (
                <EmptyState
                    title="No analytics available"
                    description={
                        hasLocalFilter ? 'No students match the selected analytics filters.' : emptyDescription
                    }
                />
            ) : (
                <TableContainer>
                    <Table>
                        <TableHead>
                            <TableRow>
                                <TableCell>Name</TableCell>
                                <TableCell>Roll Number</TableCell>
                                <TableCell>Section</TableCell>
                                <TableCell>Attended / Sessions</TableCell>
                                <TableCell>Rate</TableCell>
                                <TableCell>Status</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {filteredStudents.map((row) => (
                                <TableRow key={row.student_id} hover>
                                    <TableCell>{row.name}</TableCell>
                                    <TableCell sx={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                                        {row.roll_number}
                                    </TableCell>
                                    <TableCell>{row.section_name}</TableCell>
                                    <TableCell sx={{ fontVariantNumeric: 'tabular-nums' }}>
                                        {row.attended_count} / {row.total_sessions}
                                        {row.late_count > 0 ? ` (${row.late_count} late)` : ''}
                                    </TableCell>
                                    <TableCell
                                        sx={{
                                            fontWeight: 500,
                                            fontVariantNumeric: 'tabular-nums',
                                            color: row.below_threshold ? 'error.main' : 'success.main',
                                        }}
                                    >
                                        {row.attendance_percentage.toFixed(1)}%
                                    </TableCell>
                                    <TableCell>
                                        <Chip
                                            size="small"
                                            variant="outlined"
                                            color={row.below_threshold ? 'warning' : 'success'}
                                            label={
                                                row.total_sessions === 0
                                                    ? 'No sessions'
                                                    : row.below_threshold
                                                      ? 'Below Target'
                                                      : 'On Track'
                                            }
                                        />
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            )}
        </Paper>
    );
};

export default AnalyticsView;
