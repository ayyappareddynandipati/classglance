import { useEffect, useRef, useState } from 'react';
import api from '../../api/axios';
import { useFeedback } from '../../context/FeedbackContext';
import { logError } from '../../utils/apiError';
import { keepIfSame } from '../../utils/keepIfSame';
import { addToPreview } from './demoPreview';
import { defaultSubject } from './schedule';
import { createSessionClock } from './sessionClock';

const ATTENDED = ['Present', 'Late', 'Excused'];
const MULTIPART = { headers: { 'Content-Type': 'multipart/form-data' } };
const IDLE = { status: 'idle', id: null, logs: [] };

const toForm = (fields) => {
    const form = new FormData();
    Object.entries(fields).forEach(([name, value]) => form.append(name, ...[value].flat()));
    return form;
};

const readAsDataUrl = (image) =>
    new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(image);
    });

/**
 * A live attendance session: start and stop, camera pictures, photos, the log and the summary.
 * It belongs to the page and not to the tab, so a session goes on while another tab is open.
 * In the demo (`isDemo`) recognition runs as a preview that saves nothing.
 * `cameraRef` is the ref of CameraFeed; it is empty while another tab is open.
 */
export default function useLiveSession({ sections, students, slots, isDemo, cameraRef }) {
    const { notifyError } = useFeedback();
    const [chosenSection, setChosenSection] = useState(null);
    const [typedSubject, setSubject] = useState(null);
    const [requireLiveness, setRequireLiveness] = useState(false);
    const [intervalMs, setIntervalMs] = useState(1000);
    const [autoPause, setAutoPause] = useState(true);
    const [autoPaused, setAutoPaused] = useState(false);

    const [session, setSession] = useState(IDLE); // status: idle, running or completing
    const [faces, setFaces] = useState([]); // in the picture on the screen
    const [photo, setPhoto] = useState(null); // a chosen photo, shown instead of the camera
    const [photoBusy, setPhotoBusy] = useState(false); // it is being checked
    const [preview, setPreview] = useState(null); // demo: { rows, others }, see demoPreview.js
    const [unsureFaces, setUnsureFaces] = useState([]); // [{ student, photo }] waiting for Yes or No
    const [summary, setSummary] = useState(null);
    const [summaryOpen, setSummaryOpen] = useState(false);
    const [summaryFilter, setSummaryFilter] = useState('absent'); // the list it shows: present or absent
    const [clock] = useState(createSessionClock);

    // Until the teacher chooses, the first section and its subject of today are used.
    const sectionId = chosenSection ?? sections[0]?.id ?? '';
    const subject = typedSubject ?? defaultSubject(slots, sectionId);

    const captureTimer = useRef(null);
    const running = useRef(null); // the id of the running session
    const shownSession = useRef(null); // the id of the session whose log is on the screen
    const waiting = useRef(0); // pictures waiting for an answer
    const photoRun = useRef(0); // changes when an answer to an older photo must be ignored
    const photoBusyNow = useRef(false);
    const marking = useRef(new Set()); // manual changes being saved
    const rejected = useRef(new Set()); // students answered No in this session
    const logsAsked = useRef(0);
    const logsShown = useRef(0);
    // The capture timer outlives many renders, so it reads the newest choices from here.
    const latest = useRef({});
    useEffect(() => {
        latest.current = { sectionId, subject, requireLiveness };
    }, [sectionId, subject, requireLiveness]);

    const isActive = session.status === 'running';

    useEffect(() => () => clearInterval(captureTimer.current), []);

    // The clock waits while a photo is shown.
    useEffect(() => {
        if (!isActive) {
            clock.reset();
            return undefined;
        }
        if (photo) return undefined;
        clock.start();
        return clock.pause;
    }, [isActive, photo, clock]);

    const changeSection = (id) => {
        setChosenSection(id);
        setSubject(defaultSubject(slots, id));
    };

    /** Forget the photo on the screen and ignore an answer that is still on its way. */
    const dropPhoto = () => {
        photoRun.current += 1;
        photoBusyNow.current = false;
        setPhotoBusy(false);
        setPhoto(null);
        setFaces([]);
    };

    const clearPreview = () => {
        dropPhoto();
        setPreview(null);
    };

    const resetUnsureFaces = () => {
        rejected.current = new Set();
        setUnsureFaces([]);
    };

    /** Load the log of the session on the screen. An older, slower answer never replaces a newer one. */
    const fetchLogs = async (id) => {
        logsAsked.current += 1;
        const asked = logsAsked.current;
        try {
            const res = await api.get(`/attendance/logs/${id}`);
            if (id !== shownSession.current || asked < logsShown.current) return;
            logsShown.current = asked;
            setSession((prev) => keepIfSame(prev, { ...prev, logs: res.data }));
        } catch (error) {
            logError('Failed to fetch logs', error);
        }
    };

    /**
     * Queue the faces the teacher should check. A question keeps its first picture, so the face
     * cannot change just before the teacher clicks. Returns the faces without the ones already
     * answered No.
     */
    const collectUnsureFaces = (found, id) => {
        const open = found.map((face) =>
            face.suggestion && rejected.current.has(face.suggestion.student.id) ? { ...face, suggestion: null } : face,
        );
        if (running.current === id) {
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

    const askPreview = async (image, filename) => {
        const res = await api.post('/attendance/demo-preview', toForm({ file: [image, filename] }), MULTIPART);
        return res.data.faces || [];
    };

    const recognize = async (fields, id) => {
        const { sectionId: section_id, subject: name } = latest.current;
        const form = toForm({ session_id: id, section_id, ...(name && { subject: name }), ...fields });
        const res = await api.post('/attendance/recognize', form, MULTIPART);
        return res.data.faces || [];
    };

    const captureAndSend = async () => {
        const id = running.current;
        // False once the session was stopped or another one started: a late answer must be ignored.
        const isCurrent = () => running.current === id;
        if (!id || waiting.current > 0) return;

        waiting.current += 1;
        try {
            const image = await cameraRef.current?.capture();
            if (!image || !isCurrent()) return;
            const found = isDemo
                ? await askPreview(image, 'frame.jpg')
                : await recognize(
                      {
                          file: [image, 'frame.jpg'],
                          require_liveness: String(latest.current.requireLiveness),
                      },
                      id,
                  );
            if (!isCurrent()) return;
            // Most pictures show the same as the one before, and then the page is not drawn again.
            if (isDemo) {
                setPreview((prev) => keepIfSame(prev, addToPreview(prev, found, false)));
                setFaces((prev) => keepIfSame(prev, found));
            } else {
                fetchLogs(id);
                const open = collectUnsureFaces(found, id);
                setFaces((prev) => keepIfSame(prev, open));
            }
        } catch (error) {
            logError('Recognition failed', error);
        } finally {
            waiting.current -= 1;
        }
    };

    /** Makes a new session the running one. `withCamera` takes a picture every few seconds. */
    const begin = (withCamera) => {
        const id = new Date().toISOString();
        running.current = id;
        shownSession.current = id;
        setSession({ status: 'running', id, logs: [] });
        setAutoPaused(false);
        resetUnsureFaces();
        clearInterval(captureTimer.current);
        captureTimer.current = withCamera ? setInterval(captureAndSend, intervalMs) : null;
        return id;
    };

    /** With a timetable slot, its section and subject are used. */
    const start = (slot = null) => {
        if (running.current || session.status !== 'idle') return;
        if (slot) {
            setChosenSection(slot.section_id);
            setSubject(slot.subject);
            latest.current = { ...latest.current, sectionId: slot.section_id, subject: slot.subject };
        }
        clearPreview();
        begin(true);
    };

    const stop = async () => {
        const id = running.current;
        if (!id) return;
        // Remember what ends here: the waiting below takes time.
        const { sectionId: endedSection, subject: endedSubject } = latest.current;
        const mustComplete = Boolean(endedSection && !isDemo);

        running.current = null;
        clearInterval(captureTimer.current);
        setSession((prev) => ({ ...prev, status: mustComplete ? 'completing' : 'idle' }));
        dropPhoto();
        resetUnsureFaces();
        if (!mustComplete) return;

        // The last picture must be saved before the others are marked absent.
        while (waiting.current > 0) {
            await new Promise((resolve) => setTimeout(resolve, 100));
        }
        try {
            await fetchLogs(id);
            const form = toForm({ section_id: endedSection, ...(endedSubject && { subject: endedSubject }) });
            const res = await api.post(`/attendance/session/${id}/complete`, form);
            setSummary({ ...res.data, session_id: id, section_id: Number(endedSection), subject: endedSubject });
            setSummaryFilter(res.data.absent_students?.length > 0 ? 'absent' : 'present');
            setSummaryOpen(true);
        } catch (error) {
            logError('Failed to complete session', error);
            notifyError(
                error,
                'The session was stopped, but the absent students could not be marked. Open Past Sessions to check it.',
            );
        } finally {
            setSession((prev) => ({ ...prev, status: 'idle' }));
        }
    };

    /**
     * Show one photo and send it to be checked. One photo at a time. `getImage` gives the picture,
     * `send` gets it and returns the found faces. A photo that was dropped meanwhile is ignored.
     */
    const checkPhoto = async (getImage, send) => {
        if (photoBusyNow.current) return;
        photoRun.current += 1;
        const run = photoRun.current;
        const isLatest = () => run === photoRun.current;
        photoBusyNow.current = true;
        setPhotoBusy(true);
        waiting.current += 1;
        try {
            const image = await getImage();
            const src = await readAsDataUrl(image);
            if (!isLatest()) return;
            setFaces([]);
            setPhoto(src);
            const found = await send(image, isLatest);
            if (isLatest()) setFaces(found);
        } catch (error) {
            logError('The photo could not be checked', error);
            if (isLatest()) notifyError(error, 'The photo could not be checked. Please try again.');
        } finally {
            waiting.current -= 1;
            if (isLatest()) {
                photoBusyNow.current = false;
                setPhotoBusy(false);
            }
        }
    };

    const previewPhoto = (getImage, filename) =>
        checkPhoto(getImage, async (image, isLatest) => {
            const found = await askPreview(image, filename);
            if (isLatest()) setPreview(addToPreview(null, found, true));
            return found;
        });

    const checkSamplePhoto = () => {
        if (running.current) return;
        previewPhoto(async () => {
            const res = await fetch('/demo/class-photo.jpg');
            if (!res.ok) throw new Error(`Sample photo: ${res.status}`);
            return res.blob();
        }, 'class-photo.jpg');
    };

    const uploadPhoto = (file) => {
        if (!file || photoBusyNow.current) return;
        if (isDemo) {
            previewPhoto(async () => file, file.name);
            return;
        }
        // A photo without a running session starts one, so its students have a log.
        const id = running.current || begin(false);
        checkPhoto(
            async () => file,
            async () => {
                const found = await recognize({ file }, id);
                fetchLogs(id);
                return collectUnsureFaces(found, id);
            },
        );
    };

    /** Set the status of one student in any session. True when it was saved. */
    const mark = async (change) => {
        const key = `${change.session_id} ${change.student_id}`;
        if (marking.current.has(key)) return false; // a second click while it is being saved
        marking.current.add(key);
        try {
            await api.post('/attendance/manual', {
                ...change,
                section_id: Number(change.section_id),
                student_id: Number(change.student_id),
                subject: change.subject || null,
            });
            if (change.session_id === shownSession.current) await fetchLogs(change.session_id);
            return true;
        } catch (error) {
            notifyError(error, 'Failed to update attendance');
            return false;
        } finally {
            marking.current.delete(key);
        }
    };

    const markStudent = (student_id, status) =>
        mark({ session_id: session.id, section_id: sectionId, student_id, status, subject });

    const removeUnsureFace = (student) =>
        setUnsureFaces((prev) => prev.filter((item) => item.student.id !== student.id));

    const confirmUnsureFace = async (student) => {
        if (await markStudent(student.id, 'Present')) removeUnsureFace(student);
    };

    const rejectUnsureFace = (student) => {
        rejected.current.add(student.id);
        removeUnsureFace(student);
    };

    /** The Mark Present and Mark Absent buttons in the summary. */
    const markInSummary = async (student, status) => {
        const { session_id, section_id, subject: name } = summary;
        if (!(await mark({ session_id, section_id, student_id: student.id, status, subject: name }))) return;
        setSummary((prev) => {
            const others = (list) => (list || []).filter((item) => item.id !== student.id);
            const present = others(prev.present_students);
            const absent = others(prev.absent_students);
            (ATTENDED.includes(status) ? present : absent).push({ ...student, status });
            return { ...prev, present_students: present, absent_students: absent };
        });
    };

    const logs = preview ? preview.rows : session.logs;
    const detected = [
        ...new Map(logs.filter((log) => ATTENDED.includes(log.status)).map((log) => [log.student_id, log])).values(),
    ];
    const sectionStudents = students.filter((student) => Number(student.section_id) === Number(sectionId));
    const enrolledCount = sectionStudents.filter((student) => (student.embeddings || []).length > 0).length;

    // The demo marks nobody, so it never pauses by itself.
    const everyoneMarked =
        isActive && !isDemo && !photo && autoPause && enrolledCount > 0 && detected.length >= enrolledCount;
    useEffect(() => {
        if (!everyoneMarked) return;
        clearInterval(captureTimer.current);
        setAutoPaused(true);
    }, [everyoneMarked]);

    return {
        sectionId,
        changeSection,
        subject,
        setSubject,
        requireLiveness,
        setRequireLiveness,
        intervalMs,
        setIntervalMs,
        autoPause,
        setAutoPause,
        autoPaused,
        clock,
        sessionId: session.id,
        isActive,
        isCompleting: session.status === 'completing',
        start,
        stop,
        photo,
        photoBusy,
        faces,
        checkSamplePhoto,
        uploadPhoto,
        preview,
        clearPreview,
        logs,
        detected,
        sectionStudents,
        enrolledCount,
        unsureFaces: unsureFaces.filter(({ student }) => !logs.some((log) => log.student_id === student.id)),
        confirmUnsureFace,
        rejectUnsureFace,
        mark,
        markStudent,
        summary,
        summaryOpen,
        summaryFilter,
        setSummaryFilter,
        markInSummary,
        // The summary itself stays, so it does not go blank while the dialog fades out.
        closeSummary: () => setSummaryOpen(false),
    };
}
