import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Button, Typography } from '@mui/material';
import { useAuth } from '../../context/AuthContext';
import { DEMO_ROLES } from '../../utils/demoData';
import { ROLE_HOME_PATH } from '../../utils/sessionManager';

/** One-click read-only live demo launcher (Admin, Faculty, Student) for Landing & Login. */
const DemoRolePicker = ({ variant = 'light' }) => {
    const navigate = useNavigate();
    const auth = useAuth() || {};
    const enterDemo = auth.enterDemo;
    const isDark = variant === 'dark';

    const [launching, setLaunching] = React.useState(null);
    const [error, setError] = React.useState('');

    const handleLaunchDemo = async (role) => {
        if (!enterDemo || launching) return;
        setError('');
        setLaunching(role);
        const result = await enterDemo(role);
        setLaunching(null);
        if (result?.success) {
            navigate(ROLE_HOME_PATH[result.role] || '/');
        } else {
            setError('The live demo is not available right now.');
        }
    };

    return (
        <Box
            sx={{
                mt: isDark ? 4 : 3,
                p: 2,
                borderRadius: '12px',
                border: '1px solid',
                borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : 'divider',
                backgroundColor: isDark ? 'rgba(255, 255, 255, 0.04)' : '#f8fafc',
                maxWidth: isDark ? 500 : '100%',
            }}
        >
            <Typography
                variant="caption"
                sx={{
                    display: 'block',
                    fontWeight: 600,
                    mb: 1.25,
                    color: isDark ? '#f4f4f5' : 'text.primary',
                    fontSize: '0.8125rem',
                }}
            >
                Try the live demo · no sign-up
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1 }}>
                {DEMO_ROLES.map((acct) => (
                    <Button
                        key={acct.role}
                        size="small"
                        variant="outlined"
                        onClick={() => handleLaunchDemo(acct.role)}
                        disabled={Boolean(launching)}
                        sx={{
                            flexDirection: 'column',
                            py: 0.75,
                            px: 1,
                            textTransform: 'none',
                            borderColor: isDark ? 'rgba(255, 255, 255, 0.2)' : 'divider',
                            color: isDark ? '#f4f4f5' : 'text.primary',
                            backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : 'background.paper',
                            '&:hover': {
                                borderColor: isDark ? '#60a5fa' : 'primary.main',
                                backgroundColor: isDark ? 'rgba(96, 165, 250, 0.12)' : 'rgba(29, 78, 216, 0.04)',
                            },
                        }}
                    >
                        <Box component="span" sx={{ fontWeight: 500, fontSize: '0.8125rem', lineHeight: 1.2 }}>
                            {acct.label}
                        </Box>
                        <Box
                            component="span"
                            sx={{
                                fontSize: '0.6875rem',
                                color: isDark ? '#a1a1aa' : 'text.secondary',
                                lineHeight: 1.3,
                            }}
                        >
                            {acct.note}
                        </Box>
                    </Button>
                ))}
            </Box>
            <Typography
                variant="caption"
                sx={{
                    display: 'block',
                    mt: 1,
                    color: isDark ? '#a1a1aa' : 'text.secondary',
                    fontSize: '0.72rem',
                }}
            >
                Read-only preview with sample data — explore every dashboard without creating an account.
            </Typography>
            {launching && (
                <Typography
                    role="status"
                    variant="caption"
                    sx={{ display: 'block', mt: 0.75, color: isDark ? '#a1a1aa' : 'text.secondary' }}
                >
                    Starting the demo… Waking up the free server can take up to a minute.
                </Typography>
            )}
            {error && (
                <Typography role="alert" variant="caption" sx={{ display: 'block', mt: 0.75, color: 'error.main' }}>
                    {error}
                </Typography>
            )}
        </Box>
    );
};

export default DemoRolePicker;
