/** The timetable slots this teacher may take. A slot without a teacher is open to everyone. */
export const slotsOf = (slots, username) =>
    slots.filter((slot) => !username || !slot.faculty_username || slot.faculty_username === username);

const inSection = (slots, sectionId) => slots.filter((slot) => Number(slot.section_id) === Number(sectionId));

export const subjectsOf = (slots, sectionId) => [
    ...new Set(
        inSection(slots, sectionId)
            .map((slot) => slot.subject)
            .filter(Boolean),
    ),
];

/** Today's subject of the section, or its first one. */
export const defaultSubject = (slots, sectionId) => {
    const sectionSlots = inSection(slots, sectionId);
    const today = new Date().toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
    const slot = sectionSlots.find((item) => (item.day_of_week || '').toLowerCase() === today) || sectionSlots[0];
    return slot?.subject || '';
};

/** [{ id, name, slots }], so a section name is shown once and not on every button. */
export const groupBySection = (slots) => {
    const groups = new Map();
    slots.forEach((slot) => {
        const group = groups.get(slot.section_id) || { id: slot.section_id, name: slot.section_name, slots: [] };
        group.slots.push(slot);
        groups.set(slot.section_id, group);
    });
    return [...groups.values()];
};
