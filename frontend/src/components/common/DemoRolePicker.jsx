import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Button, Typography } from '@mui/material';
import AdminPanelSettingsOutlined from '@mui/icons-material/AdminPanelSettingsOutlined';
import CoPresentOutlined from '@mui/icons-material/CoPresentOutlined';
import SchoolOutlined from '@mui/icons-material/SchoolOutlined';
import { useAuth } from '../../context/AuthContext';
import { DEMO_ROLES } from '../../utils/demoData';
import { ROLE_HOME_PATH } from '../../utils/sessionManager';

const ROLE_ICONS = { admin: AdminPanelSettingsOutlined, faculty: CoPresentOutlined, student: SchoolOutlined };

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
                {DEMO_ROLES.map((acct) => {
                    const RoleIcon = ROLE_ICONS[acct.role];
                    return (
                        <Button
                            key={acct.role}
                            variant="outlined"
                            onClick={() => handleLaunchDemo(acct.role)}
                            disabled={Boolean(launching)}
                            sx={{
                                // The login card is narrow, so the icon stays above the text there.
                                flexDirection: isDark ? { xs: 'column', sm: 'row' } : 'column',
                                gap: isDark ? { xs: 0.5, sm: 1.25 } : 0.5,
                                minHeight: 56,
                                // Three equal buttons with one-line text, also on very narrow phones.
                                minWidth: 0,
                                whiteSpace: 'nowrap',
                                py: 1,
                                px: { xs: 0.25, sm: 1 },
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
                            <RoleIcon sx={{ fontSize: 20, color: isDark ? '#93c5fd' : 'primary.main' }} />
                            <Box
                                component="span"
                                sx={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    textAlign: isDark ? { xs: 'center', sm: 'left' } : 'center',
                                }}
                            >
                                <Box component="span" sx={{ fontWeight: 500, fontSize: '0.875rem', lineHeight: 1.3 }}>
                                    {acct.label}
                                </Box>
                                <Box
                                    component="span"
                                    sx={{
                                        fontSize: '0.75rem',
                                        color: isDark ? '#a1a1aa' : 'text.secondary',
                                        lineHeight: 1.3,
                                    }}
                                >
                                    {acct.note}
                                </Box>
                            </Box>
                        </Button>
                    );
                })}
            </Box>
            <Typography
                variant="caption"
                sx={{
                    display: 'block',
                    mt: 1,
                    color: isDark ? '#a1a1aa' : 'text.secondary',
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
