import React, { useState } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from '@mui/material';
import api from '../../api/axios';
import useFormSave from '../../hooks/useFormSave';
import useLastValue from '../../hooks/useLastValue';
import { required } from '../../utils/formRules';

const RULES = {
    academic_year: required('Year is required'),
    name: (name, form) =>
        name.trim() && (name.trim() !== form.academic_year.trim() || form.branch.trim() || form.section_code.trim())
            ? ''
            : 'Enter the branch and section, or a name',
};
const SERVER_FIELDS = [
    [/year/i, 'academic_year'],
    [/name/i, 'name'],
];

const fullName = ({ academic_year, branch, section_code }) =>
    [academic_year, branch, section_code]
        .map((part) => part.trim())
        .filter(Boolean)
        .join(' - ');

const SectionForm = ({ section, onClose, onSaved }) => {
    const isNew = !section.id;
    const [form, setForm] = useState({
        name: section.name || '',
        academic_year: section.academic_year || '',
        branch: section.branch || '',
        section_code: section.section_code || '',
    });
    const { errors, saving, save, fieldProps, clearError } = useFormSave(RULES, SERVER_FIELDS);

    // The name follows the three parts until the admin types another one.
    const bindPart = (field) => ({
        value: form[field],
        onChange: (e) => {
            const next = { ...form, [field]: e.target.value };
            setForm({ ...next, name: fullName(next) || (isNew ? '' : form.name) });
            clearError(field, 'name');
        },
        fullWidth: true,
        ...fieldProps(field),
    });

    const submit = () =>
        save(
            form,
            async () => {
                const body = { ...form, branch: form.branch || null, section_code: form.section_code || null };
                await (isNew ? api.post('/sections/', body) : api.put(`/sections/${section.id}`, body));
                onSaved();
            },
            isNew ? 'Failed to create section' : 'Failed to update section',
        );

    return (
        <>
            <DialogTitle sx={{ fontWeight: 600 }}>{isNew ? 'Add New Section' : 'Edit Section'}</DialogTitle>
            <DialogContent>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 2 }}>
                    {errors.form && <Alert severity="error">{errors.form}</Alert>}
                    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1.5 }}>
                        <TextField label="Year" required placeholder="e.g. 3rd Year" {...bindPart('academic_year')} />
                        <TextField label="Branch" placeholder="e.g. CSE" {...bindPart('branch')} />
                        <TextField label="Section" placeholder="e.g. A" {...bindPart('section_code')} />
                    </Box>
                    <TextField
                        label="Combined Section Name"
                        required
                        placeholder="e.g. 3rd Year - CSE - A"
                        fullWidth
                        value={form.name}
                        onChange={(e) => {
                            setForm({ ...form, name: e.target.value });
                            clearError('name');
                        }}
                        {...fieldProps('name')}
                    />
                </Box>
            </DialogContent>
            <DialogActions sx={{ p: 2.5 }}>
                <Button onClick={onClose} disabled={saving}>
                    Cancel
                </Button>
                <Button variant="contained" onClick={submit} disabled={saving}>
                    {isNew ? 'Create Section' : 'Update Section'}
                </Button>
            </DialogActions>
        </>
    );
};

/** Add a section (`section` is {}) or edit one. Closed when `section` is null. */
const SectionFormDialog = ({ section, onClose, ...props }) => {
    const shown = useLastValue(section);
    return (
        <Dialog open={Boolean(section)} onClose={onClose} maxWidth="sm" fullWidth>
            {shown && <SectionForm key={shown.id} section={shown} onClose={onClose} {...props} />}
        </Dialog>
    );
};

export default SectionFormDialog;
