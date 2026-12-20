import React, { useState } from 'react';
import {
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Paper,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Typography,
} from '@mui/material';
import { Check as CheckIcon, Close as CloseIcon } from '@mui/icons-material';

/** Session completion modal with clickable Present/Absent lists and 1-click attendance toggles. */
const SessionSummaryDialog = ({ open, onClose, sessionSummary, summaryFilter, setSummaryFilter, onUpdateStatus }) => {
    const [savingKey, setSavingKey] = useState(null);

    const presentList = sessionSummary?.present_students || [];
    const absentList = sessionSummary?.absent_students || [];
    const activeList = summaryFilter === 'present' ? presentList : absentList;
    const isPresentView = summaryFilter === 'present';
    const nextStatus = isPresentView ? 'Absent' : 'Present';

    const handleQuickToggle = async (student) => {
        setSavingKey(student.id);
        await onUpdateStatus(student, nextStatus);
        setSavingKey(null);
    };

    const handleMarkAllPresent = async () => {
        if (absentList.length === 0) return;
        setSavingKey('all');
        for (const student of absentList) {
            await onUpdateStatus(student, 'Present');
        }
        setSavingKey(null);
    };

    return (
        <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
            <DialogTitle sx={{ fontWeight: 600 }}>Session Summary</DialogTitle>
            <DialogContent>
                {sessionSummary && (
                    <Box sx={{ pt: 1 }}>
                        <Typography variant="body1" sx={{ mb: 2 }}>
                            {sessionSummary.message}
                        </Typography>

                        <Box
                            sx={{
                                display: 'grid',
                                gridTemplateColumns: 'repeat(2, 1fr)',
                                gap: 2,
                                mb: 3,
                            }}
                        >
                            <Paper
                                elevation={0}
                                role="button"
                                tabIndex={0}
                                aria-pressed={isPresentView}
                                aria-label={`Show Present Students (${presentList.length})`}
                                onClick={() => setSummaryFilter('present')}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        setSummaryFilter('present');
                                    }
                                }}
                                sx={{
                                    p: 2,
                                    textAlign: 'center',
                                    cursor: 'pointer',
                                    bgcolor: isPresentView ? 'rgba(22, 163, 74, 0.14)' : 'rgba(22, 163, 74, 0.06)',
                                    border: isPresentView
                                        ? '2px solid rgba(22, 163, 74, 0.7)'
                                        : '1px solid rgba(22, 163, 74, 0.24)',
                                    transition: 'border-color 0.15s, background-color 0.15s',
                                }}
                            >
                                <Typography
                                    variant="h3"
                                    sx={{
                                        fontWeight: 500,
                                        fontVariantNumeric: 'tabular-nums',
                                        color: 'success.main',
                                    }}
                                >
                                    {presentList.length}
                                </Typography>
                                <Typography variant="body2" color="text.secondary">
                                    Present
                                </Typography>
                            </Paper>

                            <Paper
                                elevation={0}
                                role="button"
                                tabIndex={0}
                                aria-pressed={!isPresentView}
                                aria-label={`Show Absent Students (${absentList.length})`}
                                onClick={() => setSummaryFilter('absent')}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        setSummaryFilter('absent');
                                    }
                                }}
                                sx={{
                                    p: 2,
                                    textAlign: 'center',
                                    cursor: 'pointer',
                                    bgcolor: !isPresentView ? 'rgba(220, 38, 38, 0.14)' : 'rgba(220, 38, 38, 0.06)',
                                    border: !isPresentView
                                        ? '2px solid rgba(220, 38, 38, 0.7)'
                                        : '1px solid rgba(220, 38, 38, 0.24)',
                                    transition: 'border-color 0.15s, background-color 0.15s',
                                }}
                            >
                                <Typography
                                    variant="h3"
                                    sx={{
                                        fontWeight: 500,
                                        fontVariantNumeric: 'tabular-nums',
                                        color: 'error.main',
                                    }}
                                >
                                    {absentList.length}
                                </Typography>
                                <Typography variant="body2" color="text.secondary">
                                    Absent
                                </Typography>
                            </Paper>
                        </Box>

                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                            <Typography variant="subtitle1" sx={{ fontWeight: 'bold' }}>
                                {isPresentView ? 'Present Students' : 'Absent Students'}
                            </Typography>
                            {!isPresentView && absentList.length > 0 && (
                                <Button
                                    size="small"
                                    variant="outlined"
                                    color="success"
                                    startIcon={<CheckIcon sx={{ fontSize: 15 }} />}
                                    disabled={savingKey !== null}
                                    onClick={handleMarkAllPresent}
                                >
                                    {savingKey === 'all' ? 'Updating...' : 'Mark All Present'}
                                </Button>
                            )}
                        </Box>

                        <TableContainer component={Paper} variant="outlined">
                            <Table size="small">
                                <TableHead>
                                    <TableRow sx={{ bgcolor: 'grey.100' }}>
                                        <TableCell sx={{ fontWeight: 'bold' }}>Roll Number</TableCell>
                                        <TableCell sx={{ fontWeight: 'bold' }}>Name</TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 'bold' }}>
                                            Attendance
                                        </TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {activeList.length === 0 ? (
                                        <TableRow>
                                            <TableCell
                                                colSpan={3}
                                                align="center"
                                                sx={{ py: 2, color: 'text.secondary' }}
                                            >
                                                {isPresentView ? 'No students marked present.' : 'No absent students.'}
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        activeList.map((student) => (
                                            <TableRow key={student.id}>
                                                <TableCell>{student.roll_number}</TableCell>
                                                <TableCell>{student.name}</TableCell>
                                                <TableCell align="right">
                                                    <Button
                                                        size="small"
                                                        variant="outlined"
                                                        color={isPresentView ? 'error' : 'success'}
                                                        startIcon={
                                                            isPresentView ? (
                                                                <CloseIcon sx={{ fontSize: 15 }} />
                                                            ) : (
                                                                <CheckIcon sx={{ fontSize: 15 }} />
                                                            )
                                                        }
                                                        aria-label={`Mark ${student.name} ${nextStatus}`}
                                                        disabled={savingKey !== null}
                                                        onClick={() => handleQuickToggle(student)}
                                                    >
                                                        {savingKey === student.id
                                                            ? 'Saving...'
                                                            : isPresentView
                                                              ? 'Mark Absent'
                                                              : 'Mark Present'}
                                                    </Button>
                                                </TableCell>
                                            </TableRow>
                                        ))
                                    )}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    </Box>
                )}
            </DialogContent>
            <DialogActions sx={{ p: 2.5 }}>
                <Button variant="contained" onClick={onClose}>
                    Close
                </Button>
            </DialogActions>
        </Dialog>
    );
};

export default SessionSummaryDialog;
