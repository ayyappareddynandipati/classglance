import React from 'react';
import { CircularProgress, Box } from '@mui/material';

const Loader = ({ size = 40, fullScreen = false }) => (
    <Box
        sx={{
            display: 'flex',
            justifyContent: 'center',
            ...(fullScreen
                ? { alignItems: 'center', minHeight: '100vh', backgroundColor: 'background.default' }
                : { py: 4 }),
        }}
    >
        <CircularProgress aria-label="Loading" size={size} thickness={4} />
    </Box>
);

export default Loader;
