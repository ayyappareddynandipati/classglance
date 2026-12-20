import React from 'react';
import {
    Alert,
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControl,
    InputLabel,
    MenuItem,
    Select,
    TextField,
} from '@mui/material';
import { formatLocalDate } from '../../utils/dateRange';

const formatSessionOption = (sess) => {
    const subj = sess.subject || 'General';
    const timePart = sess.started_at
        ? new Date(sess.started_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
        : '';
    const statusPart = sess.my_status && sess.my_status !== 'Not Marked' ? ` (${sess.my_status})` : '';
    return timePart ? `${subj} · ${timePart}${statusPart}` : `${subj}${statusPart}`;
};

const LeaveRequestDialog = ({
    open,
    onClose,
    requestForm,
    setRequestForm,
    dateSessions = [],
    loadingSessions = false,
    onDateChange,
    onSubmit,
}) => {
    const todayStr = formatLocalDate(new Date());
    const hasSessions = dateSessions.length > 0;
    const isCorrectionBlocked = requestForm.request_type === 'correction' && !hasSessions;
    const canSubmit =
        Boolean(requestForm.reason?.trim()) &&
        !loadingSessions &&
        !isCorrectionBlocked &&
        (hasSessions ? Boolean(requestForm.session_id) : Boolean(requestForm.date));

    return (
        <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
            <DialogTitle sx={{ fontWeight: 500 }}>Request Leave / Correction</DialogTitle>
            <DialogContent>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
                    <FormControl fullWidth size="small">
                        <InputLabel>Request Type</InputLabel>
                        <Select
                            value={requestForm.request_type}
                            label="Request Type"
                            onChange={(e) => setRequestForm({ ...requestForm, request_type: e.target.value })}
                        >
                            <MenuItem value="leave">Medical / Official Leave</MenuItem>
                            <MenuItem value="correction">Attendance Correction</MenuItem>
                        </Select>
                    </FormControl>

                    <TextField
                        label="Class Date"
                        type="date"
                        size="small"
                        fullWidth
                        InputLabelProps={{ shrink: true }}
                        inputProps={requestForm.request_type === 'correction' ? { max: todayStr } : undefined}
                        value={requestForm.date || ''}
                        onChange={(e) => onDateChange(e.target.value)}
                    />

                    {loadingSessions ? (
                        <Alert severity="info">Checking classes on {requestForm.date}...</Alert>
                    ) : hasSessions ? (
                        <FormControl fullWidth size="small">
                            <InputLabel shrink>Class / Session</InputLabel>
                            <Select
                                displayEmpty
                                notched
                                value={requestForm.session_id}
                                label="Class / Session"
                                onChange={(e) => {
                                    const chosenId = e.target.value;
                                    const matched = dateSessions.find((s) => s.session_id === chosenId);
                                    setRequestForm({
                                        ...requestForm,
                                        session_id: chosenId,
                                        subject: matched?.subject || requestForm.subject,
                                    });
                                }}
                            >
                                <MenuItem value="">Select a class on this date</MenuItem>
                                {dateSessions.map((sess) => (
                                    <MenuItem key={sess.session_id} value={sess.session_id}>
                                        {formatSessionOption(sess)}
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>
                    ) : requestForm.request_type === 'correction' ? (
                        <Alert severity="warning">
                            No classes occurred on {requestForm.date}. Choose a date when a class took place.
                        </Alert>
                    ) : (
                        <Alert severity="info">
                            No recorded classes on {requestForm.date} yet — submitting an advance leave for this date.
                        </Alert>
                    )}

                    <TextField
                        label="Subject (Optional)"
                        placeholder="CS301 - DBMS"
                        size="small"
                        fullWidth
                        value={requestForm.subject}
                        onChange={(e) => setRequestForm({ ...requestForm, subject: e.target.value })}
                    />

                    <TextField
                        label="Reason"
                        multiline
                        rows={3}
                        size="small"
                        fullWidth
                        value={requestForm.reason}
                        onChange={(e) => setRequestForm({ ...requestForm, reason: e.target.value })}
                    />
                </Box>
            </DialogContent>
            <DialogActions sx={{ p: 2 }}>
                <Button onClick={onClose}>Cancel</Button>
                <Button variant="contained" onClick={onSubmit} disabled={!canSubmit}>
                    Submit Request
                </Button>
            </DialogActions>
        </Dialog>
    );
};

export default LeaveRequestDialog;
