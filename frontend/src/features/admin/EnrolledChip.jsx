import { Chip } from '@mui/material';
import { isEnrolled } from './filters';

const EnrolledChip = ({ student }) => (
    <Chip
        label={isEnrolled(student) ? 'Enrolled' : 'Pending'}
        size="small"
        color={isEnrolled(student) ? 'success' : 'default'}
    />
);

export default EnrolledChip;
