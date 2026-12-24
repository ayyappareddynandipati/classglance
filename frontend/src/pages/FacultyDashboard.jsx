import React, { useState, useRef, useEffect } from 'react';
import Webcam from 'react-webcam';
import api from '../api/axios';
import {
    Alert,
    Box,
    Button,
    Typography,
    Container,
    Paper,
    List,
    ListItem,
    ListItemText,
    Chip,
    Card,
    CardContent,
    IconButton,
    Divider,
    Menu,
    MenuItem,
    Select,
    InputLabel,
    FormControl,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Tabs,
    Tab,
    TextField,
    Autocomplete,
    Tooltip,
    Switch,
    FormControlLabel,
} from '@mui/material';
import {
    PlayArrow,
    Stop,
    Download,
    MoreVert,
    CloudUpload,
    History,
    BarChart,
    AssignmentTurnedIn,
    VideocamOff,
    ArrowBack,
} from '@mui/icons-material';
import Navbar from '../components/layout/Navbar';
import { useAuth } from '../context/AuthContext';
import PageHeader from '../components/layout/PageHeader';
import EmptyState from '../components/common/EmptyState';
import PastSessionsTab from '../features/faculty/PastSessionsTab';
import FacultyAnalyticsTab from '../features/faculty/AnalyticsTab';
import RequestsTab from '../features/faculty/RequestsTab';
import SessionSummaryDialog from '../features/faculty/SessionSummaryDialog';
import UnsureFaces from '../features/faculty/UnsureFaces';
import { addToPreview } from '../features/faculty/demoPreview';
import { alertError } from '../utils/apiError';
import { getLast30DaysRange } from '../utils/dateRange';
import useAutoLoad from '../hooks/useAutoLoad';
import usePageTitle from '../hooks/usePageTitle';
import { formatDateTime } from '../utils/formatDateTime';
import { DEFAULT_THRESHOLD, isValidThreshold } from '../utils/formRules';

const ImageInput = ({ onChange }) => (
    <input
        type="file"
        hidden
        accept="image/*"
        onChange={(event) => {
            onChange(event);
            event.target.value = ''; // so the same photo can be chosen again
        }}
    />
);

const getDefaultHistoryFilters = () => ({
    section_id: '',
    ...getLast30DaysRange(),
});

const getEmployeeSectionSlots = (sectionId, slots, username) =>
    (slots || []).filter(
        (slot) =>
            Number(slot.section_id) === Number(sectionId) &&
            (!username || !slot.faculty_username || slot.faculty_username === username),
    );

const pickDefaultSubjectForSection = (sectionId, slots, username) => {
    const sectionSlots = getEmployeeSectionSlots(sectionId, slots, username);
    if (sectionSlots.length === 0) return '';
    const todayName = new Date().toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
    const todaySlot = sectionSlots.find((slot) => (slot.day_of_week || '').toLowerCase() === todayName);
    return (todaySlot || sectionSlots[0]).subject || '';
};

const FacultyDashboard = () => {
    usePageTitle('Faculty dashboard');
    const { user } = useAuth();
    const [isSessionActive, setIsSessionActive] = useState(false);
    const [sessionId, setSessionId] = useState(null);
    const [logs, setLogs] = useState([]);
    const [detectedFaces, setDetectedFaces] = useState([]);
    const [unsureFaces, setUnsureFaces] = useState([]); // [{ student, photo }] waiting for Yes or No
    const [sessionTime, setSessionTime] = useState(0);
    const [anchorEl, setAnchorEl] = useState(null);
    const [uploadedImageSrc, setUploadedImageSrc] = useState(null); // Added state for image preview
    // Live demo: recognition runs as a preview that saves nothing.
    const isDemo = Boolean(user?.readOnly);
    const [demoPreview, setDemoPreview] = useState(null); // { rows, others }, see demoPreview.js
    const [photoBusy, setPhotoBusy] = useState(false); // a chosen photo is being checked
    const [sections, setSections] = useState([]);
    const [selectedSection, setSelectedSection] = useState('');
    const [summaryOpen, setSummaryOpen] = useState(false);
    const [sessionSummary, setSessionSummary] = useState(null);
    const [summaryFilter, setSummaryFilter] = useState('absent');
    const [isCompletingSession, setIsCompletingSession] = useState(false);
    const [activeTab, setActiveTab] = useState(0);
    const [sidePanelView, setSidePanelView] = useState('attendance');
    const [pastSessions, setPastSessions] = useState([]);
    const [historyFilters, setHistoryFilters] = useState(getDefaultHistoryFilters);
    const [historyLogsOpen, setHistoryLogsOpen] = useState(false);
    const [historySessionLogs, setHistorySessionLogs] = useState([]);
    const [selectedHistorySession, setSelectedHistorySession] = useState(null);
    const [subject, setSubject] = useState('');
    const [requireLiveness, setRequireLiveness] = useState(false);
    const [cameras, setCameras] = useState([{ deviceId: 'default', label: 'Default Camera' }]);
    const [selectedCameraId, setSelectedCameraId] = useState('default');
    // Only a camera the teacher chose is asked for by id. Asking for the default one by its id, once
    // the browser tells it, would restart the running camera.
    const [pickedCameraId, setPickedCameraId] = useState(null);
    const [cameraMountKey, setCameraMountKey] = useState(0);
    const [sectionStudents, setSectionStudents] = useState([]);
    const [manualStudentId, setManualStudentId] = useState('');
    const [manualStatus, setManualStatus] = useState('Present');
    const [analyticsData, setAnalyticsData] = useState({ threshold: 75, students: [], defaulters_count: 0 });
    const [analyticsSectionId, setAnalyticsSectionId] = useState('');
    const [analyticsThreshold, setAnalyticsThreshold] = useState(DEFAULT_THRESHOLD);
    const [isSendingAlerts, setIsSendingAlerts] = useState(false);
    const [captureIntervalMs, setCaptureIntervalMs] = useState(1000);
    const [autoPauseComplete, setAutoPauseComplete] = useState(true);
    const [autoPausedNotice, setAutoPausedNotice] = useState(false);
    const [timetableSlots, setTimetableSlots] = useState([]);
    const [requestsList, setRequestsList] = useState([]);

    const rejectedStudentIdsRef = useRef(new Set()); // answered No in this session
    const webcamRef = useRef(null);
    const canvasRef = useRef(null);
    const uploadedImgRef = useRef(null);
    const intervalRef = useRef(null);
    const timerRef = useRef(null);
    const recognitionsRef = useRef(0); // pictures waiting for an answer
    const photoRunRef = useRef(0); // changes when an answer to an older photo must be ignored
    const photoBusyRef = useRef(false);
    const markingRef = useRef(new Set()); // manual changes being saved
    const logsAskedRef = useRef(0);
    const logsShownRef = useRef(0);
    const historyAskedRef = useRef(0);
    const isSessionActiveRef = useRef(false);
    const sessionIdRef = useRef(null);
    const sectionIdRef = useRef(selectedSection);
    const subjectRef = useRef(subject);
    const requireLivenessRef = useRef(requireLiveness);

    // Keep refs in sync with state so interval callbacks always read the latest values
    useEffect(() => {
        isSessionActiveRef.current = isSessionActive;
    }, [isSessionActive]);
    useEffect(() => {
        sessionIdRef.current = sessionId;
    }, [sessionId]);
    useEffect(() => {
        sectionIdRef.current = selectedSection;
    }, [selectedSection]);
    useEffect(() => {
        subjectRef.current = subject;
    }, [subject]);
    useEffect(() => {
        requireLivenessRef.current = requireLiveness;
    }, [requireLiveness]);

    const refreshCameras = async (stream) => {
        const inUse = stream?.getVideoTracks?.()[0]?.getSettings?.().deviceId;
        if (!navigator.mediaDevices?.enumerateDevices) return;
        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            const videoDevices = devices.filter((d) => d.kind === 'videoinput');
            if (videoDevices.length === 0) {
                setCameras([{ deviceId: 'default', label: 'Default Camera' }]);
                setSelectedCameraId('default');
                return;
            }
            const normalized = videoDevices.map((cam, idx) => ({
                deviceId: cam.deviceId || `default-${idx}`,
                label: cam.label || (videoDevices.length === 1 ? 'Default Camera' : `Camera ${idx + 1}`),
            }));
            setCameras(normalized);
            const known = (id) => normalized.some((cam) => cam.deviceId === id);
            setSelectedCameraId((prev) => [inUse, prev].find(known) || normalized[0].deviceId);
            setPickedCameraId((prev) => (known(prev) ? prev : null));
        } catch {
            // Camera permission may not be granted yet
        }
    };

    useEffect(() => {
        const init = async () => {
            try {
                const [secRes, stuRes, ttRes] = await Promise.all([
                    api.get('/sections/'),
                    api.get('/students/'),
                    api.get('/timetable/'),
                ]);
                const loadedSections = secRes.data || [];
                const loadedSlots = ttRes.data || [];
                setSections(loadedSections);
                setSectionStudents(stuRes.data || []);
                setTimetableSlots(loadedSlots);
                if (loadedSections.length > 0) {
                    const firstId = loadedSections[0].id;
                    setSelectedSection(firstId);
                    setAnalyticsSectionId(firstId);
                    const suggestedSubject = pickDefaultSubjectForSection(firstId, loadedSlots, user?.username);
                    if (suggestedSubject) {
                        setSubject((prev) => prev || suggestedSubject);
                    }
                    if (loadedSections.length === 1) {
                        setHistoryFilters((prev) => ({
                            ...prev,
                            section_id: prev.section_id || firstId,
                        }));
                    }
                }
            } catch (err) {
                console.error('Failed to fetch sections', err);
            }
            refreshCameras();
        };
        init();
        navigator.mediaDevices?.addEventListener?.('devicechange', refreshCameras);
        return () => {
            navigator.mediaDevices?.removeEventListener?.('devicechange', refreshCameras);
            if (intervalRef.current) clearInterval(intervalRef.current);
            if (timerRef.current) clearInterval(timerRef.current);
        };
    }, [user?.username]);

    useEffect(() => {
        if (isSessionActive && !uploadedImageSrc) {
            timerRef.current = setInterval(() => {
                setSessionTime((prev) => prev + 1);
            }, 1000);
        } else {
            if (timerRef.current) {
                clearInterval(timerRef.current);
            }
            if (!isSessionActive) setSessionTime(0);
        }
        return () => {
            if (timerRef.current) {
                clearInterval(timerRef.current);
            }
        };
    }, [isSessionActive, uploadedImageSrc]);

    /** False once the session was stopped or another one started: its late answers must be ignored. */
    const isCurrent = (id) => isSessionActiveRef.current && sessionIdRef.current === id;

    const clearFaceBoxes = () => {
        const canvas = canvasRef.current;
        canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    };

    /** Forget the photo on the screen and ignore an answer that is still on its way. */
    const dropPhoto = () => {
        photoRunRef.current += 1;
        photoBusyRef.current = false;
        setPhotoBusy(false);
        setUploadedImageSrc(null);
        setDetectedFaces([]);
        clearFaceBoxes();
    };

    const clearPreview = () => {
        dropPhoto();
        setDemoPreview(null);
    };

    const resetUnsureFaces = () => {
        rejectedStudentIdsRef.current = new Set();
        setUnsureFaces([]);
    };

    // Queue the faces the teacher should check. A question keeps its first picture, so the face
    // cannot change just before the teacher clicks. Returns the faces without the ones already
    // answered No.
    const collectUnsureFaces = (faces, forSessionId) => {
        const open = faces.map((face) =>
            face.suggestion && rejectedStudentIdsRef.current.has(face.suggestion.student.id)
                ? { ...face, suggestion: null }
                : face,
        );
        if (isCurrent(forSessionId)) {
            setUnsureFaces((prev) => {
                const asked = new Set(prev.map((item) => item.student.id));
                const added = open
                    .filter((face) => face.suggestion && !asked.has(face.suggestion.student.id))
                    .map((face) => face.suggestion);
                return added.length ? [...prev, ...added] : prev;
            });
        }
        return open;
    };

    const removeUnsureFace = (student) =>
        setUnsureFaces((prev) => prev.filter((item) => item.student.id !== student.id));

    const confirmUnsureFace = async (student) => {
        const saved = await handleManualMark(null, null, student.id, 'Present');
        if (saved) removeUnsureFace(student);
    };

    const rejectUnsureFace = (student) => {
        rejectedStudentIdsRef.current.add(student.id);
        removeUnsureFace(student);
    };

    const startSession = (overrideSectionId = null, overrideSubject = null) => {
        if (isSessionActiveRef.current || isCompletingSession) return;
        const sid = new Date().toISOString();
        if (overrideSectionId) {
            setSelectedSection(overrideSectionId);
            sectionIdRef.current = overrideSectionId;
        }
        if (overrideSubject !== null) {
            setSubject(overrideSubject);
            subjectRef.current = overrideSubject;
        }
        setSessionId(sid);
        sessionIdRef.current = sid;
        isSessionActiveRef.current = true;
        setIsSessionActive(true);
        setAutoPausedNotice(false);
        setLogs([]);
        setSidePanelView('attendance');
        clearPreview();
        resetUnsureFaces();
        if (intervalRef.current) clearInterval(intervalRef.current);
        intervalRef.current = setInterval(captureAndSend, captureIntervalMs);
    };

    const stopSession = async () => {
        if (!isSessionActiveRef.current) return;
        // Remember what ends here: the waiting below takes time.
        const endedSessionId = sessionIdRef.current;
        const endedSectionId = sectionIdRef.current;
        const endedSubject = subjectRef.current;
        const mustComplete = Boolean(endedSessionId && endedSectionId && !isDemo);

        isSessionActiveRef.current = false;
        setIsSessionActive(false);
        setIsCompletingSession(mustComplete);
        dropPhoto();
        resetUnsureFaces();
        if (intervalRef.current) {
            clearInterval(intervalRef.current);
            intervalRef.current = null;
        }
        if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
        }
        const mediaStream = webcamRef.current?.video?.srcObject;
        if (mediaStream?.getTracks) {
            mediaStream.getTracks().forEach((track) => track.stop());
        }

        if (!mustComplete) return;
        // The last picture must be saved before the others are marked absent.
        while (recognitionsRef.current > 0) {
            await new Promise((resolve) => setTimeout(resolve, 100));
        }

        try {
            await fetchLogs(endedSessionId);
            const formData = new FormData();
            formData.append('section_id', endedSectionId);
            if (endedSubject) {
                formData.append('subject', endedSubject);
            }
            const response = await api.post(`/attendance/session/${endedSessionId}/complete`, formData);
            const summaryPayload = {
                ...response.data,
                session_id: endedSessionId,
                section_id: Number(endedSectionId),
                subject: endedSubject,
            };
            setSessionSummary(summaryPayload);
            setSummaryFilter((summaryPayload.absent_students?.length || 0) > 0 ? 'absent' : 'present');
            setSummaryOpen(true);
        } catch (error) {
            console.error('Failed to complete session', error);
            alertError(
                error,
                'The session was stopped, but the absent students could not be marked. Open Past Sessions to check it.',
            );
        } finally {
            setIsCompletingSession(false);
        }
    };

    const captureAndSend = async () => {
        const currentSessionId = sessionIdRef.current;
        if (!isCurrent(currentSessionId) || recognitionsRef.current > 0) return;
        const imageSrc = webcamRef.current?.getScreenshot(); // no camera while a photo is shown
        if (!imageSrc) return;

        recognitionsRef.current += 1;
        try {
            const blob = await fetch(imageSrc).then((res) => res.blob());
            if (!isCurrent(currentSessionId)) return;

            const formData = new FormData();
            formData.append('file', blob, 'frame.jpg');
            if (!isDemo) {
                formData.append('session_id', currentSessionId);
                formData.append('section_id', sectionIdRef.current);
                if (subjectRef.current) {
                    formData.append('subject', subjectRef.current);
                }
                formData.append('require_liveness', String(requireLivenessRef.current));
            }
            const response = await api.post(isDemo ? '/attendance/demo-preview' : '/attendance/recognize', formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            if (!isCurrent(currentSessionId)) return;

            let faces = response.data.faces || [];
            if (isDemo) {
                setDemoPreview((prev) => addToPreview(prev, faces, false));
            } else {
                faces = collectUnsureFaces(faces, currentSessionId);
                fetchLogs(currentSessionId);
            }
            setDetectedFaces(faces);
            drawBoundingBoxes(faces);
        } catch (error) {
            console.error('Recognition failed', error);
        } finally {
            recognitionsRef.current -= 1;
        }
    };

    /**
     * Show one photo and send it to be checked. One photo at a time. `getImage` gives the picture,
     * `send` gets it and returns the found faces. A photo that was dropped meanwhile is ignored.
     */
    const checkPhoto = async (getImage, send) => {
        if (photoBusyRef.current) return;
        photoRunRef.current += 1;
        const run = photoRunRef.current;
        const isLatest = () => run === photoRunRef.current;
        photoBusyRef.current = true;
        setPhotoBusy(true);
        recognitionsRef.current += 1;
        try {
            const image = await getImage();
            if (!isLatest()) return;
            const reader = new FileReader();
            reader.onload = (e) => {
                if (isLatest()) setUploadedImageSrc(e.target.result);
            };
            reader.readAsDataURL(image);

            const faces = await send(image, isLatest);
            if (!isLatest()) return;
            setDetectedFaces(faces);
            // Wait a moment, so the picture is on the screen before the boxes are drawn.
            setTimeout(() => {
                if (isLatest()) drawBoundingBoxes(faces, true);
            }, 100);
        } catch (error) {
            console.error('The photo could not be checked', error);
            if (isLatest()) alertError(error, 'The photo could not be checked. Please try again.');
        } finally {
            recognitionsRef.current -= 1;
            if (isLatest()) {
                photoBusyRef.current = false;
                setPhotoBusy(false);
            }
        }
    };

    const checkDemoPhoto = (getImage, filename) =>
        checkPhoto(getImage, async (image, isLatest) => {
            const formData = new FormData();
            formData.append('file', image, filename);
            const response = await api.post('/attendance/demo-preview', formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            const faces = response.data.faces || [];
            if (isLatest()) setDemoPreview(addToPreview(null, faces, true));
            return faces;
        });

    const handleSamplePhoto = () => {
        if (isSessionActiveRef.current) return;
        checkDemoPhoto(async () => {
            const res = await fetch('/demo/class-photo.jpg');
            if (!res.ok) throw new Error(`Sample photo: ${res.status}`);
            return res.blob();
        }, 'class-photo.jpg');
    };

    const handleImageUpload = async (event) => {
        const file = event.target.files[0];
        if (!file || photoBusyRef.current) return;

        if (isDemo) {
            checkDemoPhoto(async () => file, file.name);
            return;
        }

        // If session not started, start a dummy one for tracking
        let currentSessionId = sessionIdRef.current;
        if (!isSessionActiveRef.current) {
            currentSessionId = new Date().toISOString();
            setSessionId(currentSessionId);
            sessionIdRef.current = currentSessionId;
            isSessionActiveRef.current = true;
            setIsSessionActive(true);
            setLogs([]);
            setDetectedFaces([]);
            resetUnsureFaces();
            if (intervalRef.current) {
                clearInterval(intervalRef.current);
                intervalRef.current = null;
            }
        }

        checkPhoto(
            async () => file,
            async () => {
                const formData = new FormData();
                formData.append('file', file);
                formData.append('session_id', currentSessionId);
                formData.append('section_id', selectedSection);
                if (subject) {
                    formData.append('subject', subject);
                }
                const response = await api.post('/attendance/recognize', formData, {
                    headers: { 'Content-Type': 'multipart/form-data' },
                });
                fetchLogs(currentSessionId);
                return collectUnsureFaces(response.data.faces || [], currentSessionId);
            },
        );
    };

    const drawBoundingBoxes = (faces, isImagePreview = false) => {
        const sourceElement = isImagePreview ? uploadedImgRef.current : webcamRef.current?.video;
        const canvas = canvasRef.current;
        if (!sourceElement || !canvas) return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const cw = sourceElement.clientWidth || sourceElement.videoWidth || 640;
        const ch = sourceElement.clientHeight || sourceElement.videoHeight || 360;
        canvas.width = cw;
        canvas.height = ch;
        ctx.clearRect(0, 0, cw, ch);

        let scaleX = 1;
        let scaleY = 1;
        let offsetX = 0;
        let offsetY = 0;

        if (isImagePreview) {
            const nw = sourceElement.naturalWidth || cw;
            const nh = sourceElement.naturalHeight || ch;
            const scale = Math.min(cw / nw, ch / nh);
            scaleX = scale;
            scaleY = scale;
            offsetX = (cw - nw * scale) / 2;
            offsetY = (ch - nh * scale) / 2;
        } else if (sourceElement.videoWidth && sourceElement.videoHeight) {
            const scale = Math.max(cw / sourceElement.videoWidth, ch / sourceElement.videoHeight);
            scaleX = scale;
            scaleY = scale;
            offsetX = (cw - sourceElement.videoWidth * scale) / 2;
            offsetY = (ch - sourceElement.videoHeight * scale) / 2;
        }

        faces.forEach((face) => {
            if (!face.bbox) return;
            const [bx, by, bw, bh] = face.bbox;
            const x = offsetX + bx * scaleX;
            const y = offsetY + by * scaleY;
            const w = bw * scaleX;
            const h = bh * scaleY;

            const color =
                face.status === 'Identified'
                    ? '#22c55e'
                    : face.status === 'LivenessPending' || face.suggestion
                      ? '#d97706'
                      : '#ef4444';
            const corner = Math.max(10, Math.min(18, Math.min(w, h) * 0.22));

            ctx.strokeStyle = color;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(x, y + corner);
            ctx.lineTo(x, y);
            ctx.lineTo(x + corner, y);
            ctx.moveTo(x + w - corner, y);
            ctx.lineTo(x + w, y);
            ctx.lineTo(x + w, y + corner);
            ctx.moveTo(x + w, y + h - corner);
            ctx.lineTo(x + w, y + h);
            ctx.lineTo(x + w - corner, y + h);
            ctx.moveTo(x + corner, y + h);
            ctx.lineTo(x, y + h);
            ctx.lineTo(x, y + h - corner);
            ctx.stroke();

            const faceLabel =
                face.status === 'Identified'
                    ? `${face.name || face.student?.name || 'Unknown'}${face.roll_number || face.student?.roll_number ? ` (${face.roll_number || face.student?.roll_number})` : ''}`
                    : face.status === 'LivenessPending'
                      ? 'Blink or move slightly'
                      : face.suggestion
                        ? `Not sure: ${face.suggestion.student.name}?`
                        : face.too_small
                          ? 'Too far - move closer'
                          : 'Unknown';

            ctx.font = '500 12px "IBM Plex Mono", monospace';
            const textWidth = ctx.measureText(faceLabel).width;
            const labelH = 22;
            const labelY = Math.max(4, y - labelH - 4);
            ctx.fillStyle = color;
            ctx.fillRect(x, labelY, textWidth + 12, labelH);

            ctx.fillStyle = '#ffffff';
            ctx.fillText(faceLabel, x + 6, labelY + 15);
        });
    };

    /** Load the log of the session on the screen. An older, slower answer never replaces a newer one. */
    const fetchLogs = async (forSessionId) => {
        logsAskedRef.current += 1;
        const asked = logsAskedRef.current;
        try {
            const response = await api.get(`/attendance/logs/${forSessionId}`);
            if (forSessionId !== sessionIdRef.current || asked < logsShownRef.current) return;
            logsShownRef.current = asked;
            setLogs(response.data);
        } catch (error) {
            console.error('Failed to fetch logs', error);
        }
    };

    const downloadReport = async (format, overrideSessionId = null) => {
        const targetSessionId = overrideSessionId || sessionId;
        if (!targetSessionId) return;
        try {
            const response = await api.get(`/attendance/export/${targetSessionId}?format=${format}`, {
                responseType: 'blob',
            });

            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `attendance_${targetSessionId}.${format === 'excel' ? 'xlsx' : 'csv'}`);
            document.body.appendChild(link);
            link.click();
            link.remove();
        } catch (error) {
            console.error('Download failed', error);
            alertError(error, 'Failed to download report');
        }
        handleCloseMenu();
    };

    const fetchPastSessions = async (filters, isLatest) => {
        try {
            const params = {};
            if (filters.section_id) params.section_id = filters.section_id;
            if (filters.start_date) params.start_date = filters.start_date;
            if (filters.end_date) params.end_date = filters.end_date;
            const res = await api.get('/attendance/sessions', { params });
            if (isLatest()) setPastSessions(res.data || []);
        } catch (error) {
            console.error('Failed to fetch past sessions', error);
        }
    };
    useAutoLoad({ active: activeTab === 1, filters: historyFilters, load: fetchPastSessions });

    const openHistorySessionLogs = async (sessionItem) => {
        historyAskedRef.current += 1;
        const asked = historyAskedRef.current;
        try {
            const res = await api.get(`/attendance/logs/${sessionItem.session_id}`);
            if (asked !== historyAskedRef.current) return; // another class was opened meanwhile
            setSelectedHistorySession(sessionItem);
            setHistorySessionLogs(res.data || []);
            setHistoryLogsOpen(true);
        } catch (error) {
            console.error('Failed to fetch session logs', error);
            alertError(error, 'Failed to load session logs');
        }
    };

    const handleTabChange = (event, newValue) => {
        setActiveTab(newValue);
        if (newValue === 3) fetchRequests();
    };

    const fetchRequests = async () => {
        try {
            const res = await api.get('/attendance/requests');
            setRequestsList(res.data || []);
        } catch (error) {
            console.error('Failed to fetch requests', error);
        }
    };

    const handleReviewRequest = async (requestId, status) => {
        try {
            await api.put(`/attendance/requests/${requestId}`, { status });
            await fetchRequests();
        } catch (error) {
            alertError(error, 'Failed to update request');
        }
    };

    const downloadRegisterExcel = async () => {
        if (!analyticsSectionId) {
            alert('Select a section first');
            return;
        }
        try {
            const res = await api.get('/attendance/register', {
                params: { section_id: analyticsSectionId, format: 'excel' },
                responseType: 'blob',
            });
            const url = window.URL.createObjectURL(new Blob([res.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `register_section_${analyticsSectionId}.xlsx`);
            document.body.appendChild(link);
            link.click();
            link.remove();
        } catch (error) {
            alertError(error, 'No sessions found to export');
        }
    };

    const handleManualMark = async (
        overrideSessionId = null,
        overrideSectionId = null,
        studentId = null,
        status = null,
        sessionSubject = subject,
    ) => {
        const targetSessionId = overrideSessionId || sessionId;
        const targetSectionId = overrideSectionId || selectedSection;
        const targetStudentId = studentId || manualStudentId;
        const targetStatus = status || manualStatus;
        if (!targetSessionId || !targetSectionId || !targetStudentId) {
            alert('Select a student first');
            return false;
        }
        const change = `${targetSessionId} ${targetStudentId}`;
        if (markingRef.current.has(change)) return false; // a second click while it is being saved
        markingRef.current.add(change);
        try {
            await api.post('/attendance/manual', {
                session_id: targetSessionId,
                section_id: Number(targetSectionId),
                student_id: Number(targetStudentId),
                status: targetStatus,
                subject: sessionSubject || null,
            });
            if (targetSessionId === sessionIdRef.current) await fetchLogs(targetSessionId);
            if (selectedHistorySession && selectedHistorySession.session_id === targetSessionId) {
                const res = await api.get(`/attendance/logs/${targetSessionId}`);
                setHistorySessionLogs(res.data || []);
            }
            if (!studentId) setManualStudentId('');
            return true;
        } catch (error) {
            alertError(error, 'Failed to update attendance');
            return false;
        } finally {
            markingRef.current.delete(change);
        }
    };

    const handleSummaryAttendanceUpdate = async (student, newStatus) => {
        if (!sessionSummary) return false;
        const targetSessionId = sessionSummary.session_id || sessionId;
        const targetSectionId = sessionSummary.section_id || selectedSection;
        if (!targetSessionId || !targetSectionId) return false;

        const ok = await handleManualMark(
            targetSessionId,
            targetSectionId,
            student.id,
            newStatus,
            sessionSummary.subject,
        );
        if (!ok) return false;

        const isAttended = newStatus === 'Present' || newStatus === 'Late' || newStatus === 'Excused';
        setSessionSummary((prev) => {
            if (!prev) return prev;
            const cleanPresent = (prev.present_students || []).filter((s) => s.id !== student.id);
            const cleanAbsent = (prev.absent_students || []).filter((s) => s.id !== student.id);
            const updatedStudent = { ...student, status: newStatus };
            return {
                ...prev,
                present_students: isAttended ? [...cleanPresent, updatedStudent] : cleanPresent,
                absent_students: isAttended ? cleanAbsent : [...cleanAbsent, updatedStudent],
            };
        });
        return true;
    };

    const fetchAnalytics = async (params, isLatest) => {
        try {
            const res = await api.get('/attendance/analytics', { params });
            if (isLatest()) setAnalyticsData(res.data);
        } catch (error) {
            console.error('Failed to fetch analytics', error);
        }
    };
    useAutoLoad({
        active: activeTab === 2 && isValidThreshold(analyticsThreshold),
        filters: { threshold: Number(analyticsThreshold), section_id: analyticsSectionId || undefined },
        typed: 'threshold',
        load: fetchAnalytics,
    });

    const handleSendLowAttendanceAlerts = async () => {
        if (!analyticsSectionId) {
            alert('Select a section first');
            return;
        }
        try {
            setIsSendingAlerts(true);
            const res = await api.post('/attendance/alerts/low-attendance', {
                section_id: Number(analyticsSectionId),
                threshold: Number(analyticsThreshold),
            });
            alert(res.data?.message || 'Alerts queued');
        } catch (error) {
            alertError(error, 'Failed to send alerts');
        } finally {
            setIsSendingAlerts(false);
        }
    };

    const handleOpenMenu = (event) => {
        setAnchorEl(event.currentTarget);
    };

    const handleCloseMenu = () => {
        setAnchorEl(null);
    };

    const formatTime = (seconds) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    };

    const shownLogs = demoPreview ? demoPreview.rows : logs;
    const attendedLogs = shownLogs.filter(
        (log) => log.status === 'Present' || log.status === 'Late' || log.status === 'Excused',
    );
    const detectedStudentsList = Array.from(new Map(attendedLogs.map((log) => [log.student_id, log])).values());
    const uniqueStudents = detectedStudentsList.length;
    const totalLogsCount = demoPreview ? `${shownLogs.length} (preview)` : shownLogs.length;
    const sidePanelLogs = sidePanelView === 'detected' ? detectedStudentsList : shownLogs;
    const currentSectionStudents = sectionStudents.filter((s) => Number(s.section_id) === Number(selectedSection));
    const enrolledInSection = currentSectionStudents.filter((s) => (s.embeddings || []).length > 0).length;
    const employeeSectionSlots = getEmployeeSectionSlots(selectedSection, timetableSlots, user?.username);
    const subjectOptions = Array.from(new Set(employeeSectionSlots.map((slot) => slot.subject).filter(Boolean)));
    const myScheduledSlots = timetableSlots.filter(
        (slot) => !user?.username || !slot.faculty_username || slot.faculty_username === user.username,
    );

    useEffect(() => {
        if (
            isSessionActive &&
            !isDemo && // the demo marks nobody
            !uploadedImageSrc &&
            autoPauseComplete &&
            enrolledInSection > 0 &&
            uniqueStudents >= enrolledInSection
        ) {
            if (intervalRef.current) {
                clearInterval(intervalRef.current);
                intervalRef.current = null;
            }
            setAutoPausedNotice(true);
        }
    }, [isSessionActive, isDemo, uploadedImageSrc, autoPauseComplete, enrolledInSection, uniqueStudents]);

    return (
        <Box sx={{ minHeight: '100vh', backgroundColor: 'background.default' }}>
            <Navbar title="Faculty Dashboard" />

            <PageHeader title="Attendance Session" subtitle="Real-time face recognition attendance tracking" />

            <Container maxWidth="xl" sx={{ py: 4 }}>
                <Paper elevation={1} sx={{ mb: 3, borderRadius: '12px' }}>
                    <Tabs
                        value={activeTab}
                        onChange={handleTabChange}
                        variant="scrollable"
                        scrollButtons="auto"
                        sx={{ borderBottom: 1, borderColor: 'divider' }}
                    >
                        <Tab label="Live Session" icon={<PlayArrow />} iconPosition="start" />
                        <Tab label="Past Sessions" icon={<History />} iconPosition="start" />
                        <Tab label="Analytics" icon={<BarChart />} iconPosition="start" />
                        <Tab label="Requests" icon={<AssignmentTurnedIn />} iconPosition="start" />
                    </Tabs>
                </Paper>

                {activeTab === 0 && (
                    <>
                        {/* Stats Cards */}
                        <Box
                            sx={{
                                display: 'grid',
                                gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' },
                                gap: 2.5,
                                mb: 3,
                            }}
                        >
                            <Card>
                                <CardContent sx={{ p: 3 }}>
                                    <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                                        Session Duration
                                    </Typography>
                                    <Typography
                                        variant="h3"
                                        sx={{
                                            fontWeight: 500,
                                            fontFamily: "'IBM Plex Mono', monospace",
                                            fontVariantNumeric: 'tabular-nums',
                                            color: 'text.primary',
                                        }}
                                    >
                                        {formatTime(sessionTime)}
                                    </Typography>
                                </CardContent>
                            </Card>

                            <Card
                                role="button"
                                tabIndex={0}
                                aria-pressed={sidePanelView === 'detected'}
                                aria-label="View Students Detected list"
                                onClick={() =>
                                    setSidePanelView((prev) => (prev === 'detected' ? 'attendance' : 'detected'))
                                }
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        setSidePanelView((prev) => (prev === 'detected' ? 'attendance' : 'detected'));
                                    }
                                }}
                                sx={{
                                    cursor: 'pointer',
                                    border: sidePanelView === 'detected' ? '2px solid' : undefined,
                                    borderColor: sidePanelView === 'detected' ? 'success.main' : undefined,
                                }}
                            >
                                <CardContent sx={{ p: 3 }}>
                                    <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                                        Students Detected
                                    </Typography>
                                    <Typography
                                        variant="h3"
                                        sx={{
                                            fontWeight: 500,
                                            fontVariantNumeric: 'tabular-nums',
                                            color: 'success.main',
                                        }}
                                    >
                                        {uniqueStudents}
                                    </Typography>
                                </CardContent>
                            </Card>

                            <Card
                                role="button"
                                tabIndex={0}
                                aria-pressed={sidePanelView === 'total'}
                                aria-label="View Total Logs list"
                                onClick={() => setSidePanelView((prev) => (prev === 'total' ? 'attendance' : 'total'))}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        setSidePanelView((prev) => (prev === 'total' ? 'attendance' : 'total'));
                                    }
                                }}
                                sx={{
                                    cursor: 'pointer',
                                    border: sidePanelView === 'total' ? '2px solid' : undefined,
                                    borderColor: sidePanelView === 'total' ? 'primary.main' : undefined,
                                }}
                            >
                                <CardContent sx={{ p: 3 }}>
                                    <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                                        Total Logs
                                    </Typography>
                                    <Typography
                                        variant="h3"
                                        sx={{
                                            fontWeight: 500,
                                            fontVariantNumeric: 'tabular-nums',
                                            color: 'primary.main',
                                        }}
                                    >
                                        {totalLogsCount}
                                    </Typography>
                                </CardContent>
                            </Card>

                            <Card>
                                <CardContent sx={{ p: 3 }}>
                                    <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                                        Session Status
                                    </Typography>
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 34 }}>
                                        <Box
                                            sx={{
                                                width: 8,
                                                height: 8,
                                                borderRadius: '50%',
                                                bgcolor: isSessionActive ? 'success.main' : 'text.disabled',
                                            }}
                                        />
                                        <Typography variant="h5" sx={{ fontWeight: 500, color: 'text.primary' }}>
                                            {isSessionActive ? 'Active' : 'Inactive'}
                                        </Typography>
                                    </Box>
                                </CardContent>
                            </Card>
                        </Box>

                        <Box
                            sx={{
                                display: 'grid',
                                gridTemplateColumns: { xs: '1fr', lg: '2fr 1fr' },
                                gap: 3,
                                alignItems: 'stretch',
                            }}
                        >
                            {/* Webcam Section */}
                            <Paper elevation={1} sx={{ p: 3, borderRadius: '12px' }}>
                                <Box
                                    sx={{
                                        mb: 2,
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                    }}
                                >
                                    <Typography variant="h6" sx={{ fontWeight: 500 }}>
                                        Live Camera Feed
                                    </Typography>
                                    {isSessionActive && (
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                            <Box
                                                sx={{
                                                    width: 8,
                                                    height: 8,
                                                    borderRadius: '50%',
                                                    bgcolor: 'error.main',
                                                }}
                                            />
                                            <Typography
                                                variant="caption"
                                                color="text.secondary"
                                                sx={{ fontWeight: 500 }}
                                            >
                                                Live
                                            </Typography>
                                        </Box>
                                    )}
                                </Box>

                                <Box
                                    sx={{
                                        mb: 2,
                                        display: 'grid',
                                        gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                                        gap: 1.5,
                                    }}
                                >
                                    <FormControl fullWidth size="small">
                                        <InputLabel id="faculty-select-section-label">Select Section</InputLabel>
                                        <Select
                                            labelId="faculty-select-section-label"
                                            value={selectedSection}
                                            label="Select Section"
                                            onChange={(e) => {
                                                const nextId = e.target.value;
                                                setSelectedSection(nextId);
                                                setSubject(
                                                    pickDefaultSubjectForSection(
                                                        nextId,
                                                        timetableSlots,
                                                        user?.username,
                                                    ),
                                                );
                                            }}
                                            disabled={isSessionActive}
                                        >
                                            {sections.map((section) => (
                                                <MenuItem key={section.id} value={section.id}>
                                                    {section.branch ||
                                                    !section.academic_year ||
                                                    section.name.includes(section.academic_year)
                                                        ? section.name
                                                        : `${section.name} - ${section.academic_year}`}
                                                </MenuItem>
                                            ))}
                                        </Select>
                                    </FormControl>
                                    <Autocomplete
                                        freeSolo
                                        size="small"
                                        options={subjectOptions}
                                        value={subject}
                                        onChange={(_, newValue) => setSubject(newValue || '')}
                                        onInputChange={(_, newInputValue) => setSubject(newInputValue)}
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
                                            value={selectedCameraId}
                                            label="Camera"
                                            onChange={(e) => {
                                                setSelectedCameraId(e.target.value);
                                                setPickedCameraId(e.target.value);
                                                setCameraMountKey((prev) => prev + 1);
                                            }}
                                        >
                                            {cameras.map((cam, idx) => (
                                                <MenuItem key={cam.deviceId || idx} value={cam.deviceId}>
                                                    {cam.label || `Camera ${idx + 1}`}
                                                </MenuItem>
                                            ))}
                                        </Select>
                                    </FormControl>
                                    <FormControl size="small" sx={{ minWidth: 130 }}>
                                        <InputLabel id="faculty-interval-label">Interval</InputLabel>
                                        <Select
                                            labelId="faculty-interval-label"
                                            value={captureIntervalMs}
                                            label="Interval"
                                            onChange={(e) => setCaptureIntervalMs(Number(e.target.value))}
                                            disabled={isSessionActive}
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
                                                checked={requireLiveness}
                                                onChange={(e) => setRequireLiveness(e.target.checked)}
                                            />
                                        }
                                        label="Require liveness (webcam)"
                                    />
                                    <FormControlLabel
                                        control={
                                            <Switch
                                                size="small"
                                                checked={autoPauseComplete}
                                                onChange={(e) => setAutoPauseComplete(e.target.checked)}
                                            />
                                        }
                                        label="Auto-pause when complete"
                                    />
                                </Box>

                                {!isSessionActive && myScheduledSlots.length > 0 && (
                                    <Box
                                        sx={{ mb: 2, display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}
                                    >
                                        <Typography variant="caption" color="text.secondary">
                                            Scheduled:
                                        </Typography>
                                        {myScheduledSlots.slice(0, 4).map((slot) => (
                                            <Button
                                                key={slot.id}
                                                size="small"
                                                variant="outlined"
                                                disabled={isCompletingSession}
                                                onClick={() => startSession(slot.section_id, slot.subject)}
                                            >
                                                {slot.section_name} · {slot.subject} ({slot.day_of_week.slice(0, 3)}{' '}
                                                {slot.start_time})
                                            </Button>
                                        ))}
                                    </Box>
                                )}

                                {autoPausedNotice && (
                                    <Typography
                                        variant="caption"
                                        sx={{ display: 'block', mb: 1.5, color: 'success.main', fontWeight: 500 }}
                                    >
                                        Auto-paused capture: all {enrolledInSection} enrolled students in this section
                                        are marked.
                                    </Typography>
                                )}

                                <Box
                                    sx={{
                                        position: 'relative',
                                        backgroundColor: '#14161a',
                                        borderRadius: '8px',
                                        overflow: 'hidden',
                                        aspectRatio: '16/9',
                                    }}
                                >
                                    {uploadedImageSrc ? (
                                        <img
                                            ref={uploadedImgRef}
                                            src={uploadedImageSrc}
                                            alt="Uploaded Preview"
                                            style={{
                                                width: '100%',
                                                height: '100%',
                                                objectFit: 'contain',
                                                position: 'absolute',
                                                top: 0,
                                                left: 0,
                                            }}
                                            onLoad={() => {
                                                if (
                                                    detectedFaces.length > 0 &&
                                                    uploadedImgRef.current &&
                                                    canvasRef.current
                                                ) {
                                                    drawBoundingBoxes(detectedFaces, true);
                                                }
                                            }}
                                        />
                                    ) : isSessionActive ? (
                                        <Webcam
                                            key={cameraMountKey}
                                            ref={webcamRef}
                                            audio={false}
                                            screenshotFormat="image/jpeg"
                                            forceScreenshotSourceSize
                                            onUserMedia={refreshCameras}
                                            videoConstraints={
                                                pickedCameraId && !pickedCameraId.startsWith('default')
                                                    ? { deviceId: { exact: pickedCameraId } }
                                                    : undefined
                                            }
                                            style={{
                                                width: '100%',
                                                height: '100%',
                                                objectFit: 'cover',
                                            }}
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
                                            <Typography variant="body2">
                                                Camera is off. Click Start Session to begin live tracking.
                                            </Typography>
                                        </Box>
                                    )}
                                    <canvas
                                        ref={canvasRef}
                                        style={{
                                            position: 'absolute',
                                            top: 0,
                                            left: 0,
                                            width: '100%',
                                            height: '100%',
                                            pointerEvents: 'none',
                                        }}
                                    />
                                </Box>

                                <Box
                                    sx={{ mt: 3, display: 'flex', gap: 2, justifyContent: 'center', flexWrap: 'wrap' }}
                                >
                                    {isDemo && (
                                        <Button
                                            variant="contained"
                                            size="large"
                                            color="secondary"
                                            startIcon={<CloudUpload />}
                                            onClick={handleSamplePhoto}
                                            disabled={isSessionActive || photoBusy}
                                        >
                                            Try on sample class photo
                                        </Button>
                                    )}
                                    {!isSessionActive ? (
                                        <>
                                            <Button
                                                variant="contained"
                                                size="large"
                                                startIcon={<PlayArrow />}
                                                onClick={() => startSession()}
                                                disabled={!selectedSection || isCompletingSession}
                                                sx={{
                                                    bgcolor: 'primary.main',
                                                    '&:hover': { bgcolor: 'primary.dark' },
                                                }}
                                            >
                                                {isCompletingSession ? 'Completing Session...' : 'Start Session'}
                                            </Button>
                                            <Button
                                                variant="outlined"
                                                size="large"
                                                component="label"
                                                startIcon={<CloudUpload />}
                                                disabled={!selectedSection || photoBusy || isCompletingSession}
                                            >
                                                Test From Image
                                                <ImageInput onChange={handleImageUpload} />
                                            </Button>
                                        </>
                                    ) : (
                                        <>
                                            <Button
                                                variant="contained"
                                                size="large"
                                                startIcon={<Stop />}
                                                onClick={stopSession}
                                                color="error"
                                            >
                                                Stop Session
                                            </Button>
                                            <Button
                                                variant="outlined"
                                                size="large"
                                                component="label"
                                                startIcon={<CloudUpload />}
                                                disabled={photoBusy}
                                            >
                                                Upload Image Frame
                                                <ImageInput onChange={handleImageUpload} />
                                            </Button>
                                        </>
                                    )}
                                </Box>
                                {isDemo && isSessionActive && (
                                    <Typography
                                        variant="body2"
                                        color="text.secondary"
                                        sx={{ mt: 1.5, textAlign: 'center' }}
                                    >
                                        Stop the session to try the sample photo
                                    </Typography>
                                )}
                            </Paper>

                            {/* Attendance Log Section */}
                            <Paper
                                component="section"
                                aria-label="Attendance log"
                                elevation={1}
                                sx={{ p: 3, borderRadius: '12px' }}
                            >
                                <Box
                                    sx={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        gap: 1,
                                        mb: 2,
                                    }}
                                >
                                    <Typography variant="h6" sx={{ fontWeight: 500 }}>
                                        {sidePanelView === 'detected'
                                            ? 'Students Detected'
                                            : sidePanelView === 'total'
                                              ? 'Total Logs'
                                              : 'Attendance Log'}
                                    </Typography>
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                        {sidePanelView !== 'attendance' && (
                                            <Button
                                                size="small"
                                                variant="outlined"
                                                startIcon={<ArrowBack sx={{ fontSize: 15 }} />}
                                                onClick={() => setSidePanelView('attendance')}
                                            >
                                                Attendance Log
                                            </Button>
                                        )}
                                        {demoPreview && !isSessionActive && (
                                            <Button size="small" variant="outlined" onClick={clearPreview}>
                                                Clear preview
                                            </Button>
                                        )}
                                        {!demoPreview && logs.length > 0 && (
                                            <IconButton
                                                size="small"
                                                onClick={handleOpenMenu}
                                                aria-label="Export options"
                                            >
                                                <MoreVert fontSize="small" />
                                            </IconButton>
                                        )}
                                    </Box>
                                </Box>

                                <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={handleCloseMenu}>
                                    <MenuItem onClick={() => downloadReport('csv')}>
                                        <Download sx={{ mr: 1, fontSize: 18 }} />
                                        Download CSV
                                    </MenuItem>
                                    <MenuItem onClick={() => downloadReport('excel')}>
                                        <Download sx={{ mr: 1, fontSize: 18 }} />
                                        Download Excel
                                    </MenuItem>
                                </Menu>

                                {demoPreview?.rows.length > 0 && (
                                    <Alert severity="info" sx={{ mb: 2 }}>
                                        Preview: in a real session, these students would be marked Present. Nothing was
                                        saved.
                                    </Alert>
                                )}
                                {demoPreview?.others.length > 0 && (
                                    <Box sx={{ mb: 2, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                                        {demoPreview.others.map((label, i) => (
                                            <Chip key={i} label={label} />
                                        ))}
                                    </Box>
                                )}

                                <UnsureFaces
                                    suggestions={unsureFaces.filter(
                                        ({ student }) => !logs.some((log) => log.student_id === student.id),
                                    )}
                                    onYes={confirmUnsureFace}
                                    onNo={rejectUnsureFace}
                                />

                                {sidePanelView === 'attendance' &&
                                    isSessionActive &&
                                    currentSectionStudents.length > 0 && (
                                        <Box sx={{ display: 'flex', gap: 1, mb: 2, flexWrap: 'wrap' }}>
                                            <FormControl size="small" sx={{ flex: 1, minWidth: 140 }}>
                                                <InputLabel id="faculty-manual-mark-label">Manual Mark</InputLabel>
                                                <Select
                                                    labelId="faculty-manual-mark-label"
                                                    value={manualStudentId}
                                                    label="Manual Mark"
                                                    onChange={(e) => setManualStudentId(e.target.value)}
                                                >
                                                    {currentSectionStudents.map((stu) => (
                                                        <MenuItem key={stu.id} value={stu.id}>
                                                            {stu.name} ({stu.roll_number})
                                                        </MenuItem>
                                                    ))}
                                                </Select>
                                            </FormControl>
                                            <FormControl size="small" sx={{ minWidth: 100 }}>
                                                <InputLabel id="faculty-status-label">Status</InputLabel>
                                                <Select
                                                    labelId="faculty-status-label"
                                                    value={manualStatus}
                                                    label="Status"
                                                    onChange={(e) => setManualStatus(e.target.value)}
                                                >
                                                    <MenuItem value="Present">Present</MenuItem>
                                                    <MenuItem value="Absent">Absent</MenuItem>
                                                </Select>
                                            </FormControl>
                                            <Button
                                                size="small"
                                                variant="outlined"
                                                onClick={() => handleManualMark()}
                                                disabled={!manualStudentId}
                                            >
                                                Save
                                            </Button>
                                        </Box>
                                    )}

                                {sidePanelLogs.length === 0 ? (
                                    <EmptyState
                                        title={
                                            sidePanelView === 'detected'
                                                ? 'No students detected'
                                                : sidePanelView === 'total'
                                                  ? 'No logs recorded'
                                                  : 'No attendance records'
                                        }
                                        description={
                                            demoPreview
                                                ? 'No known students were found. Nothing was saved.'
                                                : 'Start a session to begin tracking attendance'
                                        }
                                    />
                                ) : (
                                    <Box sx={{ maxHeight: 500, overflow: 'auto' }}>
                                        <List sx={{ p: 0 }}>
                                            {sidePanelLogs.map((log, index) => (
                                                <React.Fragment key={index}>
                                                    <ListItem
                                                        sx={{
                                                            px: 0,
                                                            py: 1.5,
                                                        }}
                                                    >
                                                        <ListItemText
                                                            primary={
                                                                <Box
                                                                    sx={{
                                                                        display: 'flex',
                                                                        alignItems: 'center',
                                                                        justifyContent: 'space-between',
                                                                        gap: 1,
                                                                    }}
                                                                >
                                                                    <Typography
                                                                        variant="body2"
                                                                        sx={{ fontWeight: 500 }}
                                                                    >
                                                                        {log.student_name}
                                                                    </Typography>
                                                                    <Box
                                                                        sx={{
                                                                            display: 'flex',
                                                                            alignItems: 'center',
                                                                            gap: 1,
                                                                        }}
                                                                    >
                                                                        {typeof log.confidence_score === 'number' && (
                                                                            <Typography
                                                                                variant="caption"
                                                                                color="text.secondary"
                                                                                sx={{
                                                                                    fontFamily:
                                                                                        "'IBM Plex Mono', monospace",
                                                                                    fontVariantNumeric: 'tabular-nums',
                                                                                }}
                                                                            >
                                                                                {Math.round(log.confidence_score * 100)}
                                                                                %
                                                                            </Typography>
                                                                        )}
                                                                        <Chip
                                                                            label={log.status}
                                                                            size="small"
                                                                            color={
                                                                                log.status === 'Present'
                                                                                    ? 'success'
                                                                                    : log.status === 'Late'
                                                                                      ? 'warning'
                                                                                      : 'default'
                                                                            }
                                                                            variant="outlined"
                                                                        />
                                                                    </Box>
                                                                </Box>
                                                            }
                                                            secondary={
                                                                <Typography
                                                                    variant="caption"
                                                                    color="text.secondary"
                                                                    sx={{
                                                                        fontFamily: "'IBM Plex Mono', monospace",
                                                                        display: 'block',
                                                                        mt: 0.25,
                                                                    }}
                                                                >
                                                                    {log.roll_number}
                                                                </Typography>
                                                            }
                                                        />
                                                    </ListItem>
                                                    {index < sidePanelLogs.length - 1 && <Divider />}
                                                </React.Fragment>
                                            ))}
                                        </List>
                                    </Box>
                                )}
                            </Paper>
                        </Box>
                    </>
                )}

                {activeTab === 1 && (
                    <PastSessionsTab
                        sections={sections}
                        pastSessions={pastSessions}
                        historyFilters={historyFilters}
                        setHistoryFilters={setHistoryFilters}
                        openHistorySessionLogs={openHistorySessionLogs}
                        downloadReport={downloadReport}
                    />
                )}

                {activeTab === 2 && (
                    <FacultyAnalyticsTab
                        sections={sections}
                        analyticsData={analyticsData}
                        analyticsSectionId={analyticsSectionId}
                        setAnalyticsSectionId={setAnalyticsSectionId}
                        analyticsThreshold={analyticsThreshold}
                        setAnalyticsThreshold={setAnalyticsThreshold}
                        downloadRegisterExcel={downloadRegisterExcel}
                        handleSendLowAttendanceAlerts={handleSendLowAttendanceAlerts}
                        isSendingAlerts={isSendingAlerts}
                    />
                )}

                {activeTab === 3 && (
                    <RequestsTab
                        requestsList={requestsList}
                        fetchRequests={fetchRequests}
                        handleReviewRequest={handleReviewRequest}
                    />
                )}
            </Container>

            {/* Past Session Logs Dialog */}
            <Dialog open={historyLogsOpen} onClose={() => setHistoryLogsOpen(false)} maxWidth="md" fullWidth>
                <DialogTitle sx={{ fontWeight: 600 }}>
                    Session Logs {selectedHistorySession ? `- ${selectedHistorySession.section_name}` : ''}
                    {selectedHistorySession?.subject ? ` (${selectedHistorySession.subject})` : ''}
                </DialogTitle>
                <DialogContent>
                    {historySessionLogs.length === 0 ? (
                        <EmptyState title="No logs found" description="No attendance logs recorded in this session." />
                    ) : (
                        <TableContainer component={Paper} variant="outlined" sx={{ mt: 1 }}>
                            <Table size="small">
                                <TableHead>
                                    <TableRow>
                                        <TableCell sx={{ fontWeight: 600 }}>Roll Number</TableCell>
                                        <TableCell sx={{ fontWeight: 600 }}>Name</TableCell>
                                        <TableCell sx={{ fontWeight: 600 }}>Status</TableCell>
                                        <TableCell sx={{ fontWeight: 600 }}>Timestamp</TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 600 }}>
                                            Override
                                        </TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {historySessionLogs.map((log, idx) => (
                                        <TableRow key={idx}>
                                            <TableCell>{log.roll_number}</TableCell>
                                            <TableCell>{log.student_name}</TableCell>
                                            <TableCell>
                                                <Chip
                                                    label={log.status}
                                                    size="small"
                                                    color={
                                                        log.status === 'Present'
                                                            ? 'success'
                                                            : log.status === 'Late'
                                                              ? 'warning'
                                                              : 'error'
                                                    }
                                                />
                                            </TableCell>
                                            <TableCell>{formatDateTime(log.timestamp)}</TableCell>
                                            <TableCell align="right">
                                                <Select
                                                    size="small"
                                                    displayEmpty
                                                    SelectDisplayProps={{ 'aria-label': 'Mark attendance' }}
                                                    value={
                                                        log.status === 'Present' || log.status === 'Absent'
                                                            ? log.status
                                                            : ''
                                                    }
                                                    onChange={(e) =>
                                                        handleManualMark(
                                                            selectedHistorySession.session_id,
                                                            selectedHistorySession.section_id,
                                                            log.student_id,
                                                            e.target.value,
                                                            selectedHistorySession.subject || '',
                                                        )
                                                    }
                                                >
                                                    <MenuItem value="Present">Present</MenuItem>
                                                    <MenuItem value="Absent">Absent</MenuItem>
                                                </Select>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    )}
                </DialogContent>
                <DialogActions sx={{ p: 2 }}>
                    {selectedHistorySession && (
                        <>
                            <Button
                                startIcon={<Download />}
                                onClick={() => downloadReport('csv', selectedHistorySession.session_id)}
                            >
                                CSV
                            </Button>
                            <Button
                                startIcon={<Download />}
                                onClick={() => downloadReport('excel', selectedHistorySession.session_id)}
                            >
                                Excel
                            </Button>
                        </>
                    )}
                    <Button variant="contained" onClick={() => setHistoryLogsOpen(false)}>
                        Close
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Session Summary Dialog */}
            <SessionSummaryDialog
                open={summaryOpen}
                onClose={() => setSummaryOpen(false)}
                sessionSummary={sessionSummary}
                summaryFilter={summaryFilter}
                setSummaryFilter={setSummaryFilter}
                onUpdateStatus={handleSummaryAttendanceUpdate}
            />
        </Box>
    );
};

export default FacultyDashboard;
