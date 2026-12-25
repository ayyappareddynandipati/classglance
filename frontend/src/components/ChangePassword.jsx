import React, { useId, useState } from 'react';
import {
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    TextField,
    Button,
    Alert,
    Box,
    Typography,
    InputAdornment,
    IconButton,
    LinearProgress,
} from '@mui/material';
import Lock from '@mui/icons-material/Lock';
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import api from '../api/axios';
import useFormSave from '../hooks/useFormSave';
import { newPasswordRule, required } from '../utils/formRules';

const EMPTY = { oldPassword: '', newPassword: '', confirmPassword: '' };
const RULES = {
    oldPassword: required('Enter your current password'),
    newPassword: newPasswordRule,
    confirmPassword: (value, form) => {
        if (!value) return 'Enter the new password again';
        return value === form.newPassword ? '' : 'Passwords do not match';
    },
};
const SERVER_FIELDS = [
    [/old password/i, 'oldPassword'],
    [/password/i, 'newPassword'],
];

const strengthOf = (password) => {
    let score = 0;
    if (password.length >= 8) score += 25;
    if (password.length >= 12) score += 25;
    if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 25;
    if (/\d/.test(password)) score += 15;
    if (/[^a-zA-Z\d]/.test(password)) score += 10;
    if (score < 40) return { score, color: 'error', label: 'Weak' };
    if (score < 70) return { score, color: 'warning', label: 'Medium' };
    return { score, color: 'success', label: 'Strong' };
};

/** A password box with its own show/hide button. */
const PasswordField = ({ label, disabled, ...props }) => {
    const [shown, setShown] = useState(false);
    return (
        <TextField
            label={label}
            type={shown ? 'text' : 'password'}
            fullWidth
            required
            disabled={disabled}
            {...props}
            slotProps={{
                input: {
                    endAdornment: (
                        <InputAdornment position="end">
                            <IconButton
                                onClick={() => setShown(!shown)}
                                edge="end"
                                disabled={disabled}
                                aria-label={`${shown ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
                            >
                                {shown ? <VisibilityOff /> : <Visibility />}
                            </IconButton>
                        </InputAdornment>
                    ),
                },
            }}
        />
    );
};

const ChangePassword = ({ open, onClose, onSuccess, cancelLabel = 'Cancel' }) => {
    const formId = useId();
    const [form, setForm] = useState(EMPTY);
    const { errors, saving: loading, save, fieldProps, clearError } = useFormSave(RULES, SERVER_FIELDS);
    const { newPassword, confirmPassword } = form;
    const strength = strengthOf(newPassword);

    const bind = (field, ...alsoClear) => ({
        value: form[field],
        onChange: (e) => {
            setForm({ ...form, [field]: e.target.value });
            clearError(field, ...alsoClear);
        },
        disabled: loading,
        ...fieldProps(field),
    });

    const handleSubmit = (e) => {
        e.preventDefault();
        save(
            form,
            async () => {
                await api.post('/users/change-password', {
                    old_password: form.oldPassword,
                    new_password: newPassword,
                });
                onSuccess();
                setForm(EMPTY);
            },
            'Failed to change password',
        );
    };

    return (
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth="sm"
            fullWidth
            slotProps={{ paper: { sx: { borderRadius: '16px' } } }}
        >
            <DialogTitle sx={{ pb: 1, display: 'flex', alignItems: 'center', gap: 1.5 }}>
                <Lock color="primary" />
                <Typography variant="h6" component="span" sx={{ fontWeight: 600 }}>
                    Change Password
                </Typography>
            </DialogTitle>

            <DialogContent>
                <Box
                    component="form"
                    id={formId}
                    noValidate
                    onSubmit={handleSubmit}
                    sx={{ pt: 2, display: 'flex', flexDirection: 'column', gap: 2.5 }}
                >
                    {errors.form && (
                        <Alert severity="error" sx={{ borderRadius: 2 }}>
                            {errors.form}
                        </Alert>
                    )}

                    <PasswordField label="Current Password" autoComplete="current-password" {...bind('oldPassword')} />

                    <Box>
                        <PasswordField
                            label="New Password"
                            autoComplete="new-password"
                            {...bind('newPassword', 'confirmPassword')}
                        />
                        {newPassword && (
                            <Box sx={{ mt: 1 }}>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                                    <Typography variant="caption" color="text.secondary">
                                        Password Strength
                                    </Typography>
                                    <Typography
                                        variant="caption"
                                        color={`${strength.color}.main`}
                                        sx={{ fontWeight: 600 }}
                                    >
                                        {strength.label}
                                    </Typography>
                                </Box>
                                <LinearProgress
                                    aria-label="Password strength"
                                    variant="determinate"
                                    value={strength.score}
                                    color={strength.color}
                                    sx={{ height: 6, borderRadius: 3 }}
                                />
                            </Box>
                        )}
                    </Box>

                    <PasswordField
                        label="Confirm New Password"
                        autoComplete="new-password"
                        {...bind('confirmPassword')}
                        {...(confirmPassword &&
                            newPassword !== confirmPassword && {
                                error: true,
                                helperText: 'Passwords do not match',
                            })}
                    />
                </Box>
            </DialogContent>

            <DialogActions sx={{ p: 2.5, gap: 1 }}>
                <Button onClick={onClose} disabled={loading} size="large">
                    {cancelLabel}
                </Button>
                <Button type="submit" form={formId} variant="contained" disabled={loading} size="large" sx={{ px: 3 }}>
                    {loading ? 'Changing...' : 'Change Password'}
                </Button>
            </DialogActions>
        </Dialog>
    );
};

export default ChangePassword;
