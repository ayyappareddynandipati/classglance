import React from 'react';
import {
    Box,
    Button,
    Chip,
    Paper,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
} from '@mui/material';
import DateRangeFields from '../../components/common/DateRangeFields';
import EmptyState from '../../components/common/EmptyState';
import FilterSelect from '../../components/common/FilterSelect';
import SearchField from '../../components/common/SearchField';
import { formatSession } from '../../utils/formatDateTime';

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
    const request = details.match(/^session=(\S+)\s+type=(\S+)$/);
    if (request) {
        return `Type: ${request[2]} · Session: ${formatSession(request[1])}`;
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

const AuditLogTab = ({ auditLogs, auditFilters, setAuditFilters }) => (
    <Paper elevation={1} sx={{ p: { xs: 2, md: 3 }, borderRadius: '12px' }}>
        <Box
            sx={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 1.5,
                mb: 3,
                alignItems: 'center',
            }}
        >
            <FilterSelect
                label="Action"
                all="All Actions"
                options={AUDIT_ACTIONS}
                value={auditFilters.action}
                onChange={(action) => setAuditFilters({ ...auditFilters, action })}
                minWidth={220}
            />

            <SearchField
                label="Search"
                placeholder="Actor, target, or details"
                sx={{ minWidth: 220 }}
                value={auditFilters.search}
                onChange={(search) => setAuditFilters({ ...auditFilters, search })}
            />

            <DateRangeFields filters={auditFilters} onChange={setAuditFilters} />

            <Button
                variant="outlined"
                onClick={() => setAuditFilters({ action: '', search: '', start_date: '', end_date: '' })}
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
