import { useState } from 'react';
import { Box, Button, Paper, Typography } from '@mui/material';
import CloudUpload from '@mui/icons-material/CloudUpload';
import PlayArrow from '@mui/icons-material/PlayArrow';
import Stop from '@mui/icons-material/Stop';
import AttendanceLog from './AttendanceLog';
import CameraFeed from './CameraFeed';
import SessionControls from './SessionControls';
import SessionStats from './SessionStats';

const PhotoButton = ({ children, onPhoto, disabled }) => (
    <Button variant="outlined" size="large" component="label" startIcon={<CloudUpload />} disabled={disabled}>
        {children}
        <input
            type="file"
            hidden
            accept="image/*"
            onChange={(e) => {
                onPhoto(e.target.files[0]);
                e.target.value = ''; // so the same photo can be chosen again
            }}
        />
    </Button>
);

/** `live` comes from useLiveSession, `cameras` from useCameras. */
const LiveSessionTab = ({ live, cameraRef, cameras, sections, loadState, slots, isDemo }) => {
    const { isActive, isCompleting, photoBusy, sectionId } = live;
    const [view, setView] = useState('attendance');
    const start = (slot) => {
        setView('attendance');
        live.start(slot);
    };

    return (
        <>
            <SessionStats live={live} view={view} setView={setView} />

            <Box
                sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 2fr) minmax(0, 1fr)' },
                    gap: 3,
                }}
            >
                <Paper elevation={1} sx={{ p: { xs: 2, md: 3 }, borderRadius: '12px' }}>
                    <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Typography variant="h6" component="h2" sx={{ fontWeight: 500 }}>
                            Live Camera Feed
                        </Typography>
                        {isActive && (
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: 'error.main' }} />
                                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 500 }}>
                                    Live
                                </Typography>
                            </Box>
                        )}
                    </Box>

                    <SessionControls
                        live={{ ...live, start }}
                        sections={sections}
                        loadState={loadState}
                        slots={slots}
                        cameras={cameras}
                    />

                    {live.autoPaused && (
                        <Typography
                            variant="caption"
                            sx={{ display: 'block', mb: 1.5, color: 'success.main', fontWeight: 500 }}
                        >
                            Auto-paused capture: all {live.enrolledCount} enrolled students in this section are marked.
                        </Typography>
                    )}

                    <CameraFeed
                        ref={cameraRef}
                        isActive={isActive}
                        photo={live.photo}
                        faces={live.faces}
                        exactCameraId={cameras.exactCameraId}
                        onCameraReady={cameras.refreshCameras}
                    />

                    <Box sx={{ mt: 3, display: 'flex', gap: 2, justifyContent: 'center', flexWrap: 'wrap' }}>
                        {isDemo && (
                            <Button
                                variant="contained"
                                size="large"
                                color="secondary"
                                startIcon={<CloudUpload />}
                                onClick={live.checkSamplePhoto}
                                disabled={isActive || photoBusy}
                            >
                                Try on sample class photo
                            </Button>
                        )}
                        {isActive ? (
                            <>
                                <Button
                                    variant="contained"
                                    size="large"
                                    startIcon={<Stop />}
                                    onClick={live.stop}
                                    color="error"
                                >
                                    Stop Session
                                </Button>
                                <PhotoButton onPhoto={live.uploadPhoto} disabled={photoBusy}>
                                    Upload Image Frame
                                </PhotoButton>
                            </>
                        ) : (
                            <>
                                <Button
                                    variant="contained"
                                    size="large"
                                    startIcon={<PlayArrow />}
                                    onClick={() => start()}
                                    disabled={!sectionId || isCompleting}
                                >
                                    {isCompleting ? 'Completing Session...' : 'Start Session'}
                                </Button>
                                <PhotoButton
                                    onPhoto={live.uploadPhoto}
                                    disabled={!sectionId || photoBusy || isCompleting}
                                >
                                    Test From Image
                                </PhotoButton>
                            </>
                        )}
                    </Box>
                    {isDemo && isActive && (
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5, textAlign: 'center' }}>
                            Stop the session to try the sample photo
                        </Typography>
                    )}
                </Paper>

                <AttendanceLog live={live} view={view} setView={setView} />
            </Box>
        </>
    );
};

export default LiveSessionTab;
