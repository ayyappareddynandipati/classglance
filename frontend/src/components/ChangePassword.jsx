import React, { useState } from 'react';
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
import { Visibility, VisibilityOff, Lock } from '@mui/icons-material';
import api from '../api/axios';
import useFormSave from '../hooks/useFormSave';
import { newPasswordRule, required } from '../utils/formRules';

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

const ChangePassword = ({ open, onClose, onSuccess, cancelLabel = 'Cancel' }) => {
    const [oldPassword, setOldPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const { errors, saving: loading, save, fieldProps, clearError } = useFormSave(RULES, SERVER_FIELDS);
    const [showOldPassword, setShowOldPassword] = useState(false);
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);

    const getPasswordStrength = (password) => {
        if (!password) return 0;
        let strength = 0;
        if (password.length >= 8) strength += 25;
        if (password.length >= 12) strength += 25;
        if (/[a-z]/.test(password) && /[A-Z]/.test(password)) strength += 25;
        if (/\d/.test(password)) strength += 15;
        if (/[^a-zA-Z\d]/.test(password)) strength += 10;
        return Math.min(strength, 100);
    };

    const passwordStrength = getPasswordStrength(newPassword);

    const getStrengthColor = () => {
        if (passwordStrength < 40) return 'error';
        if (passwordStrength < 70) return 'warning';
        return 'success';
    };

    const getStrengthLabel = () => {
        if (passwordStrength < 40) return 'Weak';
        if (passwordStrength < 70) return 'Medium';
        return 'Strong';
    };

    const handleSubmit = () =>
        save(
            { oldPassword, newPassword, confirmPassword },
            async () => {
                await api.post('/users/change-password', {
                    old_password: oldPassword,
                    new_password: newPassword,
                });
                onSuccess();
                setOldPassword('');
                setNewPassword('');
                setConfirmPassword('');
            },
            'Failed to change password',
        );

    return (
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth="sm"
            fullWidth
            PaperProps={{
                sx: {
                    borderRadius: '16px',
                },
            }}
        >
            <DialogTitle sx={{ pb: 1 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                    <Lock color="primary" />
                    <Typography variant="h6" sx={{ fontWeight: 600 }}>
                        Change Password
                    </Typography>
                </Box>
            </DialogTitle>

            <DialogContent>
                <Box sx={{ pt: 2 }}>
                    {errors.form && (
                        <Alert severity="error" sx={{ mb: 3, borderRadius: 2 }}>
                            {errors.form}
                        </Alert>
                    )}

                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
                        <TextField
                            label="Current Password"
                            type={showOldPassword ? 'text' : 'password'}
                            fullWidth
                            required
                            value={oldPassword}
                            onChange={(e) => {
                                setOldPassword(e.target.value);
                                clearError('oldPassword');
                            }}
                            {...fieldProps('oldPassword')}
                            disabled={loading}
                            InputProps={{
                                endAdornment: (
                                    <InputAdornment position="end">
                                        <IconButton
                                            onClick={() => setShowOldPassword(!showOldPassword)}
                                            edge="end"
                                            disabled={loading}
                                        >
                                            {showOldPassword ? <VisibilityOff /> : <Visibility />}
                                        </IconButton>
                                    </InputAdornment>
                                ),
                            }}
                        />

                        <Box>
                            <TextField
                                label="New Password"
                                type={showNewPassword ? 'text' : 'password'}
                                fullWidth
                                required
                                value={newPassword}
                                onChange={(e) => {
                                    setNewPassword(e.target.value);
                                    clearError('newPassword', 'confirmPassword');
                                }}
                                {...fieldProps('newPassword')}
                                disabled={loading}
                                InputProps={{
                                    endAdornment: (
                                        <InputAdornment position="end">
                                            <IconButton
                                                onClick={() => setShowNewPassword(!showNewPassword)}
                                                edge="end"
                                                disabled={loading}
                                            >
                                                {showNewPassword ? <VisibilityOff /> : <Visibility />}
                                            </IconButton>
                                        </InputAdornment>
                                    ),
                                }}
                            />
                            {newPassword && (
                                <Box sx={{ mt: 1 }}>
                                    <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                                        <Typography variant="caption" color="text.secondary">
                                            Password Strength
                                        </Typography>
                                        <Typography
                                            variant="caption"
                                            color={`${getStrengthColor()}.main`}
                                            sx={{ fontWeight: 600 }}
                                        >
                                            {getStrengthLabel()}
                                        </Typography>
                                    </Box>
                                    <LinearProgress
                                        variant="determinate"
                                        value={passwordStrength}
                                        color={getStrengthColor()}
                                        sx={{ height: 6, borderRadius: 3 }}
                                    />
                                </Box>
                            )}
                        </Box>

                        <TextField
                            label="Confirm New Password"
                            type={showConfirmPassword ? 'text' : 'password'}
                            fullWidth
                            required
                            value={confirmPassword}
                            onChange={(e) => {
                                setConfirmPassword(e.target.value);
                                clearError('confirmPassword');
                            }}
                            disabled={loading}
                            {...(confirmPassword && newPassword !== confirmPassword
                                ? { error: true, helperText: 'Passwords do not match' }
                                : fieldProps('confirmPassword'))}
                            InputProps={{
                                endAdornment: (
                                    <InputAdornment position="end">
                                        <IconButton
                                            onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                                            edge="end"
                                            disabled={loading}
                                        >
                                            {showConfirmPassword ? <VisibilityOff /> : <Visibility />}
                                        </IconButton>
                                    </InputAdornment>
                                ),
                            }}
                        />
                    </Box>
                </Box>
            </DialogContent>

            <DialogActions sx={{ p: 2.5, gap: 1 }}>
                <Button onClick={onClose} disabled={loading} size="large">
                    {cancelLabel}
                </Button>
                <Button variant="contained" onClick={handleSubmit} disabled={loading} size="large" sx={{ px: 3 }}>
                    {loading ? 'Changing...' : 'Change Password'}
                </Button>
            </DialogActions>
        </Dialog>
    );
};

export default ChangePassword;
