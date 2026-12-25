import { useCallback, useEffect, useState } from 'react';

const DEFAULT_CAMERA = { deviceId: 'default', label: 'Default Camera' };

/** The list of cameras and the one in use. */
export default function useCameras() {
    const [cameras, setCameras] = useState([DEFAULT_CAMERA]);
    const [cameraId, setCameraId] = useState(DEFAULT_CAMERA.deviceId);
    // Only a camera the teacher chose is asked for by id. Asking for the default one by its id, once
    // the browser tells it, would restart the running camera.
    const [pickedId, setPickedId] = useState(null);

    /** `stream` is the running camera, when there is one. */
    const refreshCameras = useCallback(async (stream) => {
        const inUse = stream?.getVideoTracks?.()[0]?.getSettings?.().deviceId;
        if (!navigator.mediaDevices?.enumerateDevices) return;
        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            const found = devices.filter((device) => device.kind === 'videoinput');
            const list = found.map((camera, i) => ({
                deviceId: camera.deviceId || `default-${i}`,
                label: camera.label || (found.length === 1 ? DEFAULT_CAMERA.label : `Camera ${i + 1}`),
            }));
            if (list.length === 0) list.push(DEFAULT_CAMERA);
            const known = (id) => list.some((camera) => camera.deviceId === id);
            setCameras(list);
            setCameraId((prev) => [inUse, prev].find(known) || list[0].deviceId);
            setPickedId((prev) => (known(prev) ? prev : null));
        } catch {
            // Camera permission may not be granted yet
        }
    }, []);

    useEffect(() => {
        const refresh = () => refreshCameras();
        refresh();
        navigator.mediaDevices?.addEventListener?.('devicechange', refresh);
        return () => navigator.mediaDevices?.removeEventListener?.('devicechange', refresh);
    }, [refreshCameras]);

    const pickCamera = (id) => {
        setCameraId(id);
        setPickedId(id);
    };

    return {
        cameras,
        cameraId,
        pickCamera,
        refreshCameras,
        exactCameraId: pickedId && !pickedId.startsWith('default') ? pickedId : null,
    };
}
