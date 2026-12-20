import React, { useMemo, useState } from 'react';
import {
    Box,
    Button,
    Chip,
    FormControl,
    IconButton,
    InputAdornment,
    InputLabel,
    MenuItem,
    Paper,
    Select,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    TextField,
    Tooltip,
} from '@mui/material';
import { Download, Search as SearchIcon, Visibility } from '@mui/icons-material';
import EmptyState from '../../components/common/EmptyState';

const PastSessionsTab = ({
    sections,
    pastSessions,
    historyFilters,
    setHistoryFilters,
    fetchPastSessions,
    openHistorySessionLogs,
    downloadReport,
}) => {
    const [subjectFilter, setSubjectFilter] = useState('');

    const filteredSessions = useMemo(() => {
        const q = subjectFilter.trim().toLowerCase();
        if (!q) return pastSessions;
        return pastSessions.filter((item) => (item.subject || '').toLowerCase().includes(q));
    }, [pastSessions, subjectFilter]);

    return (
        <Paper sx={{ p: 3, borderRadius: 3 }}>
            <Box
                sx={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 1.5,
                    mb: 3,
                    alignItems: 'center',
                }}
            >
                <FormControl size="small" sx={{ minWidth: 200 }}>
                    <InputLabel shrink>Section</InputLabel>
                    <Select
                        displayEmpty
                        notched
                        value={historyFilters.section_id}
                        label="Section"
                        onChange={(e) => setHistoryFilters({ ...historyFilters, section_id: e.target.value })}
                    >
                        <MenuItem value="">All Sections</MenuItem>
                        {sections.map((section) => (
                            <MenuItem key={section.id} value={section.id}>
                                {section.name}
                            </MenuItem>
                        ))}
                    </Select>
                </FormControl>
                <TextField
                    placeholder="Filter subject"
                    size="small"
                    sx={{ minWidth: 180 }}
                    value={subjectFilter}
                    onChange={(e) => setSubjectFilter(e.target.value)}
                    InputProps={{
                        startAdornment: (
                            <InputAdornment position="start">
                                <SearchIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
                            </InputAdornment>
                        ),
                    }}
                />
                <TextField
                    label="Start Date"
                    type="date"
                    size="small"
                    InputLabelProps={{ shrink: true }}
                    value={historyFilters.start_date}
                    onChange={(e) => setHistoryFilters({ ...historyFilters, start_date: e.target.value })}
                />
                <TextField
                    label="End Date"
                    type="date"
                    size="small"
                    InputLabelProps={{ shrink: true }}
                    value={historyFilters.end_date}
                    onChange={(e) => setHistoryFilters({ ...historyFilters, end_date: e.target.value })}
                />
                <Button variant="contained" onClick={() => fetchPastSessions(historyFilters)}>
                    Apply
                </Button>
                <Button
                    variant="outlined"
                    onClick={() => {
                        const cleared = { section_id: '', start_date: '', end_date: '' };
                        setSubjectFilter('');
                        setHistoryFilters(cleared);
                        fetchPastSessions(cleared);
                    }}
                >
                    Clear
                </Button>
            </Box>

            {filteredSessions.length === 0 ? (
                <EmptyState
                    title="No past sessions found"
                    description="Run an attendance session or adjust your filters."
                />
            ) : (
                <TableContainer>
                    <Table>
                        <TableHead>
                            <TableRow>
                                <TableCell sx={{ fontWeight: 600 }}>Session</TableCell>
                                <TableCell sx={{ fontWeight: 600 }}>Section</TableCell>
                                <TableCell sx={{ fontWeight: 600 }}>Subject</TableCell>
                                <TableCell sx={{ fontWeight: 600 }}>Started At</TableCell>
                                <TableCell sx={{ fontWeight: 600 }}>Present</TableCell>
                                <TableCell align="right" sx={{ fontWeight: 600 }}>
                                    Actions
                                </TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {filteredSessions.map((sessionItem) => (
                                <TableRow key={`${sessionItem.session_id}-${sessionItem.section_id}`} hover>
                                    <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.85rem' }}>
                                        {sessionItem.session_id}
                                    </TableCell>
                                    <TableCell>{sessionItem.section_name}</TableCell>
                                    <TableCell>{sessionItem.subject || '—'}</TableCell>
                                    <TableCell>
                                        {sessionItem.started_at
                                            ? new Date(sessionItem.started_at).toLocaleString()
                                            : 'N/A'}
                                    </TableCell>
                                    <TableCell>
                                        <Chip
                                            label={`${sessionItem.present_count} / ${sessionItem.total_students}`}
                                            size="small"
                                            color="success"
                                            variant="outlined"
                                        />
                                    </TableCell>
                                    <TableCell align="right">
                                        <Tooltip title="View Logs">
                                            <IconButton
                                                size="small"
                                                color="primary"
                                                onClick={() => openHistorySessionLogs(sessionItem)}
                                            >
                                                <Visibility />
                                            </IconButton>
                                        </Tooltip>
                                        <Tooltip title="Download CSV">
                                            <IconButton
                                                size="small"
                                                onClick={() => downloadReport('csv', sessionItem.session_id)}
                                            >
                                                <Download />
                                            </IconButton>
                                        </Tooltip>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            )}
        </Paper>
    );
};

export default PastSessionsTab;
