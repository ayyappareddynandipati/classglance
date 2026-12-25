// Bright outlines are easy to see on a photo. The labels are darker, so white text on them can be read
// (at least 4.5:1). The label colours are success, warning and error from styles/theme.js.
const COLORS = {
    known: { outline: '#22c55e', label: '#15803d' },
    unsure: { outline: '#d97706', label: '#b45309' },
    unknown: { outline: '#ef4444', label: '#b91c1c' },
};
const LABEL_HEIGHT = 22;
const GAP = 4;
const NARROW = 480; // a picture less wide than this is on a phone

const kindOf = (face) => {
    if (face.status === 'Identified') return 'known';
    return face.status === 'LivenessPending' || face.suggestion ? 'unsure' : 'unknown';
};

const labelOf = (face, isNarrow) => {
    if (face.status === 'Identified') {
        // On a phone there is no room for the roll number; the attendance log shows it.
        const roll = !isNarrow && (face.roll_number || face.student?.roll_number);
        return `${face.name || face.student?.name || 'Unknown'}${roll ? ` (${roll})` : ''}`;
    }
    if (face.status === 'LivenessPending') return 'Blink or move slightly';
    if (face.suggestion) return `Not sure: ${face.suggestion.student.name}?`;
    return face.too_small ? 'Too far - move closer' : 'Unknown';
};

const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/**
 * Where the label of `box` goes: above the face, or below it, or one more row up or down, so that it
 * covers no label in `placed` and, if possible, no face in `faces`. It never leaves the picture
 * (`area`). In a very full picture it stays above the face.
 */
export const placeLabel = (box, width, area, placed, faces = []) => {
    const x = Math.max(0, Math.min(box.x, area.w - width));
    const row = LABEL_HEIGHT + 2;
    const above = Math.max(GAP, box.y - LABEL_HEIGHT - GAP);
    const below = box.y + box.h + GAP;
    const spots = [above, below, above - row, below + row, above - 2 * row, below + 2 * row]
        .filter((y) => y >= 0 && y + LABEL_HEIGHT <= area.h)
        .map((y) => ({ x, y, w: width, h: LABEL_HEIGHT }));
    const free = spots.filter((spot) => !placed.some((other) => overlap(spot, other)));
    return (
        free.find((spot) => !faces.some((face) => overlap(spot, face))) ||
        free[0] || { x, y: above, w: width, h: LABEL_HEIGHT }
    );
};

const drawCorners = (ctx, { x, y, w, h }) => {
    const corner = Math.max(10, Math.min(18, Math.min(w, h) * 0.22));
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
};

/**
 * Draw a box and a name for every face over `source`: the camera's video, or the photo when `isPhoto`.
 * Without a source (the camera is off) the old boxes are only wiped away.
 */
export const drawFaceBoxes = (canvas, source, faces, isPhoto) => {
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;
    if (!source) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        return;
    }

    const naturalW = isPhoto ? source.naturalWidth : source.videoWidth;
    const naturalH = isPhoto ? source.naturalHeight : source.videoHeight;
    const area = { w: source.clientWidth || naturalW || 640, h: source.clientHeight || naturalH || 360 };
    // A photo is shown whole (object-fit: contain), the camera fills the frame (cover).
    const fit = isPhoto ? Math.min : Math.max;
    const scale = naturalW && naturalH ? fit(area.w / naturalW, area.h / naturalH) : 1;
    const offsetX = naturalW ? (area.w - naturalW * scale) / 2 : 0;
    const offsetY = naturalH ? (area.h - naturalH * scale) / 2 : 0;

    // More canvas pixels than CSS pixels on sharp screens, or the text looks blurry there.
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(area.w * ratio);
    canvas.height = Math.round(area.h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.lineWidth = 2;
    const isNarrow = area.w < NARROW;
    ctx.font = `500 ${isNarrow ? 10 : 12}px "IBM Plex Mono", monospace`;

    const drawn = faces
        .filter((face) => face.bbox)
        .map((face) => {
            const [bx, by, bw, bh] = face.bbox;
            return {
                box: { x: offsetX + bx * scale, y: offsetY + by * scale, w: bw * scale, h: bh * scale },
                colors: COLORS[kindOf(face)],
                text: labelOf(face, isNarrow),
            };
        });
    drawn.forEach(({ box, colors }) => {
        ctx.strokeStyle = colors.outline;
        drawCorners(ctx, box);
    });
    // The names come last, so no outline crosses them.
    const placed = [];
    const boxes = drawn.map(({ box }) => box);
    drawn.forEach(({ box, colors, text }) => {
        const label = placeLabel(box, ctx.measureText(text).width + 12, area, placed, boxes);
        placed.push(label);
        ctx.fillStyle = colors.label;
        ctx.fillRect(label.x, label.y, label.w, label.h);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(text, label.x + 6, label.y + 15);
    });
};
