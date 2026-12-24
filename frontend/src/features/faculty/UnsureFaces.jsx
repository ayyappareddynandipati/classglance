import React, { useState } from 'react';
import { Box, Button, Paper, Typography } from '@mui/material';

// Faces that scored just under the match limit. Nobody is marked until the teacher says yes.
const UnsureFaces = ({ suggestions, onYes, onNo }) => {
    const [savingId, setSavingId] = useState(null);

    if (suggestions.length === 0) return null;

    const confirm = async (student) => {
        setSavingId(student.id);
        await onYes(student);
        setSavingId(null);
    };

    return (
        <Paper
            component="section"
            aria-label="Faces to check"
            variant="outlined"
            sx={{ p: 2, mb: 2, borderColor: 'warning.main' }}
        >
            <Typography variant="subtitle2">Please check</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                The app is not sure about these faces. Nobody is marked until you choose Yes.
            </Typography>
            <Box sx={{ maxHeight: 320, overflow: 'auto' }}>
                {suggestions.map(({ student, photo }) => (
                    <Box
                        key={student.id}
                        sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1.5, py: 1 }}
                    >
                        {photo && (
                            <Box
                                component="img"
                                src={photo}
                                alt={`Face to check for ${student.name}`}
                                sx={{ width: 64, height: 64, objectFit: 'cover', borderRadius: '8px' }}
                            />
                        )}
                        <Box sx={{ flex: 1, minWidth: 110 }}>
                            <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                Is this {student.name}?
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                                {student.roll_number}
                            </Typography>
                        </Box>
                        <Box sx={{ display: 'flex', gap: 1 }}>
                            <Button
                                size="small"
                                variant="contained"
                                aria-label={`Yes, this is ${student.name}`}
                                disabled={savingId !== null}
                                onClick={() => confirm(student)}
                            >
                                Yes
                            </Button>
                            <Button
                                size="small"
                                variant="outlined"
                                aria-label={`No, this is not ${student.name}`}
                                disabled={savingId !== null}
                                onClick={() => onNo(student)}
                            >
                                No
                            </Button>
                        </Box>
                    </Box>
                ))}
            </Box>
        </Paper>
    );
};

export default UnsureFaces;
