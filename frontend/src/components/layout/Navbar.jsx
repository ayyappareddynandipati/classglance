import React from 'react';
import {
    AppBar,
    Toolbar,
    Typography,
    Avatar,
    Box,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Button,
    Chip,
    Alert,
    Snackbar,
} from '@mui/material';
import Lock from '@mui/icons-material/Lock';
import Logout from '@mui/icons-material/Logout';
import { useAuth } from '../../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import BrandMark from '../common/BrandMark';
import ChangePassword from '../ChangePassword';
import { READ_ONLY_DEMO_EVENT } from '../../utils/demoData';
import { nameInitial } from '../../utils/facultyLogin';
import { ROLE_HOME_PATH } from '../../utils/sessionManager';

const DEMO_ROLES = [
    { key: 'admin', label: 'Admin' },
    { key: 'faculty', label: 'Faculty' },
    { key: 'student', label: 'Student' },
];

const Navbar = ({ title = 'ClassGlance' }) => {
    const { user, logoutAll, switchRole } = useAuth();
    const navigate = useNavigate();
    const [profileOpen, setProfileOpen] = React.useState(false);
    const [passwordOpen, setPasswordOpen] = React.useState(false);
    const [passwordChanged, setPasswordChanged] = React.useState(false);
    const [readOnlyToastOpen, setReadOnlyToastOpen] = React.useState(false);
    const displayName = user?.full_name || user?.username || '';

    React.useEffect(() => {
        const handleReadOnlyAttempt = () => setReadOnlyToastOpen(true);
        window.addEventListener(READ_ONLY_DEMO_EVENT, handleReadOnlyAttempt);
        return () => window.removeEventListener(READ_ONLY_DEMO_EVENT, handleReadOnlyAttempt);
    }, []);

    const handleOpenProfile = () => {
        setPasswordChanged(false);
        setProfileOpen(true);
    };

    const handleLogout = () => {
        const wasDemo = Boolean(user?.readOnly);
        // React Router applies navigation as a transition. Clear the session in the same
        // transition, or PrivateRoute sees "no user" on the old page and redirects to /login.
        React.startTransition(() => {
            navigate(wasDemo ? '/' : '/login');
            logoutAll();
        });
    };

    const handleDemoRoleSwitch = (targetRole) => {
        if (targetRole === user?.role) return;
        if (switchRole?.(targetRole)) {
            navigate(ROLE_HOME_PATH[targetRole] || '/');
        }
    };

    return (
        <>
            <AppBar
                position="sticky"
                elevation={0}
                sx={{
                    backgroundColor: 'background.paper',
                    borderBottom: '1px solid',
                    borderColor: 'divider',
                    borderRadius: 0,
                }}
            >
                <Toolbar sx={{ justifyContent: 'space-between', minHeight: '60px !important', px: { xs: 2, sm: 3 } }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                        <BrandMark size={20} color="#1d4ed8" />
                        <Typography
                            variant="h6"
                            component="div"
                            sx={{
                                fontWeight: 500,
                                fontSize: '1rem',
                                color: 'text.primary',
                                letterSpacing: '-0.01em',
                            }}
                        >
                            {title}
                        </Typography>
                    </Box>

                    {user && (
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                            <Button
                                onClick={handleOpenProfile}
                                aria-label="Account profile"
                                sx={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 1.25,
                                    textTransform: 'none',
                                    minWidth: 'auto',
                                    px: 1.25,
                                    py: 0.5,
                                    borderRadius: '8px',
                                    color: 'text.primary',
                                    '&:hover': {
                                        backgroundColor: '#f4f4f5',
                                    },
                                }}
                            >
                                <Avatar
                                    sx={{
                                        width: 30,
                                        height: 30,
                                        bgcolor: '#171717',
                                        color: '#ffffff',
                                        fontSize: '0.8125rem',
                                        fontWeight: 500,
                                    }}
                                >
                                    {nameInitial(displayName)}
                                </Avatar>
                                <Box sx={{ textAlign: 'left', display: { xs: 'none', sm: 'block' } }}>
                                    <Typography
                                        variant="body2"
                                        sx={{ fontWeight: 500, color: 'text.primary', lineHeight: 1.2 }}
                                    >
                                        {displayName}
                                    </Typography>
                                    <Typography
                                        variant="caption"
                                        sx={{ color: 'text.secondary', textTransform: 'capitalize', display: 'block' }}
                                    >
                                        {user.role}
                                    </Typography>
                                </Box>
                            </Button>
                            <Button
                                size="small"
                                variant="outlined"
                                color={user.readOnly ? 'primary' : 'error'}
                                startIcon={<Logout sx={{ fontSize: 16 }} />}
                                onClick={handleLogout}
                                sx={{
                                    flexShrink: 0,
                                    whiteSpace: 'nowrap',
                                    '& .MuiButton-startIcon': { display: { xs: 'none', sm: 'inherit' } },
                                }}
                            >
                                {user.readOnly ? 'Exit Demo' : 'Logout'}
                            </Button>
                        </Box>
                    )}
                </Toolbar>
            </AppBar>

            {user?.readOnly && (
                <Box
                    role="region"
                    aria-label="Read-only demo banner"
                    sx={{
                        px: { xs: 2, sm: 3 },
                        py: 1,
                        backgroundColor: '#eff6ff',
                        borderBottom: '1px solid #bfdbfe',
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 1.5,
                    }}
                >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                        <Chip label="Read-Only Demo" size="small" color="primary" variant="outlined" />
                        <Typography variant="body2" sx={{ color: '#1e3a8a', fontWeight: 500 }}>
                            Read-only demo mode — changes are disabled.
                        </Typography>
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                        <Typography variant="caption" sx={{ color: '#1e40af', mr: 0.5 }}>
                            Switch role:
                        </Typography>
                        {DEMO_ROLES.map((item) => (
                            <Button
                                key={item.key}
                                size="small"
                                variant={user.role === item.key ? 'contained' : 'outlined'}
                                color="primary"
                                onClick={() => handleDemoRoleSwitch(item.key)}
                                sx={{ minWidth: 'auto', px: 1.25, py: 0.25, fontSize: '0.75rem' }}
                            >
                                {item.label}
                            </Button>
                        ))}
                    </Box>
                </Box>
            )}

            {user && (
                <Dialog open={profileOpen} onClose={() => setProfileOpen(false)} maxWidth="xs" fullWidth>
                    <DialogTitle sx={{ fontWeight: 500, borderBottom: '1px solid', borderColor: 'divider' }}>
                        Account Profile
                    </DialogTitle>
                    <DialogContent sx={{ pt: 2.5 }}>
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
                            {passwordChanged && <Alert severity="success">Password updated successfully.</Alert>}
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                                <Avatar
                                    sx={{
                                        width: 44,
                                        height: 44,
                                        bgcolor: '#171717',
                                        color: '#ffffff',
                                        fontWeight: 500,
                                    }}
                                >
                                    {nameInitial(displayName)}
                                </Avatar>
                                <Box>
                                    <Typography variant="body1" sx={{ fontWeight: 500 }}>
                                        {displayName}
                                    </Typography>
                                    {user.full_name && (
                                        <Typography
                                            variant="caption"
                                            color="text.secondary"
                                            sx={{ fontFamily: "'IBM Plex Mono', monospace", display: 'block' }}
                                        >
                                            {user.username}
                                        </Typography>
                                    )}
                                    <Chip
                                        label={user.role}
                                        size="small"
                                        variant="outlined"
                                        sx={{ mt: 0.5, textTransform: 'capitalize' }}
                                    />
                                </Box>
                            </Box>
                        </Box>
                    </DialogContent>
                    <DialogActions sx={{ p: 2, justifyContent: 'space-between' }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <Button
                                variant="outlined"
                                startIcon={<Lock sx={{ fontSize: 16 }} />}
                                onClick={() => setPasswordOpen(true)}
                                disabled={Boolean(user.readOnly)}
                            >
                                Change Password
                            </Button>
                            {user.readOnly && (
                                <Typography variant="caption" color="text.secondary">
                                    Disabled in demo
                                </Typography>
                            )}
                        </Box>
                        <Button variant="contained" onClick={() => setProfileOpen(false)}>
                            Close
                        </Button>
                    </DialogActions>
                </Dialog>
            )}

            <ChangePassword
                open={passwordOpen}
                onClose={() => setPasswordOpen(false)}
                onSuccess={() => {
                    setPasswordOpen(false);
                    setPasswordChanged(true);
                }}
            />

            <Snackbar
                open={readOnlyToastOpen}
                autoHideDuration={3500}
                onClose={() => setReadOnlyToastOpen(false)}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
            >
                <Alert severity="info" variant="filled" onClose={() => setReadOnlyToastOpen(false)}>
                    Read-only demo: changes are disabled. Explore as much as you like.
                </Alert>
            </Snackbar>
        </>
    );
};

export default Navbar;
