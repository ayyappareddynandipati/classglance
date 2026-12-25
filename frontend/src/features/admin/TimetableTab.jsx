import React, { useMemo, useState } from 'react';
import {
    Alert,
    Box,
    Button,
    MenuItem,
    Paper,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    TextField,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import UploadFile from '@mui/icons-material/UploadFile';
import api from '../../api/axios';
import EmptyState from '../../components/common/EmptyState';
import FilterSelect from '../../components/common/FilterSelect';
import RowAction from '../../components/common/RowAction';
import SearchField from '../../components/common/SearchField';
import SelectField from '../../components/common/SelectField';
import useFormSave from '../../hooks/useFormSave';
import { required } from '../../utils/formRules';
import { sectionOptions } from '../../utils/sectionOptions';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const DAY_OPTIONS = DAYS.map((day) => ({ value: day, label: day }));

const EMPTY_SLOT = {
    section_id: '',
    faculty_id: '',
    subject: '',
    day_of_week: 'Monday',
    start_time: '09:00',
    end_time: '10:00',
};
const RULES = {
    section_id: required('Choose a section'),
    subject: required('Subject is required'),
    start_time: required('Enter the start time'),
    end_time: (end, { start_time }) => {
        if (!end) return 'Enter the end time';
        return start_time && end <= start_time ? 'The end time must be after the start time' : '';
    },
};

const TimetableTab = ({
    sections,
    faculty,
    timetableSlots,
    onSlotCreated,
    handleDeleteTimetableSlot,
    onOpenImport,
}) => {
    const [newSlot, setNewSlot] = useState(EMPTY_SLOT);
    const { errors, saving, save, fieldProps, clearError } = useFormSave(RULES);

    const bind = (field) => ({
        size: 'small',
        value: newSlot[field],
        onChange: (e) => {
            setNewSlot({ ...newSlot, [field]: e.target.value });
            clearError(field, 'form', ...(field === 'start_time' ? ['end_time'] : []));
        },
        ...fieldProps(field),
    });

    const addSlot = () =>
        save(
            newSlot,
            async () => {
                await api.post('/timetable/', {
                    ...newSlot,
                    section_id: Number(newSlot.section_id),
                    faculty_id: newSlot.faculty_id ? Number(newSlot.faculty_id) : null,
                    subject: newSlot.subject.trim(),
                });
                setNewSlot({ ...newSlot, subject: '' });
                onSlotCreated();
            },
            'Failed to add the timetable slot',
        );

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
                (facultyFilter === 'any' ? !slot.faculty_id : Number(slot.faculty_id) === Number(facultyFilter));
            return matchesSearch && matchesSection && matchesDay && matchesFaculty;
        });
    }, [timetableSlots, searchQuery, sectionFilter, dayFilter, facultyFilter]);

    const hasActiveFilter = Boolean(searchQuery || sectionFilter || dayFilter || facultyFilter);

    return (
        <Paper elevation={1} sx={{ p: { xs: 2, md: 3 }, borderRadius: '12px' }}>
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 2 }}>
                <Button variant="outlined" startIcon={<UploadFile sx={{ fontSize: 18 }} />} onClick={onOpenImport}>
                    Import CSV / Excel
                </Button>
            </Box>
            {errors.form && (
                <Alert severity="error" sx={{ mb: 2 }}>
                    {errors.form}
                </Alert>
            )}
            <Box
                sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)', lg: 'repeat(6, 1fr)' },
                    gap: 1.5,
                    mb: 3,
                    alignItems: 'start',
                }}
            >
                <SelectField label="Section" required {...bind('section_id')}>
                    {sections.map((section) => (
                        <MenuItem key={section.id} value={section.id}>
                            {section.name}
                        </MenuItem>
                    ))}
                </SelectField>
                <SelectField label="Faculty" {...bind('faculty_id')}>
                    <MenuItem value="">Any Faculty</MenuItem>
                    {faculty.map((fac) => (
                        <MenuItem key={fac.id} value={fac.id}>
                            {fac.username}
                        </MenuItem>
                    ))}
                </SelectField>
                <TextField label="Subject" required {...bind('subject')} />
                <SelectField label="Day" required {...bind('day_of_week')}>
                    {DAYS.map((day) => (
                        <MenuItem key={day} value={day}>
                            {day}
                        </MenuItem>
                    ))}
                </SelectField>
                <Box sx={{ display: 'flex', gap: 1 }}>
                    <TextField
                        label="Start"
                        type="time"
                        required
                        slotProps={{ inputLabel: { shrink: true } }}
                        {...bind('start_time')}
                    />
                    <TextField
                        label="End"
                        type="time"
                        required
                        slotProps={{ inputLabel: { shrink: true } }}
                        {...bind('end_time')}
                    />
                </Box>
                <Button variant="contained" startIcon={<AddIcon />} onClick={addSlot} disabled={saving}>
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
                <SearchField
                    placeholder="Search subject"
                    sx={{ minWidth: 200 }}
                    value={searchQuery}
                    onChange={setSearchQuery}
                />
                <FilterSelect
                    label="Filter Section"
                    all="All Sections"
                    options={sectionOptions(sections)}
                    value={sectionFilter}
                    onChange={setSectionFilter}
                    minWidth={180}
                />
                <FilterSelect
                    label="Filter Day"
                    all="All Days"
                    options={DAY_OPTIONS}
                    value={dayFilter}
                    onChange={setDayFilter}
                    minWidth={140}
                />
                <FilterSelect
                    label="Filter Faculty"
                    all="All Faculty"
                    options={[
                        { value: 'any', label: 'Any Faculty' },
                        ...faculty.map((fac) => ({ value: fac.id, label: fac.full_name || fac.username })),
                    ]}
                    value={facultyFilter}
                    onChange={setFacultyFilter}
                    minWidth={160}
                />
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
                                        <RowAction
                                            title="Delete Slot"
                                            of={`${slot.subject}, ${slot.day_of_week} ${slot.start_time}, ${slot.section_name}`}
                                            icon={DeleteIcon}
                                            color="error"
                                            onClick={() => handleDeleteTimetableSlot(slot.id)}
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

export default TimetableTab;
