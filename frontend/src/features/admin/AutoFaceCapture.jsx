import React, { useEffect, useRef, useState } from 'react';
import Webcam from 'react-webcam';
import { Alert, Box, Button, LinearProgress, Typography } from '@mui/material';
import api from '../../api/axios';

const CHECK_EVERY_MS = 600;
const STRAIGHT = 0.2; // the head counts as straight up to this turn
const TURNED = 0.15; // and as turned to a side from this one

// Either side may come first, so a mirrored camera cannot leave the student stuck.
const STEPS = [
    { say: 'Look straight at the camera', fits: (turn) => Math.abs(turn) <= STRAIGHT },
    { say: 'Keep looking straight', fits: (turn) => Math.abs(turn) <= STRAIGHT },
    { say: 'Turn your head a little to one side', fits: (turn) => Math.abs(turn) >= TURNED },
    {
        say: 'Now a little to the other side',
        fits: (turn, side) => Math.abs(turn) >= TURNED && Math.sign(turn) !== side,
    },
    { say: 'Look straight once more', fits: (turn) => Math.abs(turn) <= STRAIGHT },
];

const PROBLEMS = {
    no_face: 'No face found. Sit in front of the camera.',
    too_far: 'Come closer to the camera.',
    many_faces: 'Only one person please.',
    not_clear: 'The face is not clear. Use more light and keep still.',
};

const toBlob = (picture) => fetch(picture).then((res) => res.blob());
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Takes the enrolment photos by itself and saves them after the last one.
const AutoFaceCapture = ({ studentId, studentName, replace, onBusyChange, onSaved }) => {
    const [phase, setPhase] = useState('idle'); // idle | capturing | saving | saved
    const [taken, setTaken] = useState(0);
    const [problem, setProblem] = useState('');
    const [error, setError] = useState('');
    const webcamRef = useRef(null);
    const runRef = useRef(0); // a new number stops the run before it

    useEffect(
        () => () => {
            runRef.current += 1;
        },
        [],
    );

    const stopWithError = (message) => {
        runRef.current += 1;
        setError(message);
        setPhase('idle');
    };

    const save = async (photos, replaceOld) => {
        setPhase('saving');
        onBusyChange(true);
        try {
            const formData = new FormData();
            formData.append('replace', String(replaceOld));
            photos.forEach((photo, i) => formData.append('files', photo, `auto_${i + 1}.jpg`));
            const res = await api.post(`/students/${studentId}/enroll`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            if (!res.data?.enrolled_count) throw new Error('nothing saved');
            setPhase('saved');
            onSaved();
        } catch (err) {
            const detail = err.response?.data?.detail;
            stopWithError(typeof detail === 'string' ? detail : 'The face could not be saved. Please try again.');
        } finally {
            onBusyChange(false);
        }
    };

    const start = async (replaceOld) => {
        runRef.current += 1;
        const run = runRef.current;
        const photos = [];
        let side = 0;
        setTaken(0);
        setProblem('');
        setError('');
        setPhase('capturing');

        while (photos.length < STEPS.length) {
            await wait(CHECK_EVERY_MS);
            if (runRef.current !== run) return;
            const picture = webcamRef.current?.getScreenshot();
            if (!picture) continue; // the camera is still starting
            try {
                const photo = await toBlob(picture);
                const formData = new FormData();
                formData.append('file', photo, 'frame.jpg');
                const { data } = await api.post('/students/face-check', formData, {
                    headers: { 'Content-Type': 'multipart/form-data' },
                });
                if (runRef.current !== run) return;
                setProblem(PROBLEMS[data.status] || '');
                if (data.status !== 'ok' || !STEPS[photos.length].fits(data.turn, side)) continue;
                if (photos.length === 2) side = Math.sign(data.turn);
                photos.push(photo);
                setTaken(photos.length);
            } catch (err) {
                if (runRef.current !== run) return;
                const detail = err.response?.data?.detail;
                stopWithError(typeof detail === 'string' ? detail : 'Could not check the picture. Please try again.');
                return;
            }
        }
        await save(photos, replaceOld);
    };

    if (phase === 'saved') {
        return (
            <Alert
                severity="success"
                action={
                    <Button color="inherit" size="small" onClick={() => start(true)}>
                        Retake
                    </Button>
                }
            >
                Face saved{studentName ? ` for ${studentName}` : ''}. Retake replaces all saved face data of this
                student.
            </Alert>
        );
    }

    return (
        <Box>
            {error && (
                <Alert severity="error" sx={{ mb: 2 }}>
                    {error}
                </Alert>
            )}
            {phase === 'idle' ? (
                <>
                    <Typography sx={{ mb: 2 }}>
                        The camera takes {STEPS.length} photos of <strong>{studentName || 'the student'}</strong> by
                        itself and saves the face. The photos are not kept.
                    </Typography>
                    <Button variant="contained" fullWidth onClick={() => start(replace)}>
                        Start
                    </Button>
                </>
            ) : (
                <>
                    <Box role="status" sx={{ mb: 1.5, textAlign: 'center' }}>
                        <Typography variant="h6" component="p">
                            {phase === 'saving' ? 'Saving...' : STEPS[Math.min(taken, STEPS.length - 1)].say}
                        </Typography>
                        <Typography variant="body2" color={problem ? 'warning.dark' : 'text.secondary'}>
                            {problem || `Photo ${taken} of ${STEPS.length} taken`}
                        </Typography>
                    </Box>
                    <LinearProgress
                        variant="determinate"
                        aria-label="Photos taken"
                        value={(taken / STEPS.length) * 100}
                        sx={{ mb: 1.5 }}
                    />
                    <Webcam
                        ref={webcamRef}
                        audio={false}
                        screenshotFormat="image/jpeg"
                        forceScreenshotSourceSize
                        width="100%"
                        videoConstraints={{ facingMode: 'user' }}
                        onUserMediaError={() =>
                            stopWithError('The camera did not open. Allow the camera in the browser, or upload photos.')
                        }
                        style={{ borderRadius: 8 }}
                    />
                    {phase === 'capturing' && (
                        <Button
                            fullWidth
                            sx={{ mt: 1 }}
                            onClick={() => {
                                runRef.current += 1;
                                setPhase('idle');
                            }}
                        >
                            Stop
                        </Button>
                    )}
                </>
            )}
        </Box>
    );
};

export default AutoFaceCapture;
