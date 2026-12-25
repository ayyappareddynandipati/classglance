import { useMemo } from 'react';
import { Button, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CameraAltIcon from '@mui/icons-material/CameraAlt';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import FolderZip from '@mui/icons-material/FolderZip';
import LockReset from '@mui/icons-material/LockReset';
import UploadFile from '@mui/icons-material/UploadFile';
import EmptyState from '../../components/common/EmptyState';
import FilterSelect from '../../components/common/FilterSelect';
import RowAction from '../../components/common/RowAction';
import SearchField from '../../components/common/SearchField';
import { useFeedback } from '../../context/FeedbackContext';
import useDialog from '../../hooks/useDialog';
import { sectionOptions } from '../../utils/sectionOptions';
import EnrolledChip from './EnrolledChip';
import EnrollFaceDialog from './EnrollFaceDialog';
import ListToolbar from './ListToolbar';
import ResetPasswordDialog from './ResetPasswordDialog';
import StudentCredentialsDialog from './StudentCredentialsDialog';
import StudentFormDialog from './StudentFormDialog';
import ZipEnrollDialog from './ZipEnrollDialog';
import { NO_STUDENT_FILTERS, filterStudents } from './filters';

const STATUSES = [
    { value: 'enrolled', label: 'Enrolled' },
    { value: 'pending', label: 'Pending' },
];

const StudentsTab = ({ students, sections, filters, setFilters, onChanged, onDelete, onOpenImport }) => {
    const { notify } = useFeedback();
    const form = useDialog(); // opened for {} = add, or for the student to edit
    const credentials = useDialog();
    const enroll = useDialog();
    const zip = useDialog();
    const reset = useDialog();
    const shown = useMemo(() => filterStudents(students, filters), [students, filters]);
    const setFilter = (name) => (value) => setFilters({ ...filters, [name]: value });

    const handleSaved = (saved, isNew) => {
        form.hide();
        if (isNew) credentials.show(saved);
        else notify('Student updated successfully');
        onChanged();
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
                            variant="outlined"
                            startIcon={<FolderZip sx={{ fontSize: 18 }} />}
                            onClick={() => zip.show()}
                        >
                            Bulk Face ZIP
                        </Button>
                        <Button
                            variant="contained"
                            startIcon={<AddIcon sx={{ fontSize: 18 }} />}
                            onClick={() => form.show({})}
                        >
                            Add Student
                        </Button>
                    </>
                }
            >
                <SearchField
                    placeholder="Search students"
                    value={filters.search}
                    onChange={setFilter('search')}
                    sx={{ width: 240 }}
                />
                <FilterSelect
                    label="Section"
                    all="All Sections"
                    options={sectionOptions(sections)}
                    value={filters.sectionId}
                    onChange={setFilter('sectionId')}
                    minWidth={180}
                />
                <FilterSelect
                    label="Face Status"
                    all="All Statuses"
                    options={STATUSES}
                    value={filters.status}
                    onChange={setFilter('status')}
                />
                <Button size="small" variant="outlined" onClick={() => setFilters(NO_STUDENT_FILTERS)}>
                    Reset
                </Button>
            </ListToolbar>

            {shown.length === 0 ? (
                <EmptyState
                    title="No students found"
                    description="Get started by adding your first student"
                    action={
                        <Button variant="contained" startIcon={<AddIcon />} onClick={() => form.show({})}>
                            Add Student
                        </Button>
                    }
                />
            ) : (
                <TableContainer>
                    <Table>
                        <TableHead>
                            <TableRow>
                                <TableCell sx={{ fontWeight: 600 }}>Name</TableCell>
                                <TableCell sx={{ fontWeight: 600 }}>Roll Number</TableCell>
                                <TableCell sx={{ fontWeight: 600 }}>Section</TableCell>
                                <TableCell sx={{ fontWeight: 600 }}>Status</TableCell>
                                <TableCell align="right" sx={{ fontWeight: 600 }}>
                                    Actions
                                </TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {shown.map((student) => (
                                <TableRow key={student.id} hover>
                                    <TableCell>{student.name}</TableCell>
                                    <TableCell>{student.roll_number}</TableCell>
                                    <TableCell>
                                        {sections.find((s) => s.id === student.section_id)?.name || 'N/A'}
                                    </TableCell>
                                    <TableCell>
                                        <EnrolledChip student={student} />
                                    </TableCell>
                                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                                        <RowAction
                                            title="Enroll Face"
                                            of={student.name}
                                            icon={CameraAltIcon}
                                            color="primary"
                                            onClick={() => enroll.show(student)}
                                        />
                                        <RowAction
                                            title="Edit Student Info"
                                            of={student.name}
                                            icon={EditIcon}
                                            color="primary"
                                            onClick={() => form.show(student)}
                                        />
                                        {student.user_id && (
                                            <RowAction
                                                title="Reset Password"
                                                of={student.name}
                                                icon={LockReset}
                                                color="warning"
                                                onClick={() =>
                                                    reset.show({
                                                        userId: student.user_id,
                                                        label: `${student.name} (${student.roll_number})`,
                                                    })
                                                }
                                            />
                                        )}
                                        <RowAction
                                            title="Delete Student"
                                            of={student.name}
                                            icon={DeleteIcon}
                                            color="error"
                                            onClick={() => onDelete(student)}
                                        />
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            )}

            <StudentFormDialog
                student={form.open ? form.value : null}
                sections={sections}
                onClose={form.hide}
                onSaved={handleSaved}
            />
            <StudentCredentialsDialog open={credentials.open} account={credentials.value} onClose={credentials.hide} />
            <EnrollFaceDialog
                key={`enroll-${enroll.count}`}
                open={enroll.open}
                student={enroll.value}
                onClose={enroll.hide}
                onChanged={onChanged}
            />
            <ZipEnrollDialog key={`zip-${zip.count}`} open={zip.open} onClose={zip.hide} onChanged={onChanged} />
            <ResetPasswordDialog target={reset.open ? reset.value : null} onClose={reset.hide} />
        </Paper>
    );
};

export default StudentsTab;
