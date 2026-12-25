import {
    Alert,
    Box,
    Button,
    Chip,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Paper,
    Typography,
} from '@mui/material';

const Line = ({ label, value, chip }) => (
    <Box>
        <Typography variant="caption" color="text.secondary">
            {label}
        </Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Typography
                variant="h6"
                component="p"
                sx={{ fontWeight: 500, ...(chip && { fontFamily: "'IBM Plex Mono', monospace" }) }}
            >
                {value}
            </Typography>
            {chip && <Chip label={chip} size="small" variant="outlined" />}
        </Box>
    </Box>
);

/** The first login of a new student. `account` is the answer of the server. */
const StudentCredentialsDialog = ({ open, account, onClose }) => (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 500, borderBottom: '1px solid', borderColor: 'divider' }}>
            Student Account Created
        </DialogTitle>
        <DialogContent sx={{ pt: 3 }}>
            <Alert severity="info" sx={{ mt: 1, mb: 2.5 }}>
                Share these credentials with the student. They must change their password on first login.
            </Alert>
            <Paper
                elevation={0}
                sx={{
                    p: 2.5,
                    bgcolor: 'background.default',
                    border: '1px solid',
                    borderColor: 'divider',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 2,
                }}
            >
                <Line label="Student Name" value={account?.name} />
                <Line label="Username" value={account?.username} chip="Username" />
                <Line label="Initial Password" value={account?.initial_password} chip="Temporary" />
            </Paper>
        </DialogContent>
        <DialogActions sx={{ p: 2.5 }}>
            <Button variant="contained" onClick={onClose} fullWidth>
                Got it
            </Button>
        </DialogActions>
    </Dialog>
);

export default StudentCredentialsDialog;
