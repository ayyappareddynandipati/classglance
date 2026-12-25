import React from 'react';
import {
    Box,
    Chip,
    Paper,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Typography,
} from '@mui/material';

const SubjectSummaryCard = ({ subjectSummary }) => {
    if (!subjectSummary.length) return null;

    const totalAttended = subjectSummary.reduce((sum, row) => sum + (row.attended_count || 0), 0);
    const totalSessions = subjectSummary.reduce((sum, row) => sum + (row.total_sessions || 0), 0);
    const totalPercentage = totalSessions > 0 ? (totalAttended / totalSessions) * 100 : 0;

    return (
        <Paper elevation={1} sx={{ borderRadius: '12px', overflow: 'hidden', mb: 3 }}>
            <Box sx={{ p: 3, borderBottom: '1px solid', borderColor: 'divider' }}>
                <Typography variant="h6" component="h2" sx={{ fontWeight: 500 }}>
                    Attendance by Subject
                </Typography>
            </Box>
            <TableContainer>
                <Table size="small" sx={{ '& th, & td': { px: { xs: 1, sm: 2 } } }}>
                    <TableHead>
                        <TableRow>
                            <TableCell>Subject</TableCell>
                            <TableCell>Attended</TableCell>
                            <TableCell>Rate</TableCell>
                            <TableCell>Status</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {subjectSummary.map((row) => (
                            <TableRow key={row.subject} hover>
                                <TableCell sx={{ fontWeight: 500 }}>{row.subject}</TableCell>
                                <TableCell sx={{ fontVariantNumeric: 'tabular-nums' }}>
                                    {row.attended_count} / {row.total_sessions}
                                </TableCell>
                                <TableCell
                                    sx={{
                                        fontWeight: 500,
                                        fontVariantNumeric: 'tabular-nums',
                                        color: row.attendance_percentage >= 75 ? 'success.main' : 'warning.main',
                                    }}
                                >
                                    {row.attendance_percentage.toFixed(1)}%
                                </TableCell>
                                <TableCell>
                                    <Chip
                                        size="small"
                                        variant="outlined"
                                        color={row.attendance_percentage >= 75 ? 'success' : 'warning'}
                                        label={row.attendance_percentage >= 75 ? 'On Track' : 'Below 75%'}
                                    />
                                </TableCell>
                            </TableRow>
                        ))}
                        <TableRow
                            sx={{
                                backgroundColor: 'action.hover',
                                '& td': { borderTop: '2px solid', borderColor: 'divider', fontWeight: 600 },
                            }}
                        >
                            <TableCell>Total</TableCell>
                            <TableCell sx={{ fontVariantNumeric: 'tabular-nums' }}>
                                {totalAttended} / {totalSessions}
                            </TableCell>
                            <TableCell
                                sx={{
                                    fontVariantNumeric: 'tabular-nums',
                                    color: totalPercentage >= 75 ? 'success.main' : 'warning.main',
                                }}
                            >
                                {totalPercentage.toFixed(1)}%
                            </TableCell>
                            <TableCell>
                                <Chip
                                    size="small"
                                    variant="outlined"
                                    color={totalPercentage >= 75 ? 'success' : 'warning'}
                                    label={totalPercentage >= 75 ? 'On Track' : 'Below 75%'}
                                />
                            </TableCell>
                        </TableRow>
                    </TableBody>
                </Table>
            </TableContainer>
        </Paper>
    );
};

export default SubjectSummaryCard;
