import React from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Box, Button, Container, Typography } from '@mui/material';
import ArrowBack from '@mui/icons-material/ArrowBack';
import BrandMark from '../components/common/BrandMark';
import usePageTitle from '../hooks/usePageTitle';

// Every line here describes what the code does today. Change it together with the code.
const SECTIONS = [
    {
        title: 'What is stored about a face',
        items: [
            'For each enrolment photo, a list of 128 numbers made from the face, the name of the face model and the date.',
            'These numbers are linked to the student and used only to match faces in that student’s section. The app never shows them on any screen.',
            'When a student is recognised, the attendance record keeps the status, the time and the match score.',
        ],
    },
    {
        title: 'Photos are not kept',
        items: [
            'Enrolment photos and class pictures are sent to the server, turned into numbers and then dropped. They are not saved in the database.',
            'If the app is not sure about a face, a small picture of it is sent to the teacher’s screen for a Yes or No. It is not saved.',
            'With the optional liveness check on, very small grey copies of the faces stay in the server’s memory to compare one picture with the next. They are not saved either.',
        ],
    },
    {
        title: 'Consent comes first',
        items: [
            'Face data is sensitive. The college must explain its use and get each student’s clear consent before enrolling a face.',
            'ClassGlance does not ask for this consent or record it. The college has to do that itself.',
            'A student who says no does not need to be enrolled. The teacher can mark them present by hand.',
        ],
    },
    {
        title: 'How an admin deletes face data',
        items: [
            'Only the face data: open Students, click the camera icon next to the student, then “Clear Face Data”. All stored face numbers of that student are deleted at once.',
            'Everything: click the delete icon next to the student. This deletes the student, their login, face numbers, attendance and requests.',
            'The audit log keeps a line with the student’s name and roll number to show who deleted what. It holds no face data.',
        ],
    },
    {
        title: 'The live demo',
        items: [
            'The demo students are made-up people with AI-made faces.',
            'A photo you try in the demo is checked and then dropped. Nothing is saved.',
        ],
    },
];

const Privacy = () => {
    usePageTitle('Privacy');

    return (
        <Box sx={{ minHeight: '100vh', backgroundColor: 'background.default', color: 'text.primary' }}>
            <Box
                component="header"
                sx={{ backgroundColor: 'background.paper', borderBottom: '1px solid', borderColor: 'divider' }}
            >
                <Container
                    maxWidth="md"
                    sx={{ minHeight: 64, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
                >
                    <Box
                        component={RouterLink}
                        to="/"
                        sx={{
                            minHeight: 44,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 1.25,
                            color: 'inherit',
                            textDecoration: 'none',
                            fontWeight: 600,
                        }}
                    >
                        <BrandMark boxed />
                        ClassGlance
                    </Box>
                    <Button component={RouterLink} to="/" startIcon={<ArrowBack />} sx={{ minHeight: 44 }}>
                        Home
                    </Button>
                </Container>
            </Box>

            <Container component="main" id="main" tabIndex={-1} maxWidth="md" sx={{ py: { xs: 5, md: 8 } }}>
                <Typography variant="h1" sx={{ fontSize: { xs: '1.875rem', md: '2.5rem' }, fontWeight: 600 }}>
                    Privacy
                </Typography>
                <Typography variant="body1" color="text.secondary" sx={{ mt: 1.5, lineHeight: 1.6 }}>
                    How ClassGlance handles face data, in plain words.
                </Typography>

                {SECTIONS.map((section) => (
                    <Box component="section" key={section.title} sx={{ mt: 4.5 }}>
                        <Typography variant="h2" sx={{ fontSize: '1.25rem', fontWeight: 600 }}>
                            {section.title}
                        </Typography>
                        <Box component="ul" sx={{ mt: 1.25, mb: 0, pl: 2.5 }}>
                            {section.items.map((item) => (
                                <Typography component="li" variant="body1" key={item} sx={{ mb: 1, lineHeight: 1.6 }}>
                                    {item}
                                </Typography>
                            ))}
                        </Box>
                    </Box>
                ))}
            </Container>
        </Box>
    );
};

export default Privacy;
