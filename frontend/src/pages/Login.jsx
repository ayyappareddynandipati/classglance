import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useFeedback } from '../context/FeedbackContext';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';
import {
    Box,
    Button,
    Chip,
    TextField,
    Typography,
    Alert,
    Paper,
    InputAdornment,
    IconButton,
    CircularProgress,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
} from '@mui/material';
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import ChangePassword from '../components/ChangePassword';
import BrandMark from '../components/common/BrandMark';
import DemoRolePicker from '../components/common/DemoRolePicker';
import useFormSave from '../hooks/useFormSave';
import usePageTitle from '../hooks/usePageTitle';
import { checkForm, newPasswordRule, optionalEmail, required } from '../utils/formRules';

const SIGN_IN_RULES = {
    username: required('Enter your username'),
    password: required('Enter your password'),
};
const OTP_REQUEST_RULES = {
    username: required('Enter your username'),
    email: (value) => required('Enter your registered email')(value) || optionalEmail(value),
};
const OTP_RESET_RULES = {
    otp: required('Enter the 6-digit OTP from your email'),
    new_password: newPasswordRule,
};
const OTP_SERVER_FIELDS = [
    [/otp/i, 'otp'],
    [/password/i, 'new_password'],
];

const SAMPLE_DETECTIONS = [
    { roll: 'CS24012', name: 'Ananya Rao', score: '0.84', left: '14%', top: '22%', width: '24%', height: '48%' },
    { roll: 'CS24019', name: 'Karthik M', score: '0.79', left: '54%', top: '26%', width: '22%', height: '44%' },
];

const Login = () => {
    usePageTitle('Sign in');
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [showPasswordChange, setShowPasswordChange] = useState(false);
    const [, setFirstLogin] = useState(false);
    const [forgotOpen, setForgotOpen] = useState(false);
    const [otpStep, setOtpStep] = useState('request');
    const [otpForm, setOtpForm] = useState({ username: '', email: '', otp: '', new_password: '' });
    const [otpNotice, setOtpNotice] = useState('');
    const [missing, setMissing] = useState({}); // empty sign-in fields
    const otpRequest = useFormSave(OTP_REQUEST_RULES);
    const otpReset = useFormSave(OTP_RESET_RULES, OTP_SERVER_FIELDS);
    const otpLoading = otpRequest.saving || otpReset.saving;
    const otpError = (otpStep === 'request' ? otpRequest : otpReset).errors.form;
    const { user, login, logout } = useAuth();
    const { notify } = useFeedback();
    const navigate = useNavigate();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        const empty = checkForm({ username, password }, SIGN_IN_RULES);
        setMissing(empty);
        if (Object.keys(empty).length > 0) return;
        setLoading(true);

        try {
            const result = await login(username, password);
            if (result.success) {
                const role = result.role;
                const firstLoginFlag = Boolean(result.first_login);

                if (firstLoginFlag) {
                    setFirstLogin(true);
                    setShowPasswordChange(true);
                } else {
                    navigateByRole(role);
                }
            } else {
                setError(result.message || 'Invalid username or password');
                const form = document.getElementById('login-form');
                form?.classList.add('animate-shake');
                setTimeout(() => form?.classList.remove('animate-shake'), 400);
            }
        } catch {
            setError('An error occurred. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const navigateByRole = (role) => {
        if (role === 'admin') navigate('/admin');
        else if (role === 'faculty') navigate('/faculty');
        else if (role === 'student') navigate('/student');
        else navigate('/');
    };

    const handlePasswordChangeSuccess = () => {
        setShowPasswordChange(false);
        notify('Password changed successfully! Please login again with your new password.');
        logout();
        setUsername('');
        setPassword('');
        setFirstLogin(false);
    };

    // Only the "Log out" button leaves the first-password dialog; Esc and clicks outside pass a reason.
    const handlePasswordChangeCancel = (_event, reason) => {
        if (reason) return;
        setShowPasswordChange(false);
        logout();
        setPassword('');
        setFirstLogin(false);
    };

    const openForgotPasswordDialog = () => {
        setOtpStep('request');
        setOtpForm({ username: username || '', email: '', otp: '', new_password: '' });
        setOtpNotice('');
        otpRequest.resetErrors();
        otpReset.resetErrors();
        setForgotOpen(true);
    };

    const closeForgotPasswordDialog = () => {
        setForgotOpen(false);
    };

    const handleRequestOtp = () => {
        setOtpNotice('');
        otpRequest.save(
            otpForm,
            async () => {
                const res = await api.post('/auth/request-otp', {
                    username: otpForm.username.trim(),
                    email: otpForm.email.trim(),
                });
                setOtpNotice(res.data?.message || 'OTP sent if the username and email match.');
                otpReset.resetErrors();
                setOtpStep('confirm');
            },
            'Failed to send OTP',
        );
    };

    const handleResetWithOtp = () => {
        setOtpNotice('');
        otpReset.save(
            otpForm,
            async () => {
                await api.post('/auth/reset-password-otp', {
                    username: otpForm.username.trim(),
                    otp: otpForm.otp.trim(),
                    new_password: otpForm.new_password,
                });
                setForgotOpen(false);
                notify('Password reset successfully. Sign in with your new password.');
            },
            'Invalid or expired OTP',
        );
    };

    const bindOtp = (form, field) => ({
        required: true,
        fullWidth: true,
        value: otpForm[field],
        onChange: (e) => {
            setOtpForm({ ...otpForm, [field]: e.target.value });
            form.clearError(field, 'form');
        },
        disabled: otpLoading,
        ...form.fieldProps(field),
    });

    return (
        <Box
            component="main"
            id="main"
            tabIndex={-1}
            sx={{
                minHeight: '100vh',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'background.default',
                px: { xs: 2, sm: 4 },
                py: 4,
            }}
        >
            <Box
                sx={{
                    width: '100%',
                    maxWidth: 1120,
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', md: '1.15fr 0.85fr' },
                    gap: { xs: 4, md: 8 },
                    alignItems: 'center',
                }}
            >
                {/* Left Column: Product Overview + Optical Frame Preview */}
                <Box sx={{ display: { xs: 'none', md: 'flex' }, flexDirection: 'column', gap: 3 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                        <BrandMark boxed />
                        <Typography variant="h6" component="p" sx={{ fontWeight: 500, color: 'text.primary' }}>
                            ClassGlance
                        </Typography>
                    </Box>

                    <Box>
                        <Typography
                            variant="h1"
                            component="p"
                            sx={{
                                fontSize: '2.5rem',
                                fontWeight: 500,
                                color: 'text.primary',
                                letterSpacing: '-0.025em',
                                lineHeight: 1.12,
                                mb: 1.5,
                            }}
                        >
                            Classroom attendance from a single frame
                        </Typography>
                        <Typography variant="body1" color="text.secondary" sx={{ maxWidth: 460 }}>
                            Detect and match enrolled students in one pass, with section-scoped sessions and CSV or
                            Excel reports.
                        </Typography>
                    </Box>

                    {/* Optical Viewfinder Preview */}
                    <Paper
                        elevation={0}
                        sx={{
                            p: 2,
                            borderRadius: '16px',
                            border: '1px solid',
                            borderColor: 'divider',
                            backgroundColor: 'background.paper',
                        }}
                    >
                        <Box
                            sx={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                mb: 1.5,
                            }}
                        >
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <Box
                                    sx={{
                                        width: 8,
                                        height: 8,
                                        borderRadius: '50%',
                                        backgroundColor: 'success.main',
                                    }}
                                />
                                <Typography variant="body2" sx={{ fontWeight: 500, color: 'text.primary' }}>
                                    CSE-A · Morning Lecture
                                </Typography>
                                <Chip label="Example" size="small" variant="outlined" />
                            </Box>
                            <Typography
                                variant="caption"
                                sx={{
                                    fontFamily: "'IBM Plex Mono', monospace",
                                    color: 'text.secondary',
                                    fontVariantNumeric: 'tabular-nums',
                                }}
                            >
                                YuNet + SFace
                            </Typography>
                        </Box>

                        <Box
                            sx={{
                                position: 'relative',
                                height: 196,
                                borderRadius: '8px',
                                backgroundColor: '#14161a',
                                overflow: 'hidden',
                                border: '1px solid rgba(23, 23, 23, 0.12)',
                            }}
                        >
                            {SAMPLE_DETECTIONS.map((det) => (
                                <Box
                                    key={det.roll}
                                    sx={{
                                        position: 'absolute',
                                        left: det.left,
                                        top: det.top,
                                        width: det.width,
                                        height: det.height,
                                    }}
                                >
                                    {/* Corner-bracket reticle signature */}
                                    <Box
                                        sx={{
                                            position: 'absolute',
                                            inset: 0,
                                            background: `
                                                linear-gradient(#22c55e, #22c55e) 0 0 / 12px 2px no-repeat,
                                                linear-gradient(#22c55e, #22c55e) 0 0 / 2px 12px no-repeat,
                                                linear-gradient(#22c55e, #22c55e) 100% 0 / 12px 2px no-repeat,
                                                linear-gradient(#22c55e, #22c55e) 100% 0 / 2px 12px no-repeat,
                                                linear-gradient(#22c55e, #22c55e) 0 100% / 12px 2px no-repeat,
                                                linear-gradient(#22c55e, #22c55e) 0 100% / 2px 12px no-repeat,
                                                linear-gradient(#22c55e, #22c55e) 100% 100% / 12px 2px no-repeat,
                                                linear-gradient(#22c55e, #22c55e) 100% 100% / 2px 12px no-repeat
                                            `,
                                        }}
                                    />
                                    <Box
                                        sx={{
                                            position: 'absolute',
                                            top: -22,
                                            left: 0,
                                            px: 1,
                                            py: 0.25,
                                            borderRadius: '4px',
                                            backgroundColor: 'success.main',
                                            color: '#ffffff',
                                            fontSize: '0.75rem',
                                            fontFamily: "'IBM Plex Mono', monospace",
                                            whiteSpace: 'nowrap',
                                            fontVariantNumeric: 'tabular-nums',
                                        }}
                                    >
                                        {det.roll} · {det.score}
                                    </Box>
                                </Box>
                            ))}

                            <Box
                                sx={{
                                    position: 'absolute',
                                    bottom: 12,
                                    left: 12,
                                    right: 12,
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    color: 'rgba(255, 255, 255, 0.72)',
                                    fontSize: '0.75rem',
                                    fontFamily: "'IBM Plex Mono', monospace",
                                    fontVariantNumeric: 'tabular-nums',
                                }}
                            >
                                <span>2 faces matched</span>
                                <span>0.18 s / frame</span>
                            </Box>
                        </Box>
                    </Paper>
                </Box>

                {/* Right Column: Sign-in Card */}
                <Box sx={{ display: 'flex', justifyContent: 'center' }}>
                    <Paper
                        elevation={0}
                        sx={{
                            p: { xs: 3, sm: 4 },
                            width: '100%',
                            maxWidth: 420,
                            borderRadius: '16px',
                            border: '1px solid',
                            borderColor: 'divider',
                            backgroundColor: 'background.paper',
                            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.06)',
                        }}
                    >
                        <Box sx={{ display: { xs: 'flex', md: 'none' }, alignItems: 'center', gap: 1.25, mb: 3 }}>
                            <BrandMark boxed />
                            <Typography variant="h6" component="p" sx={{ fontWeight: 500 }}>
                                ClassGlance
                            </Typography>
                        </Box>

                        <Box sx={{ mb: 3 }}>
                            <Typography
                                variant="h3"
                                component="h1"
                                sx={{ fontWeight: 500, color: 'text.primary', mb: 0.5 }}
                            >
                                Sign in to ClassGlance
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                                Enter your institute credentials
                            </Typography>
                        </Box>

                        {error && (
                            <Alert severity="error" sx={{ mb: 2.5, borderRadius: '8px' }}>
                                {error}
                            </Alert>
                        )}

                        <Box
                            id="login-form"
                            component="form"
                            noValidate
                            onSubmit={handleSubmit}
                            sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}
                        >
                            <TextField
                                label="Username"
                                autoComplete="username"
                                variant="outlined"
                                fullWidth
                                required
                                value={username}
                                onChange={(e) => {
                                    setUsername(e.target.value);
                                    setMissing({ ...missing, username: '' });
                                }}
                                error={Boolean(missing.username)}
                                helperText={missing.username}
                                autoFocus
                                disabled={loading}
                            />

                            <TextField
                                label="Password"
                                autoComplete="current-password"
                                variant="outlined"
                                type={showPassword ? 'text' : 'password'}
                                fullWidth
                                required
                                value={password}
                                onChange={(e) => {
                                    setPassword(e.target.value);
                                    setMissing({ ...missing, password: '' });
                                }}
                                error={Boolean(missing.password)}
                                helperText={missing.password}
                                disabled={loading}
                                slotProps={{
                                    input: {
                                        endAdornment: (
                                            <InputAdornment position="end">
                                                <IconButton
                                                    onClick={() => setShowPassword(!showPassword)}
                                                    edge="end"
                                                    disabled={loading}
                                                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                                                >
                                                    {showPassword ? (
                                                        <VisibilityOff sx={{ fontSize: 18 }} />
                                                    ) : (
                                                        <Visibility sx={{ fontSize: 18 }} />
                                                    )}
                                                </IconButton>
                                            </InputAdornment>
                                        ),
                                    },
                                }}
                            />

                            <Button
                                type="submit"
                                variant="contained"
                                size="large"
                                fullWidth
                                disabled={loading}
                                startIcon={loading ? <CircularProgress size={18} color="inherit" /> : null}
                                sx={{ mt: 1 }}
                            >
                                {loading ? 'Signing in...' : 'Sign In'}
                            </Button>

                            <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                                <Button
                                    size="small"
                                    onClick={openForgotPasswordDialog}
                                    disabled={loading}
                                    sx={{ color: 'text.secondary', fontWeight: 400 }}
                                >
                                    Forgot Password?
                                </Button>
                            </Box>
                        </Box>

                        <DemoRolePicker variant="light" />
                    </Paper>
                </Box>
            </Box>

            <Dialog open={forgotOpen} onClose={closeForgotPasswordDialog} maxWidth="xs" fullWidth>
                <DialogTitle sx={{ fontWeight: 500 }}>Reset Password via OTP</DialogTitle>
                <DialogContent>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
                        {otpError && <Alert severity="error">{otpError}</Alert>}
                        {otpNotice && <Alert severity="info">{otpNotice}</Alert>}
                        {otpStep === 'request' ? (
                            <>
                                <Typography variant="body2" color="text.secondary">
                                    Enter your username and registered e-mail to receive a 6-digit OTP. If you do not
                                    have an e-mail on file, contact an administrator.
                                </Typography>
                                <TextField
                                    label="Username"
                                    autoComplete="username"
                                    {...bindOtp(otpRequest, 'username')}
                                />
                                <TextField
                                    label="Registered Email"
                                    type="email"
                                    autoComplete="email"
                                    {...bindOtp(otpRequest, 'email')}
                                />
                            </>
                        ) : (
                            <>
                                <TextField
                                    label="6-digit OTP"
                                    autoComplete="one-time-code"
                                    slotProps={{ htmlInput: { inputMode: 'numeric' } }}
                                    {...bindOtp(otpReset, 'otp')}
                                />
                                <TextField
                                    label="New Password"
                                    type="password"
                                    autoComplete="new-password"
                                    {...bindOtp(otpReset, 'new_password')}
                                />
                            </>
                        )}
                    </Box>
                </DialogContent>
                <DialogActions sx={{ p: 2 }}>
                    <Button onClick={closeForgotPasswordDialog} disabled={otpLoading}>
                        Cancel
                    </Button>
                    {otpStep === 'request' ? (
                        <Button variant="contained" onClick={handleRequestOtp} disabled={otpLoading}>
                            {otpLoading ? 'Sending...' : 'Send OTP'}
                        </Button>
                    ) : (
                        <>
                            <Button onClick={() => setOtpStep('request')} disabled={otpLoading}>
                                Back
                            </Button>
                            <Button variant="contained" onClick={handleResetWithOtp} disabled={otpLoading}>
                                {otpLoading ? 'Resetting...' : 'Reset Password'}
                            </Button>
                        </>
                    )}
                </DialogActions>
            </Dialog>

            <ChangePassword
                open={showPasswordChange || Boolean(user?.first_login)}
                onClose={handlePasswordChangeCancel}
                onSuccess={handlePasswordChangeSuccess}
                cancelLabel="Log out"
            />
        </Box>
    );
};

export default Login;
