import React, { useState } from 'react';
import {
    Alert,
    Box,
    Button,
    Checkbox,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControlLabel,
    TextField,
    Typography,
} from '@mui/material';
import api from '../../api/axios';
import { useFeedback } from '../../context/FeedbackContext';
import useFormSave from '../../hooks/useFormSave';
import useLastValue from '../../hooks/useLastValue';
import { required } from '../../utils/formRules';

const RULES = { new_password: required('Enter a new password') };
const SERVER_FIELDS = [[/password/i, 'new_password']];

const ResetPasswordForm = ({ target, onClose }) => {
    const { notify } = useFeedback();
    const [form, setForm] = useState({ new_password: '', force_first_login: true });
    const { errors, saving, save, fieldProps, clearError } = useFormSave(RULES, SERVER_FIELDS);

    const submit = () =>
        save(
            form,
            async () => {
                await api.post(`/users/${target.userId}/reset-password`, form);
                onClose();
                notify(`Password reset successfully for ${target.label}`);
            },
            'Failed to reset the password',
        );

    return (
        <>
            <DialogTitle sx={{ fontWeight: 600 }}>Reset Password</DialogTitle>
            <DialogContent>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
                    {errors.form && <Alert severity="error">{errors.form}</Alert>}
                    <Typography variant="body2" color="text.secondary">
                        Set a new password for <strong>{target.label}</strong>.
                    </Typography>
                    <TextField
                        label="New Password"
                        type="password"
                        autoComplete="new-password"
                        required
                        fullWidth
                        value={form.new_password}
                        onChange={(e) => {
                            setForm({ ...form, new_password: e.target.value });
                            clearError('new_password');
                        }}
                        {...fieldProps('new_password')}
                    />
                    <FormControlLabel
                        control={
                            <Checkbox
                                checked={form.force_first_login}
                                onChange={(e) => setForm({ ...form, force_first_login: e.target.checked })}
                            />
                        }
                        label="Require password change on next login"
                    />
                </Box>
            </DialogContent>
            <DialogActions sx={{ p: 2.5 }}>
                <Button onClick={onClose} disabled={saving}>
                    Cancel
                </Button>
                <Button variant="contained" color="warning" onClick={submit} disabled={saving}>
                    Reset Password
                </Button>
            </DialogActions>
        </>
    );
};

/** `target` is { userId, label }. Closed when it is null. */
const ResetPasswordDialog = ({ target, onClose }) => {
    const shown = useLastValue(target);
    return (
        <Dialog open={Boolean(target)} onClose={onClose} maxWidth="xs" fullWidth>
            {shown && <ResetPasswordForm key={shown.userId} target={shown} onClose={onClose} />}
        </Dialog>
    );
};

export default ResetPasswordDialog;
