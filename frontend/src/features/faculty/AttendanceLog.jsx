import { useState } from 'react';
import {
    Alert,
    Box,
    Button,
    Chip,
    FormControl,
    IconButton,
    InputLabel,
    List,
    ListItem,
    ListItemText,
    Menu,
    MenuItem,
    Paper,
    Select,
    Typography,
} from '@mui/material';
import ArrowBack from '@mui/icons-material/ArrowBack';
import Download from '@mui/icons-material/Download';
import MoreVert from '@mui/icons-material/MoreVert';
import EmptyState from '../../components/common/EmptyState';
import { visuallyHidden } from '../../styles/visuallyHidden';
import UnsureFaces from './UnsureFaces';
import useReportDownload from './useReportDownload';

const VIEWS = {
    attendance: { title: 'Attendance Log', empty: 'No attendance records' },
    detected: { title: 'Students Detected', empty: 'No students detected' },
    total: { title: 'Total Logs', empty: 'No logs recorded' },
};
const STATUS_COLORS = { Present: 'success', Late: 'warning' };
const MONO = "'IBM Plex Mono', monospace";

const LogRow = ({ log }) => (
    <ListItem divider sx={{ px: 0, py: 1.5, '&:last-child': { borderBottom: 0 } }}>
        <ListItemText
            disableTypography
            primary={
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                        {log.student_name}
                    </Typography>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        {typeof log.confidence_score === 'number' && (
                            <Typography variant="caption" color="text.secondary" sx={{ fontFamily: MONO }}>
                                {Math.round(log.confidence_score * 100)}%
                            </Typography>
                        )}
                        <Chip
                            label={log.status}
                            size="small"
                            color={STATUS_COLORS[log.status] || 'default'}
                            variant="outlined"
                        />
                    </Box>
                </Box>
            }
            secondary={
                <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ fontFamily: MONO, display: 'block', mt: 0.25 }}
                >
                    {log.roll_number}
                </Typography>
            }
        />
    </ListItem>
);

const ManualMark = ({ students, onMark }) => {
    const [studentId, setStudentId] = useState('');
    const [status, setStatus] = useState('Present');
    const save = async () => {
        if (await onMark(studentId, status)) setStudentId('');
    };

    return (
        <Box sx={{ display: 'flex', gap: 1, mb: 2, flexWrap: 'wrap' }}>
            <FormControl size="small" sx={{ flex: 1, minWidth: 140 }}>
                <InputLabel id="faculty-manual-mark-label">Manual Mark</InputLabel>
                <Select
                    labelId="faculty-manual-mark-label"
                    value={studentId}
                    label="Manual Mark"
                    onChange={(e) => setStudentId(e.target.value)}
                >
                    {students.map((student) => (
                        <MenuItem key={student.id} value={student.id}>
                            {student.name} ({student.roll_number})
                        </MenuItem>
                    ))}
                </Select>
            </FormControl>
            <FormControl size="small" sx={{ minWidth: 100 }}>
                <InputLabel id="faculty-status-label">Status</InputLabel>
                <Select
                    labelId="faculty-status-label"
                    value={status}
                    label="Status"
                    onChange={(e) => setStatus(e.target.value)}
                >
                    <MenuItem value="Present">Present</MenuItem>
                    <MenuItem value="Absent">Absent</MenuItem>
                </Select>
            </FormControl>
            <Button size="small" variant="outlined" onClick={save} disabled={!studentId}>
                Save
            </Button>
        </Box>
    );
};

const ExportMenu = ({ sessionId }) => {
    const [anchor, setAnchor] = useState(null);
    const downloadReport = useReportDownload();
    const download = async (format) => {
        await downloadReport(format, sessionId);
        setAnchor(null);
    };

    return (
        <>
            <IconButton size="small" onClick={(e) => setAnchor(e.currentTarget)} aria-label="Export options">
                <MoreVert fontSize="small" />
            </IconButton>
            <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
                <MenuItem onClick={() => download('csv')}>
                    <Download sx={{ mr: 1, fontSize: 18 }} />
                    Download CSV
                </MenuItem>
                <MenuItem onClick={() => download('excel')}>
                    <Download sx={{ mr: 1, fontSize: 18 }} />
                    Download Excel
                </MenuItem>
            </Menu>
        </>
    );
};

/** What a screen reader says when the number of students changes. */
const announcement = ({ isActive, preview, detected }) => {
    if (!isActive && !preview) return '';
    const students = `${detected.length} ${detected.length === 1 ? 'student' : 'students'}`;
    return preview ? `${students} found in the preview` : `${students} marked present`;
};

const AttendanceLog = ({ live, view, setView }) => {
    const { preview, logs, detected, isActive } = live;
    const rows = view === 'detected' ? detected : logs;

    return (
        <Paper
            component="section"
            aria-label="Attendance log"
            elevation={1}
            sx={{ p: { xs: 2, md: 3 }, borderRadius: '12px' }}
        >
            <Box role="status" sx={visuallyHidden}>
                {announcement(live)}
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 2 }}>
                <Typography variant="h6" component="h2" sx={{ fontWeight: 500 }}>
                    {VIEWS[view].title}
                </Typography>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    {view !== 'attendance' && (
                        <Button
                            size="small"
                            variant="outlined"
                            startIcon={<ArrowBack sx={{ fontSize: 15 }} />}
                            onClick={() => setView('attendance')}
                        >
                            Attendance Log
                        </Button>
                    )}
                    {preview && !isActive && (
                        <Button size="small" variant="outlined" onClick={live.clearPreview}>
                            Clear preview
                        </Button>
                    )}
                    {!preview && logs.length > 0 && <ExportMenu sessionId={live.sessionId} />}
                </Box>
            </Box>

            {preview?.rows.length > 0 && (
                <Alert severity="info" sx={{ mb: 2 }}>
                    Preview: in a real session, these students would be marked Present. Nothing was saved.
                </Alert>
            )}
            {preview?.others.length > 0 && (
                <Box sx={{ mb: 2, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                    {preview.others.map((label, i) => (
                        <Chip key={i} label={label} />
                    ))}
                </Box>
            )}

            <UnsureFaces suggestions={live.unsureFaces} onYes={live.confirmUnsureFace} onNo={live.rejectUnsureFace} />

            {view === 'attendance' && isActive && live.sectionStudents.length > 0 && (
                <ManualMark students={live.sectionStudents} onMark={live.markStudent} />
            )}

            {rows.length === 0 ? (
                <EmptyState
                    title={VIEWS[view].empty}
                    description={
                        preview
                            ? 'No known students were found. Nothing was saved.'
                            : 'Start a session to begin tracking attendance'
                    }
                />
            ) : (
                <List sx={{ p: 0, maxHeight: 500, overflow: 'auto' }}>
                    {rows.map((log) => (
                        <LogRow key={log.student_id} log={log} />
                    ))}
                </List>
            )}
        </Paper>
    );
};

export default AttendanceLog;
