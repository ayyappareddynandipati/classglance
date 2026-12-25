import React, { useMemo, useState } from 'react';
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
    Typography,
} from '@mui/material';
import EmptyState from '../../components/common/EmptyState';
import FilterSelect from '../../components/common/FilterSelect';
import SearchField from '../../components/common/SearchField';
import { formatSession } from '../../utils/formatDateTime';

const STATUSES = ['Pending', 'Approved', 'Rejected'].map((status) => ({ value: status, label: status }));

const RequestsTab = ({ requestsList, fetchRequests, handleReviewRequest }) => {
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [savingId, setSavingId] = useState(null);

    const review = async (id, status) => {
        setSavingId(id);
        await handleReviewRequest(id, status);
        setSavingId(null);
    };

    const filteredRequests = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return requestsList.filter((req) => {
            const matchesSearch =
                !q ||
                (req.student_name || '').toLowerCase().includes(q) ||
                (req.roll_number || '').toLowerCase().includes(q) ||
                (req.subject || '').toLowerCase().includes(q) ||
                (req.reason || '').toLowerCase().includes(q);
            const matchesStatus = !statusFilter || req.status === statusFilter;
            return matchesSearch && matchesStatus;
        });
    }, [requestsList, searchQuery, statusFilter]);

    const hasActiveFilter = Boolean(searchQuery || statusFilter);

    return (
        <Paper elevation={1} sx={{ p: { xs: 2, md: 3 }, borderRadius: '12px' }}>
            <Box
                sx={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 2,
                    mb: 3,
                }}
            >
                <Typography variant="h6" component="h2" sx={{ fontWeight: 500 }}>
                    Student Leave & Correction Requests
                </Typography>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center' }}>
                    <SearchField
                        placeholder="Search student or roll"
                        sx={{ minWidth: 210 }}
                        value={searchQuery}
                        onChange={setSearchQuery}
                    />
                    <FilterSelect
                        label="Status"
                        all="All Statuses"
                        options={STATUSES}
                        value={statusFilter}
                        onChange={setStatusFilter}
                    />
                    <Button
                        size="small"
                        variant="outlined"
                        onClick={() => {
                            setSearchQuery('');
                            setStatusFilter('');
                        }}
                    >
                        Reset
                    </Button>
                    <Button variant="outlined" size="small" onClick={fetchRequests}>
                        Refresh
                    </Button>
                </Box>
            </Box>

            {filteredRequests.length === 0 ? (
                <EmptyState
                    title="No requests found"
                    description={
                        hasActiveFilter
                            ? 'No requests match your filters.'
                            : 'Student leave and attendance correction requests will appear here.'
                    }
                />
            ) : (
                <TableContainer>
                    <Table>
                        <TableHead>
                            <TableRow>
                                <TableCell>Student</TableCell>
                                <TableCell>Section</TableCell>
                                <TableCell>Session</TableCell>
                                <TableCell>Type</TableCell>
                                <TableCell>Reason</TableCell>
                                <TableCell>Status</TableCell>
                                <TableCell align="right">Actions</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {filteredRequests.map((req) => (
                                <TableRow key={req.id} hover>
                                    <TableCell>
                                        {req.student_name} ({req.roll_number})
                                    </TableCell>
                                    <TableCell>{req.section_name}</TableCell>
                                    <TableCell sx={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                                        {formatSession(req.session_id)}
                                        {req.subject ? ` · ${req.subject}` : ''}
                                    </TableCell>
                                    <TableCell sx={{ textTransform: 'capitalize' }}>{req.request_type}</TableCell>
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
                                    <TableCell align="right">
                                        {req.status === 'Pending' && (
                                            <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
                                                <Button
                                                    size="small"
                                                    variant="contained"
                                                    color="success"
                                                    aria-label={`Approve request of ${req.student_name}`}
                                                    disabled={savingId !== null}
                                                    onClick={() => review(req.id, 'Approved')}
                                                >
                                                    Approve
                                                </Button>
                                                <Button
                                                    size="small"
                                                    variant="outlined"
                                                    color="error"
                                                    aria-label={`Reject request of ${req.student_name}`}
                                                    disabled={savingId !== null}
                                                    onClick={() => review(req.id, 'Rejected')}
                                                >
                                                    Reject
                                                </Button>
                                            </Box>
                                        )}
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

export default RequestsTab;
