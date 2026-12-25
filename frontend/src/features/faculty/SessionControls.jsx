import {
    Autocomplete,
    Box,
    Button,
    FormControl,
    FormControlLabel,
    FormHelperText,
    InputLabel,
    MenuItem,
    Select,
    Switch,
    TextField,
    Typography,
} from '@mui/material';
import { groupBySection, subjectsOf } from './schedule';

const fullName = ({ name, branch, academic_year }) =>
    branch || !academic_year || name.includes(academic_year) ? name : `${name} - ${academic_year}`;

const NO_SECTIONS = {
    failed: 'Your sections could not be loaded. Refresh the page to try again.',
    ready: 'No section is assigned to you yet. Ask your admin to add one, then you can start a session.',
};

/** Section, subject, camera and the other choices before and during a session. */
const SessionControls = ({ live, sections, loadState, slots, cameras }) => {
    const noSections = sections.length === 0 ? NO_SECTIONS[loadState] : '';

    return (
        <>
            <Box sx={{ mb: 2, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
                <FormControl fullWidth size="small">
                    <InputLabel id="faculty-select-section-label">Select Section</InputLabel>
                    <Select
                        labelId="faculty-select-section-label"
                        value={live.sectionId}
                        label="Select Section"
                        onChange={(e) => live.changeSection(e.target.value)}
                        disabled={live.isActive}
                    >
                        {sections.map((section) => (
                            <MenuItem key={section.id} value={section.id}>
                                {fullName(section)}
                            </MenuItem>
                        ))}
                    </Select>
                    {noSections && <FormHelperText>{noSections}</FormHelperText>}
                </FormControl>
                <Autocomplete
                    freeSolo
                    size="small"
                    options={subjectsOf(slots, live.sectionId)}
                    value={live.subject}
                    onChange={(_, value) => live.setSubject(value || '')}
                    onInputChange={(_, value) => live.setSubject(value)}
                    renderInput={(params) => (
                        <TextField
                            {...params}
                            label="Subject / Course"
                            placeholder="Select or type (e.g. CS301 - DBMS)"
                        />
                    )}
                />
            </Box>

            <Box
                sx={{
                    mb: 2,
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 2,
                    alignItems: 'center',
                    justifyContent: 'space-between',
                }}
            >
                <FormControl size="small" sx={{ minWidth: 220 }}>
                    <InputLabel id="faculty-camera-label">Camera</InputLabel>
                    <Select
                        labelId="faculty-camera-label"
                        value={cameras.cameraId}
                        label="Camera"
                        onChange={(e) => cameras.pickCamera(e.target.value)}
                    >
                        {cameras.cameras.map((camera) => (
                            <MenuItem key={camera.deviceId} value={camera.deviceId}>
                                {camera.label}
                            </MenuItem>
                        ))}
                    </Select>
                </FormControl>
                <FormControl size="small" sx={{ minWidth: 130 }}>
                    <InputLabel id="faculty-interval-label">Interval</InputLabel>
                    <Select
                        labelId="faculty-interval-label"
                        value={live.intervalMs}
                        label="Interval"
                        onChange={(e) => live.setIntervalMs(Number(e.target.value))}
                        disabled={live.isActive}
                    >
                        <MenuItem value={1000}>1 s</MenuItem>
                        <MenuItem value={2000}>2 s</MenuItem>
                        <MenuItem value={5000}>5 s</MenuItem>
                    </Select>
                </FormControl>
                <FormControlLabel
                    control={
                        <Switch
                            size="small"
                            checked={live.requireLiveness}
                            onChange={(e) => live.setRequireLiveness(e.target.checked)}
                        />
                    }
                    label="Require liveness (webcam)"
                />
                <FormControlLabel
                    control={
                        <Switch
                            size="small"
                            checked={live.autoPause}
                            onChange={(e) => live.setAutoPause(e.target.checked)}
                        />
                    }
                    label="Auto-pause when complete"
                />
            </Box>

            {!live.isActive && slots.length > 0 && (
                <Box sx={{ mb: 2 }}>
                    <Typography variant="caption" color="text.secondary">
                        Scheduled classes. Click one to start it:
                    </Typography>
                    {groupBySection(slots.slice(0, 4)).map((group) => (
                        <Box
                            key={group.id}
                            sx={{ mt: 1, display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}
                        >
                            <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                {group.name}
                            </Typography>
                            {group.slots.map((slot) => {
                                const text = `${slot.subject} (${slot.day_of_week.slice(0, 3)} ${slot.start_time})`;
                                return (
                                    <Button
                                        key={slot.id}
                                        size="small"
                                        variant="outlined"
                                        aria-label={`${text}, ${group.name}`}
                                        disabled={live.isCompleting}
                                        onClick={() => live.start(slot)}
                                    >
                                        {text}
                                    </Button>
                                );
                            })}
                        </Box>
                    ))}
                </Box>
            )}
        </>
    );
};

export default SessionControls;
