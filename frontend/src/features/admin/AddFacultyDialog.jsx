import React, { useEffect, useState } from 'react';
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
import { DEFAULT_FACULTY_PASSWORD, suggestUsername } from '../../utils/facultyLogin';

const EMPTY = { full_name: '', email: '', section_ids: [] };

const AddFacultyDialog = ({ open, onClose, sections, takenUsernames, onCreated }) => {
    const [form, setForm] = useState(EMPTY);
    // null = follow the name; text = the admin typed their own.
    const [ownUsername, setOwnUsername] = useState(null);
    const [password, setPassword] = useState(DEFAULT_FACULTY_PASSWORD);
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const [created, setCreated] = useState(null);
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        if (!open) return;
        setForm(EMPTY);
        setOwnUsername(null);
        setPassword(DEFAULT_FACULTY_PASSWORD);
        setError('');
        setCreated(null);
        setCopied(false);
    }, [open]);

    const username = ownUsername ?? suggestUsername(form.full_name, takenUsernames);

    const save = async () => {
        setSaving(true);
        setError('');
        try {
            const res = await api.post('/users/', {
                username: username.trim(),
                full_name: form.full_name.trim() || null,
                password,
                role: 'faculty',
                email: form.email || null,
                section_ids: form.section_ids,
            });
            setCreated({ name: form.full_name.trim(), username: res.data?.username || username.trim(), password });
            onCreated();
        } catch (err) {
            const detail = err.response?.data?.detail;
            setError(typeof detail === 'string' ? detail : 'Failed to create faculty');
            onCreated(); // someone else may have just taken this username
        } finally {
            setSaving(false);
        }
    };

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(`Username: ${created.username}\nPassword: ${created.password}`);
            setCopied(true);
        } catch {
            setError('Could not copy. Please select the text and copy it.');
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
                    {error && (
                        <Alert severity="warning" sx={{ mb: 2 }}>
                            {error}
                        </Alert>
                    )}
                    <Typography variant="caption" color="text.secondary">
                        Username
                    </Typography>
                    <Typography variant="h6" sx={{ mb: 1, fontFamily: "'IBM Plex Mono', monospace" }}>
                        {created.username}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                        First password
                    </Typography>
                    <Typography variant="h6" sx={{ fontFamily: "'IBM Plex Mono', monospace" }}>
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
                    {error && <Alert severity="error">{error}</Alert>}
                    <TextField
                        label="Full Name"
                        autoFocus
                        fullWidth
                        value={form.full_name}
                        onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                        helperText="The username is filled in from the name."
                    />
                    <TextField
                        label="Username"
                        fullWidth
                        value={username}
                        onChange={(e) => setOwnUsername(e.target.value || null)}
                    />
                    <TextField
                        label="First Password"
                        fullWidth
                        autoComplete="off"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        helperText="Same for every teacher. The teacher must change it at the first login."
                    />
                    <TextField
                        label="Email Address (Optional)"
                        type="email"
                        fullWidth
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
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
                <Button variant="contained" onClick={save} disabled={saving || !username.trim() || !password}>
                    Create Faculty
                </Button>
            </DialogActions>
        </Dialog>
    );
};

export default AddFacultyDialog;
