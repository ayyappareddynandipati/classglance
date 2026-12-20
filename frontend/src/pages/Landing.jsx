import React from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Box, Button, Container, IconButton, Paper, Typography, Chip } from '@mui/material';
import {
    ArrowForward,
    CloudUpload,
    CenterFocusStrong,
    VerifiedUser,
    Download,
    AdminPanelSettings,
    CoPresent,
    School,
    Tune,
    TableChart,
    Lock,
    BarChart,
    Close,
    Menu as MenuIcon,
    GitHub,
} from '@mui/icons-material';
import BrandMark from '../components/common/BrandMark';
import DemoRolePicker from '../components/common/DemoRolePicker';
import { useAuth } from '../context/AuthContext';
import { ROLE_HOME_PATH } from '../utils/sessionManager';
import usePageTitle from '../hooks/usePageTitle';

const STEPS = [
    {
        icon: CloudUpload,
        title: 'Import and enrol',
        text: 'Add students individually or via CSV/Excel, then capture 3–5 photos. Only 128-number embeddings are saved, never raw images.',
    },
    {
        icon: CenterFocusStrong,
        title: 'Detect every face',
        text: 'OpenCV YuNet locates all faces and 5 facial landmarks in a live webcam frame or uploaded class photograph.',
    },
    {
        icon: VerifiedUser,
        title: 'Match safely',
        text: 'SFace cosine similarity pairs one student per face with stricter small-face thresholds and optional webcam liveness.',
    },
    {
        icon: Download,
        title: 'Report and notify',
        text: 'Export CSV or Excel sheets, override Late or Absent entries, and e-mail absentees or students below 75%.',
    },
];

const ROLES = [
    {
        icon: AdminPanelSettings,
        title: 'Admin',
        items: [
            'Sections, students, and faculty accounts',
            'Bulk CSV/Excel student import',
            'Webcam or photo face enrolment',
            'Faculty-section mapping & password resets',
        ],
    },
    {
        icon: CoPresent,
        title: 'Faculty',
        items: [
            'Live webcam or photo-upload sessions',
            'Subject labels and camera selector',
            'Manual Present, Late, or Absent override',
            'Past session history & CSV/Excel exports',
        ],
    },
    {
        icon: School,
        title: 'Student',
        items: [
            'Live attendance rate against 75% target',
            'Session log with subject and status',
            'Filter history by status or date range',
            'Self-service e-mail OTP password reset',
        ],
    },
];

const FEATURES = [
    {
        icon: CenterFocusStrong,
        title: 'Multi-face CPU pipeline',
        text: 'YuNet + SFace ONNX models recognise an entire classroom frame in 0.1–0.4 s without a GPU.',
    },
    {
        icon: VerifiedUser,
        title: 'Small-face & liveness guards',
        text: 'Faces under 48 px require a stricter 0.50 score, and live sessions can require frame-to-frame motion.',
    },
    {
        icon: Tune,
        title: 'Manual overrides & subjects',
        text: 'Tag sessions with course codes and mark late arrivals or missed detections manually.',
    },
    {
        icon: TableChart,
        title: 'CSV & Excel workflows',
        text: 'Import class rosters in bulk and download formatted attendance reports per session.',
    },
    {
        icon: Lock,
        title: 'Section-scoped access',
        text: 'JWT role checks restrict faculty to assigned sections and require first-login password updates.',
    },
    {
        icon: BarChart,
        title: 'Analytics & e-mail alerts',
        text: 'Track per-student attendance rates across sessions and alert students below threshold.',
    },
];

const PREVIEW_DETECTIONS = [
    { label: 'CS24012 · 0.84', left: '8%', top: '24%', width: '25%', height: '52%', ok: true },
    { label: 'CS24019 · 0.79', left: '39%', top: '20%', width: '24%', height: '50%', ok: true },
    {
        label: 'Too far · move closer',
        left: '68%',
        top: '34%',
        width: '16%',
        height: '34%',
        ok: false,
        alignRight: true,
    },
];

const REPO_URL = 'https://github.com/ayyappareddynandipati/classglance';
const API_DOCS_URL = 'https://classglance-xtby.onrender.com/docs';
const AUTHOR = {
    name: 'Ayyappa Reddy Nandipati',
    linkedin: 'https://www.linkedin.com/in/ayyappareddynandipati/',
    portfolio: 'https://ayyappareddy.vercel.app',
};
const EXTERNAL = { target: '_blank', rel: 'noopener noreferrer' };

const SECTION_LINKS = [
    { href: '#how', label: 'How it works' },
    { href: '#roles', label: 'Roles' },
    { href: '#features', label: 'Features' },
];

const PREVIEW_LOGS = [
    { roll: 'CS24012', name: 'Ananya Rao', status: 'Present' },
    { roll: 'CS24019', name: 'Karthik M', status: 'Present' },
    { roll: 'CS24025', name: 'Meera Nair', status: 'Late' },
];

const Landing = () => {
    usePageTitle();
    const { user } = useAuth();
    const dashboardPath = user?.role ? ROLE_HOME_PATH[user.role] || '/login' : '/login';
    const ctaLabel = user ? 'Open Dashboard' : 'Sign in';
    const [menuOpen, setMenuOpen] = React.useState(false);

    return (
        <Box sx={{ minHeight: '100vh', backgroundColor: 'background.default', color: 'text.primary' }}>
            {/* Top Bar */}
            <Box
                component="header"
                sx={{
                    position: 'sticky',
                    top: 0,
                    zIndex: 20,
                    backgroundColor: 'background.paper',
                    borderBottom: '1px solid',
                    borderColor: 'divider',
                }}
            >
                <Container maxWidth="lg">
                    <Box
                        sx={{
                            height: 64,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 2,
                        }}
                    >
                        <Box
                            component={RouterLink}
                            to="/"
                            aria-label="ClassGlance home"
                            onClick={() => window.scrollTo({ top: 0 })}
                            sx={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 1.5,
                                color: 'inherit',
                                textDecoration: 'none',
                            }}
                        >
                            <BrandMark size={22} color="#1d4ed8" />
                            <Box>
                                <Typography variant="h6" sx={{ fontWeight: 500, lineHeight: 1.1, fontSize: '1rem' }}>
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

                        <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 1.5, sm: 3 } }}>
                            <Box component="nav" sx={{ display: { xs: 'none', md: 'flex' }, gap: 3 }}>
                                {SECTION_LINKS.map((link) => (
                                    <Typography
                                        key={link.href}
                                        component="a"
                                        href={link.href}
                                        variant="body2"
                                        sx={{ color: 'text.secondary', '&:hover': { color: 'text.primary' } }}
                                    >
                                        {link.label}
                                    </Typography>
                                ))}
                            </Box>

                            <IconButton
                                component="a"
                                href={REPO_URL}
                                {...EXTERNAL}
                                aria-label="Source code on GitHub"
                                title="Source code on GitHub"
                                sx={{
                                    color: 'text.secondary',
                                    '&:hover': { color: 'text.primary' },
                                    // Very narrow phones: the footer still links to GitHub.
                                    '@media (max-width: 359px)': { display: 'none' },
                                }}
                            >
                                <GitHub fontSize="small" />
                            </IconButton>

                            <IconButton
                                aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                                aria-expanded={menuOpen}
                                aria-controls="landing-mobile-nav"
                                onClick={() => setMenuOpen((open) => !open)}
                                sx={{ display: { xs: 'inline-flex', md: 'none' } }}
                            >
                                {menuOpen ? <Close /> : <MenuIcon />}
                            </IconButton>

                            <Button
                                component={RouterLink}
                                to={dashboardPath}
                                variant="contained"
                                size="small"
                                endIcon={<ArrowForward sx={{ fontSize: 16 }} />}
                            >
                                {ctaLabel}
                            </Button>
                        </Box>
                    </Box>
                    {menuOpen && (
                        <Box
                            component="nav"
                            id="landing-mobile-nav"
                            aria-label="Page sections"
                            sx={{ display: { xs: 'flex', md: 'none' }, flexDirection: 'column', pb: 1.5 }}
                        >
                            {SECTION_LINKS.map((link) => (
                                <Typography
                                    key={link.href}
                                    component="a"
                                    href={link.href}
                                    variant="body1"
                                    onClick={() => setMenuOpen(false)}
                                    sx={{
                                        color: 'text.primary',
                                        py: 1.25,
                                        minHeight: 44,
                                        display: 'flex',
                                        alignItems: 'center',
                                    }}
                                >
                                    {link.label}
                                </Typography>
                            ))}
                        </Box>
                    )}
                </Container>
            </Box>

            {/* Dark Optical Stage Hero */}
            <Box sx={{ backgroundColor: '#111318', color: '#f4f4f5', py: { xs: 7, md: 11 } }}>
                <Container maxWidth="lg">
                    <Box
                        sx={{
                            display: 'grid',
                            gridTemplateColumns: { xs: '1fr', lg: '1.05fr 0.95fr' },
                            gap: { xs: 5, lg: 7 },
                            alignItems: 'center',
                        }}
                    >
                        <Box>
                            <Typography
                                variant="caption"
                                sx={{
                                    display: 'inline-block',
                                    px: 1.5,
                                    py: 0.5,
                                    mb: 2.5,
                                    borderRadius: '9999px',
                                    border: '1px solid rgba(147, 197, 253, 0.3)',
                                    color: '#93c5fd',
                                }}
                            >
                                For academic departments and classrooms
                            </Typography>

                            <Typography
                                variant="h1"
                                sx={{
                                    fontSize: { xs: '2.125rem', sm: '2.875rem' },
                                    fontWeight: 500,
                                    lineHeight: 1.08,
                                    letterSpacing: '-0.025em',
                                    color: '#ffffff',
                                    mb: 2.5,
                                }}
                            >
                                Classroom attendance from a{' '}
                                <Box component="span" sx={{ color: '#60a5fa' }}>
                                    single webcam frame
                                </Box>
                            </Typography>

                            <Typography
                                variant="body1"
                                sx={{
                                    color: '#a1a1aa',
                                    fontSize: '1.0625rem',
                                    lineHeight: 1.6,
                                    maxWidth: 500,
                                    mb: 4,
                                }}
                            >
                                Enrol students once, point a standard webcam at the class, and mark every recognised
                                face in one pass — complete with section permissions, manual overrides, and CSV/Excel
                                reports.
                            </Typography>

                            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5 }}>
                                <Button
                                    component={RouterLink}
                                    to={dashboardPath}
                                    variant="contained"
                                    size="large"
                                    endIcon={<ArrowForward sx={{ fontSize: 18 }} />}
                                    sx={{
                                        bgcolor: '#1d4ed8',
                                        color: '#ffffff',
                                        '&:hover': { bgcolor: '#1e40af' },
                                    }}
                                >
                                    {ctaLabel}
                                </Button>
                                <Button
                                    component="a"
                                    href="#how"
                                    variant="outlined"
                                    size="large"
                                    sx={{
                                        borderColor: 'rgba(255, 255, 255, 0.18)',
                                        color: '#f4f4f5',
                                        bgcolor: 'transparent',
                                        '&:hover': {
                                            borderColor: 'rgba(255, 255, 255, 0.35)',
                                            bgcolor: 'rgba(255, 255, 255, 0.06)',
                                        },
                                    }}
                                >
                                    How it works
                                </Button>
                            </Box>

                            <Box id="try-demo" sx={{ scrollMarginTop: 88 }}>
                                <DemoRolePicker variant="dark" />
                            </Box>
                        </Box>

                        {/* Live Session Product Preview */}
                        <Paper
                            elevation={0}
                            sx={{
                                p: 2.5,
                                borderRadius: '16px',
                                backgroundColor: '#ffffff',
                                color: '#171717',
                                border: '1px solid rgba(255, 255, 255, 0.12)',
                            }}
                        >
                            <Box
                                sx={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    mb: 2,
                                }}
                            >
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                    <Box
                                        sx={{
                                            width: 8,
                                            height: 8,
                                            borderRadius: '50%',
                                            bgcolor: 'success.main',
                                        }}
                                    />
                                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                        CSE-A · CS301 - DBMS
                                    </Typography>
                                </Box>
                                <Typography
                                    variant="caption"
                                    color="text.secondary"
                                    sx={{ fontFamily: "'IBM Plex Mono', monospace" }}
                                >
                                    YuNet + SFace
                                </Typography>
                            </Box>

                            <Box
                                sx={{
                                    display: 'grid',
                                    gridTemplateColumns: 'repeat(3, 1fr)',
                                    gap: 1.5,
                                    mb: 2,
                                }}
                            >
                                {[
                                    ['42 / 45', 'Present'],
                                    ['0.22 s', 'Per frame'],
                                    ['0', 'Wrong matches'],
                                ].map(([val, label]) => (
                                    <Box
                                        key={label}
                                        sx={{
                                            p: 1.5,
                                            borderRadius: '8px',
                                            border: '1px solid',
                                            borderColor: 'divider',
                                            bgcolor: '#fafafa',
                                        }}
                                    >
                                        <Typography
                                            variant="h6"
                                            sx={{
                                                fontWeight: 500,
                                                fontVariantNumeric: 'tabular-nums',
                                                lineHeight: 1.1,
                                            }}
                                        >
                                            {val}
                                        </Typography>
                                        <Typography variant="caption" color="text.secondary">
                                            {label}
                                        </Typography>
                                    </Box>
                                ))}
                            </Box>

                            <Box
                                sx={{
                                    position: 'relative',
                                    height: 164,
                                    borderRadius: '8px',
                                    bgcolor: '#14161a',
                                    mb: 2,
                                    overflow: 'hidden',
                                }}
                            >
                                {PREVIEW_DETECTIONS.map((det) => {
                                    const stroke = det.ok ? '#22c55e' : '#f59e0b';
                                    return (
                                        <Box
                                            key={det.label}
                                            sx={{
                                                position: 'absolute',
                                                left: det.left,
                                                top: det.top,
                                                width: det.width,
                                                height: det.height,
                                            }}
                                        >
                                            <Box
                                                sx={{
                                                    position: 'absolute',
                                                    inset: 0,
                                                    background: `
                                                        linear-gradient(${stroke}, ${stroke}) 0 0 / 10px 2px no-repeat,
                                                        linear-gradient(${stroke}, ${stroke}) 0 0 / 2px 10px no-repeat,
                                                        linear-gradient(${stroke}, ${stroke}) 100% 0 / 10px 2px no-repeat,
                                                        linear-gradient(${stroke}, ${stroke}) 100% 0 / 2px 10px no-repeat,
                                                        linear-gradient(${stroke}, ${stroke}) 0 100% / 10px 2px no-repeat,
                                                        linear-gradient(${stroke}, ${stroke}) 0 100% / 2px 10px no-repeat,
                                                        linear-gradient(${stroke}, ${stroke}) 100% 100% / 10px 2px no-repeat,
                                                        linear-gradient(${stroke}, ${stroke}) 100% 100% / 2px 10px no-repeat
                                                    `,
                                                }}
                                            />
                                            <Box
                                                sx={{
                                                    position: 'absolute',
                                                    top: -21,
                                                    ...(det.alignRight ? { right: 0 } : { left: 0 }),
                                                    px: 0.75,
                                                    py: 0.2,
                                                    borderRadius: '4px',
                                                    bgcolor: det.ok ? 'success.main' : 'warning.main',
                                                    color: '#ffffff',
                                                    fontSize: '0.625rem',
                                                    fontFamily: "'IBM Plex Mono', monospace",
                                                    whiteSpace: 'nowrap',
                                                }}
                                            >
                                                {det.label}
                                            </Box>
                                        </Box>
                                    );
                                })}
                            </Box>

                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                                {PREVIEW_LOGS.map((row) => (
                                    <Box
                                        key={row.roll}
                                        sx={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            px: 1.5,
                                            py: 0.75,
                                            borderRadius: '8px',
                                            bgcolor: '#fafafa',
                                            border: '1px solid',
                                            borderColor: 'divider',
                                        }}
                                    >
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                                            <Typography
                                                variant="caption"
                                                color="text.secondary"
                                                sx={{ fontFamily: "'IBM Plex Mono', monospace" }}
                                            >
                                                {row.roll}
                                            </Typography>
                                            <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                                {row.name}
                                            </Typography>
                                        </Box>
                                        <Chip
                                            size="small"
                                            variant="outlined"
                                            color={row.status === 'Present' ? 'success' : 'warning'}
                                            label={row.status}
                                        />
                                    </Box>
                                ))}
                            </Box>
                        </Paper>
                    </Box>
                </Container>
            </Box>

            {/* How it works */}
            <Box id="how" sx={{ py: { xs: 8, md: 10 } }}>
                <Container maxWidth="lg">
                    <Typography variant="caption" sx={{ color: 'primary.main', fontWeight: 500 }}>
                        How it works
                    </Typography>
                    <Typography variant="h2" sx={{ fontWeight: 500, mt: 0.75, mb: 4 }}>
                        From class roster to attendance report in four steps
                    </Typography>

                    <Box
                        sx={{
                            display: 'grid',
                            gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' },
                            gap: 2.5,
                        }}
                    >
                        {STEPS.map((step, idx) => {
                            const Icon = step.icon;
                            return (
                                <Paper key={step.title} elevation={1} sx={{ p: 3, borderRadius: '12px' }}>
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 2 }}>
                                        <Box
                                            sx={{
                                                width: 28,
                                                height: 28,
                                                borderRadius: '50%',
                                                bgcolor: 'primary.main',
                                                color: '#ffffff',
                                                display: 'grid',
                                                placeItems: 'center',
                                                fontSize: '0.8125rem',
                                                fontWeight: 500,
                                                fontVariantNumeric: 'tabular-nums',
                                            }}
                                        >
                                            {idx + 1}
                                        </Box>
                                        <Icon sx={{ fontSize: 20, color: 'text.secondary' }} />
                                    </Box>
                                    <Typography variant="h6" sx={{ fontWeight: 500, mb: 1 }}>
                                        {step.title}
                                    </Typography>
                                    <Typography variant="body2" color="text.secondary">
                                        {step.text}
                                    </Typography>
                                </Paper>
                            );
                        })}
                    </Box>
                </Container>
            </Box>

            {/* Roles */}
            <Box
                id="roles"
                sx={{
                    backgroundColor: 'background.paper',
                    py: { xs: 8, md: 10 },
                    borderY: '1px solid',
                    borderColor: 'divider',
                }}
            >
                <Container maxWidth="lg">
                    <Typography variant="caption" sx={{ color: 'primary.main', fontWeight: 500 }}>
                        Built for every role
                    </Typography>
                    <Typography variant="h2" sx={{ fontWeight: 500, mt: 0.75, mb: 4 }}>
                        One system, three views
                    </Typography>

                    <Box
                        sx={{
                            display: 'grid',
                            gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' },
                            gap: 2.5,
                        }}
                    >
                        {ROLES.map((role) => {
                            const Icon = role.icon;
                            return (
                                <Paper key={role.title} elevation={1} sx={{ p: 3.5, borderRadius: '12px' }}>
                                    <Box
                                        sx={{
                                            width: 40,
                                            height: 40,
                                            borderRadius: '8px',
                                            bgcolor: 'rgba(29, 78, 216, 0.08)',
                                            color: 'primary.main',
                                            display: 'grid',
                                            placeItems: 'center',
                                            mb: 2,
                                        }}
                                    >
                                        <Icon sx={{ fontSize: 20 }} />
                                    </Box>
                                    <Typography variant="h5" sx={{ fontWeight: 500, mb: 1.5 }}>
                                        {role.title}
                                    </Typography>
                                    <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0, display: 'grid', gap: 1 }}>
                                        {role.items.map((item) => (
                                            <Box
                                                component="li"
                                                key={item}
                                                sx={{
                                                    display: 'flex',
                                                    alignItems: 'baseline',
                                                    gap: 1,
                                                    fontSize: '0.875rem',
                                                    color: 'text.secondary',
                                                }}
                                            >
                                                <Box component="span" sx={{ color: 'primary.main', fontWeight: 500 }}>
                                                    ·
                                                </Box>
                                                <span>{item}</span>
                                            </Box>
                                        ))}
                                    </Box>
                                </Paper>
                            );
                        })}
                    </Box>
                </Container>
            </Box>

            {/* Features & CTA */}
            <Box id="features" sx={{ py: { xs: 8, md: 10 } }}>
                <Container maxWidth="lg">
                    <Typography variant="caption" sx={{ color: 'primary.main', fontWeight: 500 }}>
                        Features
                    </Typography>
                    <Typography variant="h2" sx={{ fontWeight: 500, mt: 0.75, mb: 4 }}>
                        Everything classroom attendance needs
                    </Typography>

                    <Box
                        sx={{
                            display: 'grid',
                            gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(3, 1fr)' },
                            gap: 2,
                        }}
                    >
                        {FEATURES.map((feat) => {
                            const Icon = feat.icon;
                            return (
                                <Paper
                                    key={feat.title}
                                    elevation={1}
                                    sx={{
                                        p: 2.5,
                                        borderRadius: '12px',
                                        display: 'flex',
                                        gap: 2,
                                        alignItems: 'flex-start',
                                    }}
                                >
                                    <Box
                                        sx={{
                                            width: 36,
                                            height: 36,
                                            flexShrink: 0,
                                            borderRadius: '8px',
                                            bgcolor: 'rgba(29, 78, 216, 0.08)',
                                            color: 'primary.main',
                                            display: 'grid',
                                            placeItems: 'center',
                                        }}
                                    >
                                        <Icon sx={{ fontSize: 18 }} />
                                    </Box>
                                    <Box>
                                        <Typography variant="body1" sx={{ fontWeight: 500, mb: 0.5 }}>
                                            {feat.title}
                                        </Typography>
                                        <Typography variant="body2" color="text.secondary">
                                            {feat.text}
                                        </Typography>
                                    </Box>
                                </Paper>
                            );
                        })}
                    </Box>

                    {/* CTA */}
                    <Box
                        sx={{
                            mt: 7,
                            p: { xs: 4, sm: 6 },
                            borderRadius: '16px',
                            backgroundColor: '#1d4ed8',
                            color: '#ffffff',
                            display: 'flex',
                            flexDirection: { xs: 'column', sm: 'row' },
                            alignItems: { xs: 'flex-start', sm: 'center' },
                            justifyContent: 'space-between',
                            gap: 3,
                        }}
                    >
                        <Box>
                            <Typography variant="h3" sx={{ fontWeight: 500, color: '#ffffff' }}>
                                Ready to take attendance?
                            </Typography>
                            <Typography variant="body2" sx={{ color: 'rgba(255, 255, 255, 0.85)', mt: 0.75 }}>
                                Sign in as an administrator, faculty member, or student.
                            </Typography>
                        </Box>
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, flexShrink: 0 }}>
                            {!user && (
                                <Button
                                    component="a"
                                    href="#try-demo"
                                    variant="outlined"
                                    size="large"
                                    sx={{
                                        color: '#ffffff',
                                        bgcolor: 'transparent',
                                        borderColor: 'rgba(255, 255, 255, 0.7)',
                                        '&:hover': { borderColor: '#ffffff', bgcolor: 'rgba(255, 255, 255, 0.08)' },
                                    }}
                                >
                                    Try the live demo
                                </Button>
                            )}
                            <Button
                                component={RouterLink}
                                to={dashboardPath}
                                variant="contained"
                                size="large"
                                endIcon={<ArrowForward sx={{ fontSize: 18 }} />}
                                sx={{
                                    bgcolor: '#ffffff',
                                    color: '#1d4ed8',
                                    flexShrink: 0,
                                    '&:hover': { bgcolor: '#f4f4f5' },
                                }}
                            >
                                {ctaLabel}
                            </Button>
                        </Box>
                    </Box>
                </Container>
            </Box>

            {/* Footer */}
            <Box
                component="footer"
                sx={{
                    borderTop: '1px solid',
                    borderColor: 'divider',
                    backgroundColor: 'background.paper',
                    py: 3.5,
                }}
            >
                <Container maxWidth="lg">
                    <Box
                        sx={{
                            display: 'flex',
                            flexDirection: { xs: 'column', sm: 'row' },
                            justifyContent: 'space-between',
                            gap: 1,
                        }}
                    >
                        <Box>
                            <Typography variant="body2" color="text.secondary">
                                ClassGlance · Classroom face recognition attendance
                            </Typography>
                            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                                Built by {AUTHOR.name} · © {new Date().getFullYear()} · MIT License
                            </Typography>
                        </Box>
                        <Box
                            component="nav"
                            aria-label="Project links"
                            sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 2.5, rowGap: 1 }}
                        >
                            {[
                                { label: 'GitHub', aria: 'Source code on GitHub', href: REPO_URL },
                                { label: 'API docs', href: API_DOCS_URL },
                                { label: 'LinkedIn', href: AUTHOR.linkedin },
                                { label: 'Portfolio', href: AUTHOR.portfolio },
                            ].map((link) => (
                                <Typography
                                    key={link.label}
                                    component="a"
                                    href={link.href}
                                    {...EXTERNAL}
                                    aria-label={link.aria}
                                    variant="body2"
                                    sx={{
                                        color: 'text.secondary',
                                        textDecoration: 'underline',
                                        textUnderlineOffset: 3,
                                        '&:hover': { color: 'text.primary' },
                                    }}
                                >
                                    {link.label}
                                </Typography>
                            ))}
                        </Box>
                    </Box>
                </Container>
            </Box>
        </Box>
    );
};

export default Landing;
