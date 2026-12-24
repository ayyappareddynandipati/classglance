import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import './styles/global.css';
import App from './App.jsx';
import theme from './styles/theme.js';
import { prepareFonts } from './utils/fonts.js';

prepareFonts().then(() =>
    createRoot(document.getElementById('root')).render(
        <StrictMode>
            <ThemeProvider theme={theme}>
                <CssBaseline />
                <App />
            </ThemeProvider>
        </StrictMode>,
    ),
);
