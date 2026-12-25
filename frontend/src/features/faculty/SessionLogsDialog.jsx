import {
    Button,
    Chip,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    MenuItem,
    Paper,
    Select,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
} from '@mui/material';
import Download from '@mui/icons-material/Download';
import EmptyState from '../../components/common/EmptyState';
import useLastValue from '../../hooks/useLastValue';
import { formatDateTime } from '../../utils/formatDateTime';
import useReportDownload from './useReportDownload';

const STATUS_COLORS = { Present: 'success', Late: 'warning' };

/** The log of one past session. `opened` is { session, logs }, or null when the dialog is closed. */
const SessionLogsDialog = ({ opened, onClose, onMark }) => {
    const downloadReport = useReportDownload();
    const { session, logs } = useLastValue(opened) || { session: {}, logs: [] };

    return (
        <Dialog open={Boolean(opened)} onClose={onClose} maxWidth="md" fullWidth>
            <DialogTitle sx={{ fontWeight: 600 }}>
                Session Logs - {session.section_name}
                {session.subject ? ` (${session.subject})` : ''}
            </DialogTitle>
            <DialogContent>
                {logs.length === 0 ? (
                    <EmptyState title="No logs found" description="No attendance logs recorded in this session." />
                ) : (
                    <TableContainer component={Paper} variant="outlined" sx={{ mt: 1 }}>
                        <Table size="small">
                            <TableHead>
                                <TableRow>
                                    <TableCell sx={{ fontWeight: 600 }}>Roll Number</TableCell>
                                    <TableCell sx={{ fontWeight: 600 }}>Name</TableCell>
                                    <TableCell sx={{ fontWeight: 600 }}>Status</TableCell>
                                    <TableCell sx={{ fontWeight: 600 }}>Timestamp</TableCell>
                                    <TableCell align="right" sx={{ fontWeight: 600 }}>
                                        Override
                                    </TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {logs.map((log) => (
                                    <TableRow key={log.student_id}>
                                        <TableCell>{log.roll_number}</TableCell>
                                        <TableCell>{log.student_name}</TableCell>
                                        <TableCell>
                                            <Chip
                                                label={log.status}
                                                size="small"
                                                color={STATUS_COLORS[log.status] || 'error'}
                                            />
                                        </TableCell>
                                        <TableCell>{formatDateTime(log.timestamp)}</TableCell>
                                        <TableCell align="right">
                                            <Select
                                                size="small"
                                                displayEmpty
                                                SelectDisplayProps={{
                                                    'aria-label': `Mark attendance for ${log.student_name}`,
                                                }}
                                                value={['Present', 'Absent'].includes(log.status) ? log.status : ''}
                                                onChange={(e) => onMark(log.student_id, e.target.value)}
                                            >
                                                <MenuItem value="Present">Present</MenuItem>
                                                <MenuItem value="Absent">Absent</MenuItem>
                                            </Select>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>
                )}
            </DialogContent>
            <DialogActions sx={{ p: 2 }}>
                <Button startIcon={<Download />} onClick={() => downloadReport('csv', session.session_id)}>
                    CSV
                </Button>
                <Button startIcon={<Download />} onClick={() => downloadReport('excel', session.session_id)}>
                    Excel
                </Button>
                <Button variant="contained" onClick={onClose}>
                    Close
                </Button>
            </DialogActions>
        </Dialog>
    );
};

export default SessionLogsDialog;
