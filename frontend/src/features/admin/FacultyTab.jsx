import { useMemo } from 'react';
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
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import Groups from '@mui/icons-material/Groups';
import LockReset from '@mui/icons-material/LockReset';
import School from '@mui/icons-material/School';
import UploadFile from '@mui/icons-material/UploadFile';
import api from '../../api/axios';
import EmptyState from '../../components/common/EmptyState';
import FilterSelect from '../../components/common/FilterSelect';
import RowAction from '../../components/common/RowAction';
import SearchField from '../../components/common/SearchField';
import { useFeedback } from '../../context/FeedbackContext';
import useDialog from '../../hooks/useDialog';
import { sectionOptions } from '../../utils/sectionOptions';
import AddFacultyDialog from './AddFacultyDialog';
import AssignSectionsDialog from './AssignSectionsDialog';
import ListToolbar from './ListToolbar';
import ResetPasswordDialog from './ResetPasswordDialog';
import { NO_FACULTY_FILTERS, filterFaculty } from './filters';

const FacultyTab = ({ faculty, takenUsernames, sections, filters, setFilters, onChanged, onOpenImport }) => {
    const { confirm, notify, notifyError } = useFeedback();
    const add = useDialog();
    const assign = useDialog();
    const reset = useDialog();
    const shown = useMemo(() => filterFaculty(faculty, filters), [faculty, filters]);
    const setFilter = (name) => (value) => setFilters({ ...filters, [name]: value });

    const handleDelete = async (teacher) => {
        const agreed = await confirm({
            title: `Delete ${teacher.full_name || teacher.username}?`,
            text: 'Are you sure you want to delete this faculty member?',
            action: 'Delete faculty',
        });
        if (!agreed) return;
        try {
            await api.delete(`/users/${teacher.id}`);
            notify('Faculty deleted successfully');
            onChanged();
        } catch (error) {
            notifyError(error, 'Failed to delete faculty');
        }
    };

    return (
        <Paper elevation={1} sx={{ p: { xs: 2, md: 3 }, borderRadius: '12px' }}>
            <ListToolbar
                actions={
                    <>
                        <Button
                            variant="outlined"
                            startIcon={<UploadFile sx={{ fontSize: 18 }} />}
                            onClick={onOpenImport}
                        >
                            Import CSV / Excel
                        </Button>
                        <Button
                            variant="contained"
                            startIcon={<AddIcon sx={{ fontSize: 18 }} />}
                            onClick={() => add.show()}
                        >
                            Add Faculty
                        </Button>
                    </>
                }
            >
                <SearchField
                    placeholder="Search faculty"
                    value={filters.search}
                    onChange={setFilter('search')}
                    sx={{ width: 240 }}
                />
                <FilterSelect
                    label="Assigned Section"
                    all="All Sections"
                    options={[{ value: 'none', label: 'No sections assigned' }, ...sectionOptions(sections)]}
                    value={filters.sectionId}
                    onChange={setFilter('sectionId')}
                    minWidth={200}
                />
                <Button size="small" variant="outlined" onClick={() => setFilters(NO_FACULTY_FILTERS)}>
                    Reset
                </Button>
            </ListToolbar>

            {shown.length === 0 ? (
                <EmptyState
                    icon={Groups}
                    title="No faculty found"
                    description="Add faculty members to the system"
                    action={
                        <Button variant="contained" startIcon={<AddIcon />} onClick={() => add.show()}>
                            Add Faculty
                        </Button>
                    }
                />
            ) : (
                <TableContainer>
                    <Table>
                        <TableHead>
                            <TableRow>
                                <TableCell sx={{ fontWeight: 600 }}>Name</TableCell>
                                <TableCell sx={{ fontWeight: 600 }}>Username</TableCell>
                                <TableCell sx={{ fontWeight: 600 }}>Role</TableCell>
                                <TableCell sx={{ fontWeight: 600 }}>Assigned Sections</TableCell>
                                <TableCell align="right" sx={{ fontWeight: 600 }}>
                                    Actions
                                </TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {shown.map((teacher) => (
                                <TableRow key={teacher.id} hover>
                                    <TableCell>{teacher.full_name || '—'}</TableCell>
                                    <TableCell>{teacher.username}</TableCell>
                                    <TableCell>
                                        <Chip label="Faculty" size="small" color="primary" />
                                    </TableCell>
                                    <TableCell>
                                        {teacher.section_ids?.length > 0 ? (
                                            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                                                {teacher.section_ids.map((id) => (
                                                    <Chip
                                                        key={id}
                                                        size="small"
                                                        variant="outlined"
                                                        label={
                                                            sections.find((s) => s.id === id)?.name || `Section ${id}`
                                                        }
                                                    />
                                                ))}
                                            </Box>
                                        ) : (
                                            <Chip label="No sections" size="small" color="warning" variant="outlined" />
                                        )}
                                    </TableCell>
                                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                                        <RowAction
                                            title="Assign Sections"
                                            of={teacher.username}
                                            icon={School}
                                            color="primary"
                                            onClick={() => assign.show(teacher)}
                                        />
                                        <RowAction
                                            title="Reset Password"
                                            of={teacher.username}
                                            icon={LockReset}
                                            color="warning"
                                            onClick={() => reset.show({ userId: teacher.id, label: teacher.username })}
                                        />
                                        <RowAction
                                            title="Delete"
                                            of={teacher.username}
                                            icon={DeleteIcon}
                                            color="error"
                                            onClick={() => handleDelete(teacher)}
                                        />
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            )}

            <AddFacultyDialog
                open={add.open}
                onClose={add.hide}
                sections={sections}
                takenUsernames={takenUsernames}
                onCreated={onChanged}
            />
            <AssignSectionsDialog
                key={`assign-${assign.count}`}
                open={assign.open}
                teacher={assign.value}
                sections={sections}
                onClose={assign.hide}
                onChanged={onChanged}
            />
            <ResetPasswordDialog target={reset.open ? reset.value : null} onClose={reset.hide} />
        </Paper>
    );
};

export default FacultyTab;
