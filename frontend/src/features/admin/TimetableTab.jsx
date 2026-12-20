import React, { useMemo, useState } from 'react';
import {
    Box,
    Button,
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
} from '@mui/material';
import { Add as AddIcon, Delete as DeleteIcon, Search as SearchIcon, UploadFile } from '@mui/icons-material';
import EmptyState from '../../components/common/EmptyState';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const TimetableTab = ({
    sections,
    faculty,
    timetableSlots,
    newSlot,
    setNewSlot,
    handleCreateTimetableSlot,
    handleDeleteTimetableSlot,
    onOpenImport,
}) => {
    const [searchQuery, setSearchQuery] = useState('');
    const [sectionFilter, setSectionFilter] = useState('');
    const [dayFilter, setDayFilter] = useState('');
    const [facultyFilter, setFacultyFilter] = useState('');

    const filteredSlots = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return timetableSlots.filter((slot) => {
            const matchesSearch =
                !q ||
                (slot.subject || '').toLowerCase().includes(q) ||
                (slot.section_name || '').toLowerCase().includes(q) ||
                (slot.faculty_username || '').toLowerCase().includes(q);
            const matchesSection = !sectionFilter || Number(slot.section_id) === Number(sectionFilter);
            const matchesDay = !dayFilter || slot.day_of_week === dayFilter;
            const matchesFaculty =
                !facultyFilter ||
                (facultyFilter === 'any'
                    ? !slot.faculty_id
                    : Number(slot.faculty_id) === Number(facultyFilter));
            return matchesSearch && matchesSection && matchesDay && matchesFaculty;
        });
    }, [timetableSlots, searchQuery, sectionFilter, dayFilter, facultyFilter]);

    const hasActiveFilter = Boolean(searchQuery || sectionFilter || dayFilter || facultyFilter);

    return (
        <Paper elevation={1} sx={{ p: 3, borderRadius: '12px' }}>
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 2 }}>
                <Button variant="outlined" startIcon={<UploadFile sx={{ fontSize: 18 }} />} onClick={onOpenImport}>
                    Import CSV / Excel
                </Button>
            </Box>
            <Box
                sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)', lg: 'repeat(6, 1fr)' },
                    gap: 1.5,
                    mb: 3,
                    alignItems: 'center',
                }}
            >
                <FormControl size="small">
                    <InputLabel>Section</InputLabel>
                    <Select
                        value={newSlot.section_id}
                        label="Section"
                        onChange={(e) => setNewSlot({ ...newSlot, section_id: e.target.value })}
                    >
                        {sections.map((section) => (
                            <MenuItem key={section.id} value={section.id}>
                                {section.name}
                            </MenuItem>
                        ))}
                    </Select>
                </FormControl>
                <FormControl size="small">
                    <InputLabel>Faculty</InputLabel>
                    <Select
                        value={newSlot.faculty_id}
                        label="Faculty"
                        onChange={(e) => setNewSlot({ ...newSlot, faculty_id: e.target.value })}
                    >
                        <MenuItem value="">Any Faculty</MenuItem>
                        {faculty.map((fac) => (
                            <MenuItem key={fac.id} value={fac.id}>
                                {fac.username}
                            </MenuItem>
                        ))}
                    </Select>
                </FormControl>
                <TextField
                    label="Subject"
                    size="small"
                    value={newSlot.subject}
                    onChange={(e) => setNewSlot({ ...newSlot, subject: e.target.value })}
                />
                <FormControl size="small">
                    <InputLabel>Day</InputLabel>
                    <Select
                        value={newSlot.day_of_week}
                        label="Day"
                        onChange={(e) => setNewSlot({ ...newSlot, day_of_week: e.target.value })}
                    >
                        {DAYS.map((day) => (
                            <MenuItem key={day} value={day}>
                                {day}
                            </MenuItem>
                        ))}
                    </Select>
                </FormControl>
                <Box sx={{ display: 'flex', gap: 1 }}>
                    <TextField
                        label="Start"
                        type="time"
                        size="small"
                        InputLabelProps={{ shrink: true }}
                        value={newSlot.start_time}
                        onChange={(e) => setNewSlot({ ...newSlot, start_time: e.target.value })}
                    />
                    <TextField
                        label="End"
                        type="time"
                        size="small"
                        InputLabelProps={{ shrink: true }}
                        value={newSlot.end_time}
                        onChange={(e) => setNewSlot({ ...newSlot, end_time: e.target.value })}
                    />
                </Box>
                <Button variant="contained" startIcon={<AddIcon />} onClick={handleCreateTimetableSlot}>
                    Add Slot
                </Button>
            </Box>

            <Box
                sx={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 1.5,
                    mb: 3,
                    alignItems: 'center',
                }}
            >
                <TextField
                    placeholder="Search subject"
                    size="small"
                    sx={{ minWidth: 200 }}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    InputProps={{
                        startAdornment: (
                            <InputAdornment position="start">
                                <SearchIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
                            </InputAdornment>
                        ),
                    }}
                />
                <FormControl size="small" sx={{ minWidth: 180 }}>
                    <InputLabel shrink>Filter Section</InputLabel>
                    <Select
                        displayEmpty
                        notched
                        value={sectionFilter}
                        label="Filter Section"
                        onChange={(e) => setSectionFilter(e.target.value)}
                    >
                        <MenuItem value="">All Sections</MenuItem>
                        {sections.map((section) => (
                            <MenuItem key={section.id} value={section.id}>
                                {section.name}
                            </MenuItem>
                        ))}
                    </Select>
                </FormControl>
                <FormControl size="small" sx={{ minWidth: 140 }}>
                    <InputLabel shrink>Filter Day</InputLabel>
                    <Select
                        displayEmpty
                        notched
                        value={dayFilter}
                        label="Filter Day"
                        onChange={(e) => setDayFilter(e.target.value)}
                    >
                        <MenuItem value="">All Days</MenuItem>
                        {DAYS.map((day) => (
                            <MenuItem key={day} value={day}>
                                {day}
                            </MenuItem>
                        ))}
                    </Select>
                </FormControl>
                <FormControl size="small" sx={{ minWidth: 160 }}>
                    <InputLabel shrink>Filter Faculty</InputLabel>
                    <Select
                        displayEmpty
                        notched
                        value={facultyFilter}
                        label="Filter Faculty"
                        onChange={(e) => setFacultyFilter(e.target.value)}
                    >
                        <MenuItem value="">All Faculty</MenuItem>
                        <MenuItem value="any">Any Faculty</MenuItem>
                        {faculty.map((fac) => (
                            <MenuItem key={fac.id} value={fac.id}>
                                {fac.full_name || fac.username}
                            </MenuItem>
                        ))}
                    </Select>
                </FormControl>
                {hasActiveFilter && (
                    <Button
                        size="small"
                        variant="outlined"
                        onClick={() => {
                            setSearchQuery('');
                            setSectionFilter('');
                            setDayFilter('');
                            setFacultyFilter('');
                        }}
                    >
                        Reset
                    </Button>
                )}
            </Box>

            {filteredSlots.length === 0 ? (
                <EmptyState
                    title="No timetable slots"
                    description={
                        hasActiveFilter
                            ? 'No timetable slots match the selected filters.'
                            : 'Schedule recurring weekly classes so faculty can start sessions in one click.'
                    }
                />
            ) : (
                <TableContainer>
                    <Table>
                        <TableHead>
                            <TableRow>
                                <TableCell>Day</TableCell>
                                <TableCell>Time</TableCell>
                                <TableCell>Section</TableCell>
                                <TableCell>Subject</TableCell>
                                <TableCell>Faculty</TableCell>
                                <TableCell align="right">Actions</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {filteredSlots.map((slot) => (
                                <TableRow key={slot.id} hover>
                                    <TableCell>{slot.day_of_week}</TableCell>
                                    <TableCell sx={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                                        {slot.start_time} – {slot.end_time}
                                    </TableCell>
                                    <TableCell>{slot.section_name}</TableCell>
                                    <TableCell>{slot.subject}</TableCell>
                                    <TableCell>{slot.faculty_username || 'Any'}</TableCell>
                                    <TableCell align="right">
                                        <IconButton
                                            size="small"
                                            color="error"
                                            onClick={() => handleDeleteTimetableSlot(slot.id)}
                                        >
                                            <DeleteIcon fontSize="small" />
                                        </IconButton>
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

export default TimetableTab;
