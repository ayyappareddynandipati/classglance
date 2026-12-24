import React from 'react';
import { Box, Container, Typography } from '@mui/material';

const PageHeader = ({ title, subtitle, action }) => {
    return (
        <Box
            sx={{
                backgroundColor: 'background.paper',
                borderBottom: '1px solid',
                borderColor: 'divider',
                py: 3,
            }}
        >
            <Container maxWidth="xl">
                <Box
                    sx={{
                        display: 'flex',
                        flexDirection: { xs: 'column', sm: 'row' },
                        justifyContent: 'space-between',
                        alignItems: { xs: 'flex-start', sm: 'center' },
                        gap: 2,
                    }}
                >
                    <Box>
                        <Typography
                            variant="h2"
                            component="h1"
                            sx={{ fontWeight: 500, color: 'text.primary', mb: 0.5 }}
                        >
                            {title}
                        </Typography>
                        {subtitle && (
                            <Typography variant="body2" color="text.secondary">
                                {subtitle}
                            </Typography>
                        )}
                    </Box>
                    {action && <Box>{action}</Box>}
                </Box>
            </Container>
        </Box>
    );
};

export default PageHeader;
