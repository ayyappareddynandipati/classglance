import { useState } from 'react';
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
    Typography,
} from '@mui/material';
import api from '../../api/axios';
import { useFeedback } from '../../context/FeedbackContext';

/** Face photos of many students in one .zip file. Give it a new `key` for every opening. */
const ZipEnrollDialog = ({ open, onClose, onChanged }) => {
    const { notifyError } = useFeedback();
    const [file, setFile] = useState(null);
    const [replace, setReplace] = useState(false);
    const [result, setResult] = useState(null);
    const [saving, setSaving] = useState(false);

    const upload = async () => {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('replace', String(replace));
        setSaving(true);
        try {
            const res = await api.post('/students/enroll-zip', formData);
            setResult(res.data);
            onChanged();
        } catch (error) {
            notifyError(error, 'Bulk ZIP enrolment failed');
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={open} onClose={() => !saving && onClose()} maxWidth="sm" fullWidth>
            <DialogTitle sx={{ fontWeight: 500 }}>Bulk Face Enrolment (ZIP)</DialogTitle>
            <DialogContent>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
                    <Alert severity="info">
                        Upload a <strong>.zip</strong> containing photos named by roll number (e.g.{' '}
                        <code>CS24012.jpg</code> or <code>CS24012/front.jpg</code>).
                    </Alert>
                    <Button component="label" variant="outlined" size="small">
                        Choose ZIP File
                        <input
                            type="file"
                            hidden
                            accept=".zip"
                            onChange={(e) => setFile(e.target.files?.[0] || null)}
                        />
                    </Button>
                    {file && (
                        <Typography variant="caption" color="text.secondary">
                            Selected: {file.name}
                        </Typography>
                    )}
                    <FormControlLabel
                        control={<Checkbox checked={replace} onChange={(e) => setReplace(e.target.checked)} />}
                        label="Replace existing face embeddings for matched students"
                    />
                    {result && (
                        <Alert severity={result.enrolled_images > 0 ? 'success' : 'warning'}>
                            {result.message}
                            {result.errors?.length > 0 && (
                                <Box sx={{ mt: 1, fontSize: '0.75rem' }}>
                                    {result.errors.slice(0, 5).map((err, i) => (
                                        <div key={i}>{err}</div>
                                    ))}
                                </Box>
                            )}
                        </Alert>
                    )}
                </Box>
            </DialogContent>
            <DialogActions sx={{ p: 2 }}>
                <Button onClick={onClose} disabled={saving}>
                    Close
                </Button>
                <Button variant="contained" onClick={upload} disabled={saving || !file}>
                    {saving ? 'Enrolling...' : 'Upload & Enrol'}
                </Button>
            </DialogActions>
        </Dialog>
    );
};

export default ZipEnrollDialog;
