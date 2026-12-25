import React, { useEffect, useEffectEvent, useRef, useState } from 'react';
import {
    Alert,
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    MenuItem,
    TextField,
} from '@mui/material';
import api from '../../api/axios';
import SelectField from '../../components/common/SelectField';
import useFormSave from '../../hooks/useFormSave';
import { logError } from '../../utils/apiError';
import { formatLocalDate } from '../../utils/dateRange';
import { formatDate } from '../../utils/formatDateTime';
import { required } from '../../utils/formRules';

const formatSessionOption = (sess) => {
    const subj = sess.subject || 'General';
    const timePart = sess.started_at
        ? new Date(sess.started_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
        : '';
    const statusPart = sess.my_status && sess.my_status !== 'Not Marked' ? ` (${sess.my_status})` : '';
    return timePart ? `${subj} · ${timePart}${statusPart}` : `${subj}${statusPart}`;
};

const RULES = {
    date: required('Choose a date'),
    session_id: (id, form) => (form.needsClass && !id ? 'Choose a class' : ''),
    reason: required('Write a reason for your request'),
};
const SERVER_FIELDS = [[/reason/i, 'reason']];

const LeaveRequestForm = ({ onClose, onSent }) => {
    const today = formatLocalDate(new Date());
    const [form, setForm] = useState({
        date: today,
        session_id: '',
        subject: '',
        request_type: 'leave',
        reason: '',
    });
    const [classes, setClasses] = useState([]); // the student's classes on form.date
    const [latestClassDate, setLatestClassDate] = useState(null); // '' = no past class at all
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(false);
    const loadIdRef = useRef(0); // only the newest answer counts
    const { errors, saving, save, fieldProps, clearError } = useFormSave(RULES, SERVER_FIELDS);

    const isCorrection = form.request_type === 'correction';
    const day = formatDate(form.date);

    /** Ask for classes; `onList` gets the list unless something newer was asked meanwhile. */
    const loadClasses = async (params, onList) => {
        loadIdRef.current += 1;
        const id = loadIdRef.current;
        setLoading(true);
        setLoadError(false);
        try {
            const res = await api.get('/attendance/my-sessions', { params });
            if (id !== loadIdRef.current) return;
            onList(Array.isArray(res.data) ? res.data : []);
        } catch (error) {
            if (id !== loadIdRef.current) return;
            logError('Failed to fetch classes', error);
            setClasses([]);
            setLoadError(true);
        }
        setLoading(false);
    };

    const showDay = (date, list) => {
        setClasses(list);
        setForm((prev) => {
            // A correction is for one class. A leave covers the whole day unless the student picks a class.
            const only = prev.request_type === 'correction' && list.length === 1 ? list[0] : null;
            return { ...prev, date, session_id: only?.session_id || '', subject: only?.subject || '' };
        });
    };

    const changeDate = (date) => {
        clearError('date', 'session_id', 'form');
        showDay(date, []);
        if (date) {
            loadClasses({ date }, (list) => showDay(date, list));
        } else {
            loadIdRef.current += 1;
            setLoading(false);
        }
    };

    const changeType = (request_type) => {
        clearError('date', 'session_id', 'form');
        setForm((prev) => ({ ...prev, request_type }));
        if (request_type === 'leave') {
            changeDate(today);
            return;
        }
        // Newest first, so the first one is the latest class.
        loadClasses(undefined, (list) => {
            const latest = list[0]?.session_date || '';
            setLatestClassDate(latest);
            showDay(
                latest || today,
                list.filter((sess) => sess.session_date === latest),
            );
        });
    };

    const loadToday = useEffectEvent(() => changeDate(today));
    useEffect(() => {
        loadToday();
    }, []);

    const noClassText = () => {
        if (latestClassDate === '') return 'You have no past classes to correct yet. For a day off, choose leave.';
        const latest = latestClassDate ? ` Your latest class was on ${formatDate(latestClassDate)}.` : '';
        return `No class on ${day}. Choose another date.${latest}`;
    };

    const cannotCorrect = isCorrection && !loading && classes.length === 0;
    const submit = () => {
        if (loading || cannotCorrect) return;
        save(
            { ...form, needsClass: isCorrection && classes.length > 0 },
            async () => {
                await api.post('/attendance/requests', {
                    session_id: form.session_id || form.date,
                    subject: form.subject.trim() || null,
                    request_type: form.request_type,
                    reason: form.reason.trim(),
                });
                onSent();
            },
            'The request could not be sent. Please try again.',
        );
    };

    return (
        <>
            <DialogTitle sx={{ fontWeight: 500 }}>Request Leave / Correction</DialogTitle>
            <DialogContent>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
                    {errors.form && <Alert severity="error">{errors.form}</Alert>}
                    <SelectField
                        label="Request Type"
                        size="small"
                        fullWidth
                        value={form.request_type}
                        onChange={(e) => changeType(e.target.value)}
                    >
                        <MenuItem value="leave">Medical / Official Leave</MenuItem>
                        <MenuItem value="correction">Attendance Correction</MenuItem>
                    </SelectField>

                    <TextField
                        label="Class Date"
                        type="date"
                        size="small"
                        required
                        fullWidth
                        slotProps={{
                            inputLabel: { shrink: true },
                            htmlInput: isCorrection ? { max: today } : undefined,
                        }}
                        value={form.date}
                        onChange={(e) => changeDate(e.target.value)}
                        {...fieldProps('date')}
                    />

                    {!form.date ? null : loading ? (
                        <Alert severity="info">Checking your classes...</Alert>
                    ) : loadError ? (
                        <Alert severity="warning">Your classes could not be loaded. Choose the date again.</Alert>
                    ) : classes.length > 0 ? (
                        <SelectField
                            label="Class / Session"
                            size="small"
                            fullWidth
                            required={isCorrection}
                            displayEmpty
                            value={form.session_id}
                            onChange={(e) => {
                                const chosen = classes.find((sess) => sess.session_id === e.target.value);
                                clearError('session_id', 'form');
                                setForm({
                                    ...form,
                                    session_id: e.target.value,
                                    subject: chosen ? chosen.subject || form.subject : '',
                                });
                            }}
                            {...fieldProps('session_id')}
                        >
                            <MenuItem value="">
                                {isCorrection ? 'Select a class on this date' : 'Whole day (every class)'}
                            </MenuItem>
                            {classes.map((sess) => (
                                <MenuItem key={sess.session_id} value={sess.session_id}>
                                    {formatSessionOption(sess)}
                                </MenuItem>
                            ))}
                        </SelectField>
                    ) : isCorrection ? (
                        <Alert severity="warning">{noClassText()}</Alert>
                    ) : (
                        <Alert severity="info">
                            No class is recorded on {day}. Your leave will be for the whole day.
                        </Alert>
                    )}

                    <TextField
                        label="Subject (Optional)"
                        placeholder="CS301 - DBMS"
                        size="small"
                        fullWidth
                        value={form.subject}
                        onChange={(e) => setForm({ ...form, subject: e.target.value })}
                    />

                    <TextField
                        label="Reason"
                        required
                        multiline
                        rows={3}
                        size="small"
                        fullWidth
                        value={form.reason}
                        onChange={(e) => {
                            clearError('reason', 'form');
                            setForm({ ...form, reason: e.target.value });
                        }}
                        {...fieldProps('reason')}
                    />
                </Box>
            </DialogContent>
            <DialogActions sx={{ p: 2 }}>
                <Button onClick={onClose} disabled={saving}>
                    Cancel
                </Button>
                <Button variant="contained" onClick={submit} disabled={saving || loading || cannotCorrect}>
                    Submit Request
                </Button>
            </DialogActions>
        </>
    );
};

const LeaveRequestDialog = ({ open, onClose, onSent }) => (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
        <LeaveRequestForm onClose={onClose} onSent={onSent} />
    </Dialog>
);

export default LeaveRequestDialog;
