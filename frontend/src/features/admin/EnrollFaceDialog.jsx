import { useRef, useState } from 'react';
import Webcam from 'react-webcam';
import {
    Alert,
    Box,
    Button,
    Checkbox,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControlLabel,
    IconButton,
    Paper,
    ToggleButton,
    ToggleButtonGroup,
    Typography,
} from '@mui/material';
import CameraAltIcon from '@mui/icons-material/CameraAlt';
import CloudUpload from '@mui/icons-material/CloudUpload';
import DeleteIcon from '@mui/icons-material/Delete';
import FaceRetouchingNatural from '@mui/icons-material/FaceRetouchingNatural';
import api from '../../api/axios';
import { useFeedback } from '../../context/FeedbackContext';
import AutoFaceCapture from './AutoFaceCapture';

const MAX_PHOTOS = 5;

const UploadPhotos = ({ files, onChange, disabled }) => (
    <Box
        sx={{
            border: '2px dashed',
            borderColor: 'divider',
            borderRadius: 2,
            p: 4,
            textAlign: 'center',
            backgroundColor: 'background.default',
        }}
    >
        <CloudUpload sx={{ fontSize: 48, color: 'text.disabled', mb: 2 }} />
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Select multiple images of the student's face
        </Typography>
        <Button variant="outlined" component="label" disabled={disabled}>
            Choose Files
            <input type="file" hidden multiple accept="image/*" onChange={(e) => onChange([...e.target.files])} />
        </Button>
        {files.length > 0 && (
            <Typography variant="caption" sx={{ display: 'block', mt: 2 }}>
                {files.length} file(s) selected
            </Typography>
        )}
    </Box>
);

/** Photos taken by hand: [{ id, src }]. The id keeps every picture in its place when one is deleted. */
const WebcamPhotos = ({ photos, onChange, disabled }) => {
    const webcamRef = useRef(null);
    const capture = () => {
        const src = webcamRef.current?.getScreenshot();
        if (src) onChange([...photos, { id: crypto.randomUUID(), src }]);
    };

    return (
        <Box>
            <Paper sx={{ p: 2, mb: 2, bgcolor: 'black', borderRadius: 2 }}>
                <Webcam
                    ref={webcamRef}
                    audio={false}
                    screenshotFormat="image/jpeg"
                    width="100%"
                    videoConstraints={{ facingMode: 'user' }}
                    style={{ borderRadius: 8 }}
                />
            </Paper>
            <Button
                variant="contained"
                startIcon={<CameraAltIcon />}
                onClick={capture}
                fullWidth
                sx={{ mb: 2 }}
                disabled={photos.length >= MAX_PHOTOS || disabled}
            >
                Capture Image ({photos.length}/{MAX_PHOTOS})
            </Button>
            {photos.length > 0 && (
                <Box>
                    <Typography variant="subtitle2" component="h3" sx={{ mb: 1 }}>
                        Captured Images:
                    </Typography>
                    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1.5 }}>
                        {photos.map((photo, i) => (
                            <Box key={photo.id} sx={{ position: 'relative' }}>
                                <img
                                    src={photo.src}
                                    alt={`Capture ${i + 1}`}
                                    style={{ width: '100%', borderRadius: 8 }}
                                />
                                <IconButton
                                    size="small"
                                    aria-label={`Delete photo ${i + 1}`}
                                    onClick={() => onChange(photos.filter((item) => item.id !== photo.id))}
                                    disabled={disabled}
                                    sx={{
                                        position: 'absolute',
                                        top: 4,
                                        right: 4,
                                        bgcolor: 'background.paper',
                                        '&:hover': { bgcolor: 'error.main', color: 'white' },
                                    }}
                                >
                                    <DeleteIcon fontSize="small" />
                                </IconButton>
                            </Box>
                        ))}
                    </Box>
                </Box>
            )}
        </Box>
    );
};

/** Saves the face of one student. Give it a new `key` for every opening. */
const EnrollFaceDialog = ({ open, student, onClose, onChanged }) => {
    const { notify, notifyError, confirm } = useFeedback();
    const [mode, setMode] = useState('auto'); // auto, upload or webcam
    const [files, setFiles] = useState([]);
    const [photos, setPhotos] = useState([]);
    const [replace, setReplace] = useState(false);
    const [results, setResults] = useState([]);
    const [busy, setBusy] = useState(false);

    const enroll = async () => {
        const isUpload = mode === 'upload';
        if ((isUpload ? files : photos).length === 0) {
            notify(isUpload ? 'Please select files' : 'Please capture at least one image', 'warning');
            return;
        }
        setBusy(true);
        try {
            const formData = new FormData();
            formData.append('replace', String(replace));
            if (isUpload) {
                files.forEach((file) => formData.append('files', file));
            } else {
                for (const [i, photo] of photos.entries()) {
                    const blob = await fetch(photo.src).then((res) => res.blob());
                    formData.append('files', blob, `capture_${i}.jpg`);
                }
            }
            const { data } = await api.post(`/students/${student.id}/enroll`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            const found = data?.results || [];
            const enrolled = data?.enrolled_count ?? found.filter((item) => item.status === 'enrolled').length;
            setResults(found);
            onChanged();
            if (enrolled > 0 && enrolled === (data?.total_files ?? found.length)) {
                notify(data?.message || 'Enrollment successful');
                onClose();
            }
        } catch (error) {
            notifyError(error, 'Enrollment failed');
        } finally {
            setBusy(false);
        }
    };

    const clearFaceData = async () => {
        const agreed = await confirm({
            title: `Clear the face data of ${student.name}?`,
            text: 'Clear all enrolled face data for this student?',
            action: 'Clear face data',
        });
        if (!agreed) return;
        setBusy(true);
        try {
            const res = await api.delete(`/students/${student.id}/embeddings`);
            notify(res.data?.message || 'Cleared face data');
            setResults([]);
            onChanged();
        } catch (error) {
            notifyError(error, 'Failed to clear face data');
        } finally {
            setBusy(false);
        }
    };

    return (
        <Dialog open={open} onClose={() => !busy && onClose()} maxWidth="md" fullWidth>
            <DialogTitle sx={{ fontWeight: 600 }}>Enroll Student Face</DialogTitle>
            <DialogContent>
                <Box sx={{ pt: 2 }}>
                    {busy && mode !== 'auto' && (
                        <Alert severity="info" sx={{ mb: 2 }}>
                            Please wait, face enrollment is processing...
                        </Alert>
                    )}

                    <ToggleButtonGroup
                        value={mode}
                        exclusive
                        onChange={(_event, next) => next && setMode(next)}
                        sx={{ mb: 3 }}
                        fullWidth
                        disabled={busy}
                    >
                        <ToggleButton value="auto">
                            <FaceRetouchingNatural sx={{ mr: 1 }} />
                            Automatic
                        </ToggleButton>
                        <ToggleButton value="upload">
                            <CloudUpload sx={{ mr: 1 }} />
                            Upload Files
                        </ToggleButton>
                        <ToggleButton value="webcam">
                            <CameraAltIcon sx={{ mr: 1 }} />
                            Webcam Capture
                        </ToggleButton>
                    </ToggleButtonGroup>

                    {mode === 'auto' && (
                        <AutoFaceCapture
                            studentId={student?.id}
                            studentName={student?.name}
                            replace={replace}
                            onBusyChange={setBusy}
                            onSaved={onChanged}
                        />
                    )}
                    {mode === 'upload' && <UploadPhotos files={files} onChange={setFiles} disabled={busy} />}
                    {mode === 'webcam' && <WebcamPhotos photos={photos} onChange={setPhotos} disabled={busy} />}

                    <FormControlLabel
                        sx={{ mt: 2 }}
                        control={
                            <Checkbox
                                checked={replace}
                                onChange={(e) => setReplace(e.target.checked)}
                                disabled={busy}
                            />
                        }
                        label="Replace existing face embeddings"
                    />
                    {results.length > 0 && (
                        <Box sx={{ mt: 2 }}>
                            <Typography variant="subtitle2" component="h3" sx={{ mb: 1 }}>
                                Photo Processing Results
                            </Typography>
                            {results.map((item, i) => (
                                <Alert
                                    key={i}
                                    severity={item.status === 'enrolled' ? 'success' : 'warning'}
                                    sx={{ mb: 1, py: 0.5 }}
                                >
                                    {item.filename}: {item.status}
                                    {item.face_width ? ` (${item.face_width} px)` : ''}
                                </Alert>
                            ))}
                        </Box>
                    )}
                </Box>
            </DialogContent>
            <DialogActions sx={{ p: 2.5, justifyContent: 'space-between' }}>
                <Button color="error" onClick={clearFaceData} disabled={busy}>
                    Clear Face Data
                </Button>
                <Box sx={{ display: 'flex', gap: 1 }}>
                    <Button disabled={busy} onClick={onClose}>
                        {mode === 'auto' ? 'Close' : 'Cancel'}
                    </Button>
                    {mode !== 'auto' && (
                        <Button variant="contained" onClick={enroll} disabled={busy}>
                            {busy ? 'Please wait...' : 'Enroll'}
                        </Button>
                    )}
                </Box>
            </DialogActions>
        </Dialog>
    );
};

export default EnrollFaceDialog;
