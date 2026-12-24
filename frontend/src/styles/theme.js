import { createTheme } from '@mui/material/styles';

const HAIRLINE = 'rgba(23, 23, 23, 0.08)';
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

const theme = createTheme({
    palette: {
        primary: {
            main: '#1d4ed8',
            dark: '#1e40af',
            light: '#2563eb',
            contrastText: '#ffffff',
        },
        secondary: {
            main: '#171717',
            dark: '#0a0a0a',
            light: '#404040',
            contrastText: '#ffffff',
        },
        error: {
            main: '#b91c1c',
            dark: '#991b1b',
            light: '#dc2626',
            contrastText: '#ffffff',
        },
        warning: {
            main: '#b45309',
            dark: '#92400e',
            light: '#d97706',
            contrastText: '#ffffff',
        },
        info: {
            main: '#1d4ed8',
            dark: '#1e40af',
            light: '#3b82f6',
            contrastText: '#ffffff',
        },
        success: {
            main: '#15803d',
            dark: '#166534',
            light: '#16a34a',
            contrastText: '#ffffff',
        },
        background: {
            default: '#fafafa',
            paper: '#ffffff',
        },
        text: {
            primary: '#171717',
            secondary: '#525252',
            disabled: '#666666',
        },
        divider: HAIRLINE,
    },
    typography: {
        fontFamily: 'var(--font-sans)',
        h1: {
            fontSize: '2.25rem',
            fontWeight: 500,
            lineHeight: 1.15,
            letterSpacing: '-0.02em',
        },
        h2: {
            fontSize: '1.75rem',
            fontWeight: 500,
            lineHeight: 1.2,
            letterSpacing: '-0.015em',
        },
        h3: {
            fontSize: '1.375rem',
            fontWeight: 500,
            lineHeight: 1.3,
        },
        h4: {
            fontSize: '1.25rem',
            fontWeight: 500,
            lineHeight: 1.35,
        },
        h5: {
            fontSize: '1.0625rem',
            fontWeight: 500,
            lineHeight: 1.4,
        },
        h6: {
            fontSize: '0.9375rem',
            fontWeight: 500,
            lineHeight: 1.45,
        },
        body1: {
            fontSize: '0.9375rem',
            lineHeight: 1.5,
        },
        body2: {
            fontSize: '0.875rem',
            lineHeight: 1.45,
        },
        caption: {
            fontSize: '0.75rem',
            lineHeight: 1.35,
            letterSpacing: '0.01em',
        },
        button: {
            textTransform: 'none',
            fontWeight: 500,
        },
    },
    shape: {
        borderRadius: 8,
    },
    shadows: [
        'none',
        '0 1px 2px rgba(0,0,0,0.05)',
        '0 2px 6px rgba(0,0,0,0.05)',
        '0 8px 24px rgba(0,0,0,0.06)',
        ...Array(21).fill('0 8px 24px rgba(0,0,0,0.06)'),
    ],
    components: {
        MuiButton: {
            styleOverrides: {
                root: {
                    borderRadius: 8,
                    padding: '8px 16px',
                    fontSize: '0.875rem',
                    fontWeight: 500,
                    boxShadow: 'none',
                    transition: `background-color 150ms ${EASE}, border-color 150ms ${EASE}, color 150ms ${EASE}, transform 150ms ${EASE}`,
                    '&:hover': {
                        boxShadow: 'none',
                    },
                    '&:active': {
                        transform: 'scale(0.98)',
                    },
                },
                outlined: {
                    borderColor: HAIRLINE,
                    color: '#171717',
                    backgroundColor: '#ffffff',
                    '&:hover': {
                        borderColor: 'rgba(23, 23, 23, 0.2)',
                        backgroundColor: '#f4f4f5',
                    },
                },
                sizeLarge: {
                    height: 44,
                    padding: '10px 20px',
                    fontSize: '0.9375rem',
                },
                sizeSmall: {
                    minHeight: 32,
                    padding: '4px 12px',
                    fontSize: '0.8125rem',
                },
            },
        },
        MuiTextField: {
            styleOverrides: {
                root: {
                    '& .MuiOutlinedInput-root': {
                        borderRadius: 8,
                        backgroundColor: '#ffffff',
                        transition: `border-color 150ms ${EASE}, background-color 150ms ${EASE}`,
                        // Same strength as MUI's dropdowns, so text boxes and dropdowns match.
                        '& fieldset': {
                            borderColor: 'rgba(23, 23, 23, 0.23)',
                        },
                        '&:hover fieldset': {
                            borderColor: 'rgba(23, 23, 23, 0.5)',
                        },
                        '&.Mui-focused fieldset': {
                            borderColor: '#1d4ed8',
                            borderWidth: '1.5px',
                        },
                    },
                },
            },
        },
        MuiSwitch: {
            styleOverrides: {
                switchBase: {
                    // The off knob is white on a white card: outline it so it can be seen.
                    '&:not(.Mui-checked) .MuiSwitch-thumb': {
                        boxShadow: '0 0 0 1px rgba(23, 23, 23, 0.45)',
                    },
                },
            },
        },
        MuiPaper: {
            styleOverrides: {
                root: {
                    borderRadius: 12,
                    backgroundImage: 'none',
                },
                elevation1: {
                    boxShadow: 'none',
                    border: `1px solid ${HAIRLINE}`,
                },
            },
        },
        MuiCard: {
            styleOverrides: {
                root: {
                    borderRadius: 12,
                    boxShadow: 'none',
                    border: `1px solid ${HAIRLINE}`,
                    backgroundColor: '#ffffff',
                },
            },
        },
        // Menus, dropdowns and dialogs must not hide the page scroll bar: the page would jump sideways.
        // MuiPopover (menus, dropdowns) has its own default, so it needs the setting too.
        MuiModal: {
            defaultProps: { disableScrollLock: true },
        },
        MuiPopover: {
            defaultProps: { disableScrollLock: true },
            styleOverrides: {
                paper: { overscrollBehavior: 'contain' },
            },
        },
        MuiDialogContent: {
            styleOverrides: {
                root: { overscrollBehavior: 'contain' },
            },
        },
        MuiDialog: {
            defaultProps: { disableScrollLock: true },
            styleOverrides: {
                paper: {
                    borderRadius: 16,
                    border: `1px solid ${HAIRLINE}`,
                    boxShadow: '0 8px 24px rgba(0,0,0,0.06)',
                },
            },
        },
        MuiTableCell: {
            styleOverrides: {
                head: {
                    fontWeight: 500,
                    fontSize: '0.75rem',
                    color: '#525252',
                    backgroundColor: '#fafafa',
                    borderBottom: `1px solid ${HAIRLINE}`,
                },
                body: {
                    borderBottom: `1px solid ${HAIRLINE}`,
                    fontSize: '0.875rem',
                },
            },
        },
        MuiChip: {
            styleOverrides: {
                root: {
                    borderRadius: 6,
                    fontWeight: 500,
                    fontSize: '0.75rem',
                },
            },
        },
        MuiTab: {
            styleOverrides: {
                root: {
                    textTransform: 'none',
                    fontWeight: 500,
                    fontSize: '0.875rem',
                    minHeight: 48,
                },
            },
        },
    },
});

export default theme;
