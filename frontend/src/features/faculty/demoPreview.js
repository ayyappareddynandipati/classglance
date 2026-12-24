const toRow = (face) => ({
    student_id: face.roll_number,
    student_name: face.name,
    roll_number: face.roll_number,
    status: 'Present',
    confidence_score: face.confidence || 0,
});

/**
 * The preview list of the live demo: { rows, others }. `rows` look like saved logs, but nothing is
 * saved. `others` are the labels of the faces that are not in the list.
 * A photo starts a new list. Camera pictures add to `prev`, so a student does not vanish when one
 * picture misses the face.
 */
export const addToPreview = (prev, faces, isPhoto) => {
    const rows = new Map((isPhoto ? [] : prev?.rows || []).map((row) => [row.student_id, row]));
    faces
        .filter((face) => face.status === 'Identified' && !rows.has(face.roll_number))
        .forEach((face) => rows.set(face.roll_number, toRow(face)));

    const unsure = faces
        .filter((face) => face.status !== 'Identified' && face.suggestion)
        .map((face) => `Not sure: ${face.suggestion.student.name}?`);
    if (!isPhoto) {
        const others = [...new Set([...(prev?.others || []), ...unsure])];
        return rows.size + others.length > 0 ? { rows: [...rows.values()], others } : prev;
    }
    const unknown = faces.filter((face) => face.status !== 'Identified' && !face.suggestion);
    return { rows: [...rows.values()], others: [...unsure, ...unknown.map(() => 'Unknown face')] };
};
