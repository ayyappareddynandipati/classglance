import React from 'react';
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
} from '@mui/material';
import { Search as SearchIcon } from '@mui/icons-material';
import EmptyState from '../../components/common/EmptyState';

const AUDIT_ACTIONS = [
    { value: 'manual_attendance_override', label: 'Manual Attendance Override' },
    { value: 'request_approved', label: 'Request Approved' },
    { value: 'request_rejected', label: 'Request Rejected' },
    { value: 'low_attendance_alerts', label: 'Low-Attendance Alerts' },
    { value: 'password_reset', label: 'Password Reset' },
    { value: 'faculty_sections_updated', label: 'Faculty Sections Updated' },
    { value: 'user_deleted', label: 'User Deleted' },
    { value: 'bulk_user_import', label: 'Bulk Faculty Import' },
    { value: 'bulk_student_import', label: 'Bulk Student Import' },
    { value: 'bulk_zip_enroll', label: 'Bulk Face ZIP Enrol' },
    { value: 'embeddings_cleared', label: 'Face Data Cleared' },
    { value: 'student_deleted', label: 'Student Deleted' },
    { value: 'bulk_section_import', label: 'Bulk Section Import' },
    { value: 'timetable_create', label: 'Timetable Slot Created' },
    { value: 'timetable_delete', label: 'Timetable Slot Deleted' },
    { value: 'bulk_timetable_import', label: 'Bulk Timetable Import' },
];

const ACTION_LABELS = Object.fromEntries(AUDIT_ACTIONS.map((item) => [item.value, item.label]));

const formatAuditDateTime = (value) => {
    if (!value) return 'N/A';
    const dt = new Date(value);
    if (Number.isNaN(dt.getTime())) return String(value);
    return dt.toLocaleString('en-IN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
    });
};

const formatAuditDetails = (details) => {
    if (!details) return '—';
    const legacyMatch = details.match(/^session=(\S+)\s+status=(\S+)$/);
    if (legacyMatch) {
        return `Status: ${legacyMatch[2]} · Session: ${formatAuditDateTime(legacyMatch[1])}`;
    }
    if (details === 'force_first_login=True') {
        return 'Temporary password (change required on next login)';
    }
    if (details === 'force_first_login=False') {
        return 'Password updated';
    }
    return details.replace(/Session:\s*(\d{4}-\d{2}-\d{2}T[\d:.]+Z)/g, (_, iso) => {
        const dt = new Date(iso);
        return Number.isNaN(dt.getTime()) ? `Session: ${iso}` : `Session: ${formatAuditDateTime(dt)}`;
    });
};

const AuditLogTab = ({ auditLogs, auditFilters, setAuditFilters, fetchAuditLogs }) => (
    <Paper elevation={1} sx={{ p: 3, borderRadius: '12px' }}>
        <Box
            sx={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 1.5,
                mb: 3,
                alignItems: 'center',
            }}
        >
            <FormControl size="small" sx={{ minWidth: 220 }}>
                <InputLabel shrink>Action</InputLabel>
                <Select
                    displayEmpty
                    notched
                    value={auditFilters.action}
                    label="Action"
                    onChange={(e) => {
                        const next = { ...auditFilters, action: e.target.value };
                        setAuditFilters(next);
                        fetchAuditLogs(next);
                    }}
                >
                    <MenuItem value="">All Actions</MenuItem>
                    {AUDIT_ACTIONS.map((item) => (
                        <MenuItem key={item.value} value={item.value}>
                            {item.label}
                        </MenuItem>
                    ))}
                </Select>
            </FormControl>

            <TextField
                label="Search"
                placeholder="Actor, target, or details"
                size="small"
                sx={{ minWidth: 220 }}
                value={auditFilters.search}
                onChange={(e) => setAuditFilters({ ...auditFilters, search: e.target.value })}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') fetchAuditLogs(auditFilters);
                }}
                InputProps={{
                    startAdornment: (
                        <InputAdornment position="start">
                            <SearchIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
                        </InputAdornment>
                    ),
                }}
            />

            <TextField
                label="Start Date"
                type="date"
                size="small"
                InputLabelProps={{ shrink: true }}
                value={auditFilters.start_date}
                onChange={(e) => setAuditFilters({ ...auditFilters, start_date: e.target.value })}
            />

            <TextField
                label="End Date"
                type="date"
                size="small"
                InputLabelProps={{ shrink: true }}
                value={auditFilters.end_date}
                onChange={(e) => setAuditFilters({ ...auditFilters, end_date: e.target.value })}
            />

            <Button variant="contained" onClick={() => fetchAuditLogs(auditFilters)}>
                Apply
            </Button>
            <Button
                variant="outlined"
                onClick={() => {
                    const cleared = { action: '', search: '', start_date: '', end_date: '' };
                    setAuditFilters(cleared);
                    fetchAuditLogs(cleared);
                }}
            >
                Reset
            </Button>
        </Box>

        {auditLogs.length === 0 ? (
            <EmptyState
                title="No audit logs found"
                description="Administrative and staff actions matching your filters will appear here."
            />
        ) : (
            <TableContainer>
                <Table size="small">
                    <TableHead>
                        <TableRow>
                            <TableCell>Time</TableCell>
                            <TableCell>Actor</TableCell>
                            <TableCell>Action</TableCell>
                            <TableCell>Target</TableCell>
                            <TableCell>Details</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {auditLogs.map((entry) => (
                            <TableRow key={entry.id} hover>
                                <TableCell sx={{ fontVariantNumeric: 'tabular-nums' }}>
                                    {formatAuditDateTime(entry.created_at)}
                                </TableCell>
                                <TableCell sx={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                                    {entry.actor_username}
                                </TableCell>
                                <TableCell>
                                    <Chip
                                        label={ACTION_LABELS[entry.action] || entry.action}
                                        size="small"
                                        variant="outlined"
                                    />
                                </TableCell>
                                <TableCell>{entry.target}</TableCell>
                                <TableCell sx={{ color: 'text.secondary' }}>
                                    {formatAuditDetails(entry.details)}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </TableContainer>
        )}
    </Paper>
);

export default AuditLogTab;
