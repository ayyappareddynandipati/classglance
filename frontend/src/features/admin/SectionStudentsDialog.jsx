import {
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Paper,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
} from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import EmptyState from '../../components/common/EmptyState';
import RowAction from '../../components/common/RowAction';
import EnrolledChip from './EnrolledChip';

const SectionStudentsDialog = ({ open, section, students, onClose, onDelete }) => {
    const list = students.filter((student) => student.section_id === section?.id);

    return (
        <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
            <DialogTitle sx={{ fontWeight: 600 }}>Students in {section?.name}</DialogTitle>
            <DialogContent>
                {list.length === 0 ? (
                    <EmptyState
                        title="No students found"
                        description="There are no students enrolled in this section yet."
                    />
                ) : (
                    <TableContainer component={Paper} elevation={0} variant="outlined" sx={{ mt: 2 }}>
                        <Table size="small">
                            <TableHead>
                                <TableRow>
                                    <TableCell sx={{ fontWeight: 600 }}>Name</TableCell>
                                    <TableCell sx={{ fontWeight: 600 }}>Roll Number</TableCell>
                                    <TableCell sx={{ fontWeight: 600 }}>Status</TableCell>
                                    <TableCell align="right" sx={{ fontWeight: 600 }}>
                                        Actions
                                    </TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {list.map((student) => (
                                    <TableRow key={student.id} hover>
                                        <TableCell>{student.name}</TableCell>
                                        <TableCell>{student.roll_number}</TableCell>
                                        <TableCell>
                                            <EnrolledChip student={student} />
                                        </TableCell>
                                        <TableCell align="right">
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
            </DialogContent>
            <DialogActions sx={{ p: 2 }}>
                <Button onClick={onClose}>Close</Button>
            </DialogActions>
        </Dialog>
    );
};

export default SectionStudentsDialog;
