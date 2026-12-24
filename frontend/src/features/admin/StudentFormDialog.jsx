import React, { useState } from 'react';
import {
    Alert,
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    MenuItem,
    TextField,
} from '@mui/material';
import api from '../../api/axios';
import SelectField from '../../components/common/SelectField';
import useFormSave from '../../hooks/useFormSave';
import useLastValue from '../../hooks/useLastValue';
import { optionalEmail, required } from '../../utils/formRules';

const RULES = {
    name: required('Student name is required'),
    roll_number: required('Roll number is required'),
    email: optionalEmail,
    section_id: required('Choose a section'),
};
const SERVER_FIELDS = [
    [/roll number/i, 'roll_number'],
    [/name/i, 'name'],
    [/email/i, 'email'],
    [/section/i, 'section_id'],
];

const StudentForm = ({ student, sections, onClose, onSaved }) => {
    const isNew = !student.id;
    const [form, setForm] = useState({
        name: student.name || '',
        roll_number: student.roll_number || '',
        email: student.email || '',
        section_id: student.section_id || '',
    });
    const { errors, saving, save, fieldProps, clearError } = useFormSave(RULES, SERVER_FIELDS);

    const bind = (field) => ({
        value: form[field],
        onChange: (e) => {
            setForm({ ...form, [field]: e.target.value });
            clearError(field);
        },
        fullWidth: true,
        ...fieldProps(field),
    });

    const submit = () =>
        save(
            form,
            async () => {
                const body = new FormData();
                Object.entries(form).forEach(([field, value]) => body.append(field, String(value).trim()));
                const res = isNew ? await api.post('/students/', body) : await api.put(`/students/${student.id}`, body);
                onSaved(res.data, isNew);
            },
            isNew ? 'Failed to create student' : 'Failed to update student',
        );

    return (
        <>
            <DialogTitle sx={{ fontWeight: 600 }}>{isNew ? 'Add New Student' : 'Edit Student'}</DialogTitle>
            <DialogContent>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 2 }}>
                    {errors.form && <Alert severity="error">{errors.form}</Alert>}
                    <TextField label="Student Name" required {...bind('name')} />
                    <TextField label="Roll Number" required {...bind('roll_number')} />
                    <TextField label="Email Address" type="email" {...bind('email')} />
                    <SelectField label="Section" required {...bind('section_id')}>
                        {sections.map((section) => (
                            <MenuItem key={section.id} value={section.id}>
                                {section.name}
                            </MenuItem>
                        ))}
                    </SelectField>
                </Box>
            </DialogContent>
            <DialogActions sx={{ p: 2.5 }}>
                <Button onClick={onClose} disabled={saving}>
                    Cancel
                </Button>
                <Button variant="contained" onClick={submit} disabled={saving}>
                    {isNew ? 'Create Student' : 'Save Changes'}
                </Button>
            </DialogActions>
        </>
    );
};

/** Add a student (`student` is {}) or edit one. Closed when `student` is null. */
const StudentFormDialog = ({ student, onClose, ...props }) => {
    const shown = useLastValue(student);
    return (
        <Dialog open={Boolean(student)} onClose={onClose} maxWidth="sm" fullWidth>
            {shown && <StudentForm key={shown.id} student={shown} onClose={onClose} {...props} />}
        </Dialog>
    );
};

export default StudentFormDialog;
