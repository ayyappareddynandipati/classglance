import { useEffect, useImperativeHandle, useRef } from 'react';
import Webcam from 'react-webcam';
import { Box, Typography } from '@mui/material';
import VideocamOff from '@mui/icons-material/VideocamOff';
import { drawFaceBoxes } from '../../utils/faceBoxes';

// Small faces at the back of a class lose too much detail below this.
const JPEG_QUALITY = 0.92;
const FILL = { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' };

/**
 * The camera, or the chosen `photo`, with a box around every face.
 * `ref` gives capture(), which resolves to a JPEG of the camera, or null when there is no picture.
 */
const CameraFeed = ({ ref, isActive, photo, faces, exactCameraId, onCameraReady }) => {
    const webcamRef = useRef(null);
    const photoRef = useRef(null);
    const canvasRef = useRef(null);

    useImperativeHandle(ref, () => ({
        // Straight from the canvas to a file, without a long base64 text in between.
        capture: () =>
            new Promise((resolve) => {
                const picture = webcamRef.current?.getCanvas?.();
                if (picture) picture.toBlob(resolve, 'image/jpeg', JPEG_QUALITY);
                else resolve(null);
            }),
    }));

    const draw = () => {
        const source = photo ? photoRef.current : webcamRef.current?.video;
        drawFaceBoxes(canvasRef.current, source, faces, Boolean(photo));
    };
    useEffect(draw, [faces, photo, isActive]);

    return (
        <Box
            sx={{
                position: 'relative',
                backgroundColor: '#14161a',
                borderRadius: '8px',
                overflow: 'hidden',
                aspectRatio: '16/9',
            }}
        >
            {photo ? (
                <img
                    ref={photoRef}
                    src={photo}
                    alt="Class photo being checked"
                    style={{ ...FILL, objectFit: 'contain' }}
                    onLoad={draw}
                />
            ) : isActive ? (
                <Webcam
                    key={exactCameraId}
                    ref={webcamRef}
                    audio={false}
                    forceScreenshotSourceSize
                    onUserMedia={onCameraReady}
                    videoConstraints={exactCameraId ? { deviceId: { exact: exactCameraId } } : undefined}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
            ) : (
                <Box
                    sx={{
                        width: '100%',
                        height: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 1,
                        color: 'rgba(255, 255, 255, 0.72)',
                        px: 2,
                        textAlign: 'center',
                    }}
                >
                    <VideocamOff sx={{ fontSize: 36, opacity: 0.7 }} />
                    <Typography variant="body2">Camera is off. Click Start Session to begin live tracking.</Typography>
                </Box>
            )}
            <canvas ref={canvasRef} aria-hidden="true" style={{ ...FILL, pointerEvents: 'none' }} />
        </Box>
    );
};

export default CameraFeed;
