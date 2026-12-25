import React from 'react';
import { Box, Typography } from '@mui/material';
import InboxIcon from '@mui/icons-material/Inbox';

const EmptyState = ({ icon: Icon = InboxIcon, title = 'No data found', description = '', action = null }) => {
    return (
        <Box
            sx={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                py: 6,
                px: 2,
                textAlign: 'center',
            }}
        >
            <Icon sx={{ fontSize: 36, color: 'text.disabled', mb: 1.5 }} />
            <Typography variant="h6" component="p" color="text.primary" sx={{ fontWeight: 500, mb: 0.5 }}>
                {title}
            </Typography>
            {description && (
                <Typography variant="body2" color="text.secondary" sx={{ mb: action ? 2.5 : 0, maxWidth: 380 }}>
                    {description}
                </Typography>
            )}
            {action}
        </Box>
    );
};

export default EmptyState;
