import { useState } from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import api from '../../api/axios';
import { useFeedback } from '../../context/FeedbackContext';
import SectionPicker from './SectionPicker';

/** Give it a new `key` for every teacher. */
const AssignSectionsDialog = ({ open, teacher, sections, onClose, onChanged }) => {
    const { notifyError } = useFeedback();
    const [sectionIds, setSectionIds] = useState(teacher?.section_ids || []);
    const [saving, setSaving] = useState(false);

    const save = async () => {
        setSaving(true);
        try {
            await api.put(`/users/${teacher.id}/sections`, { section_ids: sectionIds });
            onClose();
            onChanged();
        } catch (error) {
            notifyError(error, 'Failed to update faculty sections');
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
            <DialogTitle sx={{ fontWeight: 600 }}>Assign Sections to {teacher?.username}</DialogTitle>
            <DialogContent>
                <Box sx={{ pt: 2 }}>
                    <SectionPicker sections={sections} value={sectionIds} onChange={setSectionIds} />
                </Box>
            </DialogContent>
            <DialogActions sx={{ p: 2.5 }}>
                <Button onClick={onClose}>Cancel</Button>
                <Button variant="contained" onClick={save} disabled={saving}>
                    Save Assignments
                </Button>
            </DialogActions>
        </Dialog>
    );
};

export default AssignSectionsDialog;
