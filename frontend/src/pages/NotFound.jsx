import React from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { Box, Button, Container, Paper, Typography } from '@mui/material';
import ArrowBack from '@mui/icons-material/ArrowBack';
import Home from '@mui/icons-material/Home';
import BrandMark from '../components/common/BrandMark';
import { useAuth } from '../context/AuthContext';
import usePageTitle from '../hooks/usePageTitle';
import { ROLE_HOME_PATH } from '../utils/sessionManager';

const NotFound = () => {
    usePageTitle('Page not found');
    const navigate = useNavigate();
    const { user } = useAuth() || {};
    const homePath = user?.role ? ROLE_HOME_PATH[user.role] || '/' : '/';
    const homeLabel = user?.role ? 'Back to Dashboard' : 'Back to Home';

    return (
        <Box
            sx={{
                minHeight: '100vh',
                backgroundColor: 'background.default',
                color: 'text.primary',
                display: 'flex',
                flexDirection: 'column',
            }}
        >
            <Box
                component="header"
                sx={{ backgroundColor: 'background.paper', borderBottom: '1px solid', borderColor: 'divider' }}
            >
                <Container maxWidth="lg">
                    <Box
                        component={RouterLink}
                        to="/"
                        sx={{
                            height: 64,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 1.5,
                            color: 'inherit',
                            textDecoration: 'none',
                        }}
                    >
                        <BrandMark size={22} color="#1d4ed8" />
                        <Box>
                            <Typography
                                variant="h6"
                                component="p"
                                sx={{ fontWeight: 500, lineHeight: 1.1, fontSize: '1rem' }}
                            >
                                ClassGlance
                            </Typography>
                            <Typography
                                variant="caption"
                                color="text.secondary"
                                sx={{ display: { xs: 'none', sm: 'block' } }}
                            >
                                Classroom face recognition attendance
                            </Typography>
                        </Box>
                    </Box>
                </Container>
            </Box>

            <Box
                component="main"
                id="main"
                tabIndex={-1}
                sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', px: 2, py: 8 }}
            >
                <Paper
                    elevation={0}
                    sx={{
                        maxWidth: 440,
                        width: '100%',
                        p: 4,
                        borderRadius: '16px',
                        border: '1px solid',
                        borderColor: 'divider',
                        textAlign: 'center',
                    }}
                >
                    <Typography
                        variant="caption"
                        sx={{
                            color: 'primary.main',
                            fontWeight: 700,
                            letterSpacing: '0.12em',
                            textTransform: 'uppercase',
                        }}
                    >
                        404 Error
                    </Typography>
                    <Typography variant="h4" component="h1" sx={{ fontWeight: 600, mt: 1 }}>
                        Page not found
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5, lineHeight: 1.6 }}>
                        The page you are looking for doesn&apos;t exist or the URL may have been mistyped.
                    </Typography>
                    <Box sx={{ mt: 3, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 1.5 }}>
                        <Button variant="outlined" startIcon={<ArrowBack />} onClick={() => navigate(-1)}>
                            Go back
                        </Button>
                        <Button variant="contained" component={RouterLink} to={homePath} startIcon={<Home />}>
                            {homeLabel}
                        </Button>
                    </Box>
                </Paper>
            </Box>
        </Box>
    );
};

export default NotFound;
