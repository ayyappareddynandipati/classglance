import React, { useMemo, useState } from 'react';
import {
    Box,
    Button,
    Chip,
    Paper,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
} from '@mui/material';
import Download from '@mui/icons-material/Download';
import Visibility from '@mui/icons-material/Visibility';
import DateRangeFields from '../../components/common/DateRangeFields';
import EmptyState from '../../components/common/EmptyState';
import FilterSelect from '../../components/common/FilterSelect';
import RowAction from '../../components/common/RowAction';
import SearchField from '../../components/common/SearchField';
import { formatDateTime, formatSession } from '../../utils/formatDateTime';
import { sectionOptions } from '../../utils/sectionOptions';

/** For the button names: "IT-A, 19/12/2026, 02:30 pm". */
const nameOf = (item) => `${item.section_name}, ${formatSession(item.session_id)}`;

const PastSessionsTab = ({
    sections,
    pastSessions,
    historyFilters,
    setHistoryFilters,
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
        <Paper sx={{ p: { xs: 2, md: 3 }, borderRadius: '12px' }}>
            <Box
                sx={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 1.5,
                    mb: 3,
                    alignItems: 'center',
                }}
            >
                <FilterSelect
                    label="Section"
                    all="All Sections"
                    options={sectionOptions(sections)}
                    value={historyFilters.section_id}
                    onChange={(section_id) => setHistoryFilters({ ...historyFilters, section_id })}
                    minWidth={200}
                />
                <SearchField
                    placeholder="Filter subject"
                    sx={{ minWidth: 180 }}
                    value={subjectFilter}
                    onChange={setSubjectFilter}
                />
                <DateRangeFields filters={historyFilters} onChange={setHistoryFilters} />
                <Button
                    variant="outlined"
                    onClick={() => {
                        setSubjectFilter('');
                        setHistoryFilters({ section_id: '', start_date: '', end_date: '' });
                    }}
                >
                    Reset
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
                                    <TableCell sx={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '0.8125rem' }}>
                                        {formatSession(sessionItem.session_id)}
                                    </TableCell>
                                    <TableCell>{sessionItem.section_name}</TableCell>
                                    <TableCell>{sessionItem.subject || '—'}</TableCell>
                                    <TableCell>{formatDateTime(sessionItem.started_at)}</TableCell>
                                    <TableCell>
                                        <Chip
                                            label={`${sessionItem.present_count} / ${sessionItem.total_students}`}
                                            size="small"
                                            color="success"
                                            variant="outlined"
                                        />
                                    </TableCell>
                                    <TableCell align="right">
                                        <RowAction
                                            title="View Logs"
                                            of={nameOf(sessionItem)}
                                            icon={Visibility}
                                            color="primary"
                                            onClick={() => openHistorySessionLogs(sessionItem)}
                                        />
                                        <RowAction
                                            title="Download CSV"
                                            of={nameOf(sessionItem)}
                                            icon={Download}
                                            onClick={() => downloadReport('csv', sessionItem.session_id)}
                                        />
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
