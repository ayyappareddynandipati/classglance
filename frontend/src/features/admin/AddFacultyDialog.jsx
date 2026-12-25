import React, { useEffect, useEffectEvent, useState } from 'react';
import {
    Alert,
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    TextField,
    Typography,
} from '@mui/material';
import api from '../../api/axios';
import SectionPicker from './SectionPicker';
import useFormSave from '../../hooks/useFormSave';
import { DEFAULT_FACULTY_PASSWORD, suggestUsername } from '../../utils/facultyLogin';
import { optionalEmail, required } from '../../utils/formRules';

const EMPTY = { full_name: '', email: '', section_ids: [] };
const RULES = {
    username: required('Username is required'),
    password: required('First password is required'),
    email: optionalEmail,
};
const SERVER_FIELDS = [
    [/username/i, 'username'],
    [/password/i, 'password'],
    [/email/i, 'email'],
];

const AddFacultyDialog = ({ open, onClose, sections, takenUsernames, onCreated }) => {
    const [form, setForm] = useState(EMPTY);
    // null = follow the name; text = the admin typed their own.
    const [ownUsername, setOwnUsername] = useState(null);
    const [password, setPassword] = useState(DEFAULT_FACULTY_PASSWORD);
    const { errors, saving, save, fieldProps, clearError, resetErrors } = useFormSave(RULES, SERVER_FIELDS);
    const [created, setCreated] = useState(null);
    const [copied, setCopied] = useState(false);
    const [copyError, setCopyError] = useState('');

    const startAgain = useEffectEvent(() => {
        setForm(EMPTY);
        setOwnUsername(null);
        setPassword(DEFAULT_FACULTY_PASSWORD);
        resetErrors();
        setCreated(null);
        setCopied(false);
        setCopyError('');
    });
    useEffect(() => {
        if (open) startAgain();
    }, [open]);

    const username = ownUsername ?? suggestUsername(form.full_name, takenUsernames);

    const submit = () =>
        save(
            { username, password, email: form.email },
            async () => {
                try {
                    const res = await api.post('/users/', {
                        username: username.trim(),
                        full_name: form.full_name.trim() || null,
                        password,
                        role: 'faculty',
                        email: form.email.trim() || null,
                        section_ids: form.section_ids,
                    });
                    setCreated({
                        name: form.full_name.trim(),
                        username: res.data?.username || username.trim(),
                        password,
                    });
                } finally {
                    onCreated(); // also after a refusal: someone else may have just taken this username
                }
            },
            'Failed to create faculty',
        );

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(`Username: ${created.username}\nPassword: ${created.password}`);
            setCopied(true);
        } catch {
            setCopyError('Could not copy. Please select the text and copy it.');
        }
    };

    if (created) {
        return (
            <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
                <DialogTitle sx={{ fontWeight: 600 }}>Faculty login created</DialogTitle>
                <DialogContent>
                    <Alert severity="info" sx={{ mb: 2 }}>
                        Copy these now, the password is not shown again. {created.name || 'The teacher'} must set a new
                        password at the first login.
                    </Alert>
                    {copyError && (
                        <Alert severity="warning" sx={{ mb: 2 }}>
                            {copyError}
                        </Alert>
                    )}
                    <Typography variant="caption" color="text.secondary">
                        Username
                    </Typography>
                    <Typography variant="h6" component="p" sx={{ mb: 1, fontFamily: "'IBM Plex Mono', monospace" }}>
                        {created.username}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                        First password
                    </Typography>
                    <Typography variant="h6" component="p" sx={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                        {created.password}
                    </Typography>
                </DialogContent>
                <DialogActions sx={{ p: 2.5 }}>
                    <Button onClick={copy}>{copied ? 'Copied' : 'Copy'}</Button>
                    <Button variant="contained" onClick={onClose}>
                        Done
                    </Button>
                </DialogActions>
            </Dialog>
        );
    }

    return (
        <Dialog open={open} onClose={() => !saving && onClose()} maxWidth="sm" fullWidth>
            <DialogTitle sx={{ fontWeight: 600 }}>Add New Faculty</DialogTitle>
            <DialogContent>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 2 }}>
                    {errors.form && <Alert severity="error">{errors.form}</Alert>}
                    <TextField
                        label="Full Name"
                        autoFocus
                        fullWidth
                        value={form.full_name}
                        onChange={(e) => {
                            setForm({ ...form, full_name: e.target.value });
                            clearError('username');
                        }}
                        helperText="The username is filled in from the name."
                    />
                    <TextField
                        label="Username"
                        required
                        fullWidth
                        value={username}
                        onChange={(e) => {
                            setOwnUsername(e.target.value || null);
                            clearError('username');
                        }}
                        {...fieldProps('username')}
                    />
                    <TextField
                        label="First Password"
                        required
                        fullWidth
                        autoComplete="off"
                        value={password}
                        onChange={(e) => {
                            setPassword(e.target.value);
                            clearError('password');
                        }}
                        {...fieldProps(
                            'password',
                            'Same for every teacher. The teacher must change it at the first login.',
                        )}
                    />
                    <TextField
                        label="Email Address (Optional)"
                        type="email"
                        fullWidth
                        value={form.email}
                        onChange={(e) => {
                            setForm({ ...form, email: e.target.value });
                            clearError('email');
                        }}
                        {...fieldProps('email')}
                    />
                    <SectionPicker
                        sections={sections}
                        value={form.section_ids}
                        onChange={(section_ids) => setForm({ ...form, section_ids })}
                    />
                </Box>
            </DialogContent>
            <DialogActions sx={{ p: 2.5 }}>
                <Button onClick={onClose} disabled={saving}>
                    Cancel
                </Button>
                <Button variant="contained" onClick={submit} disabled={saving}>
                    Create Faculty
                </Button>
            </DialogActions>
        </Dialog>
    );
};

export default AddFacultyDialog;
