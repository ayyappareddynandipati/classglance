/** Has the student any saved face data? */
export const isEnrolled = (student) => (student.embeddings?.length || 0) > 0;

export const NO_STUDENT_FILTERS = { search: '', sectionId: '', status: '' };
export const NO_SECTION_FILTERS = { search: '', year: '', branch: '' };
export const NO_FACULTY_FILTERS = { search: '', sectionId: '' };

const finder = (search) => {
    const text = search.toLowerCase();
    return (...values) => values.some((value) => (value || '').toLowerCase().includes(text));
};

export const filterStudents = (students, { search, sectionId, status }) => {
    const found = finder(search);
    return students.filter(
        (student) =>
            found(student.name, student.roll_number) &&
            (!sectionId || Number(student.section_id) === Number(sectionId)) &&
            (!status || isEnrolled(student) === (status === 'enrolled')),
    );
};

export const filterSections = (sections, { search, year, branch }) => {
    const found = finder(search);
    return sections.filter(
        (section) =>
            found(section.name, section.academic_year, section.branch, section.section_code) &&
            (!year || section.academic_year === year) &&
            (!branch || section.branch === branch),
    );
};

/** `sectionId` is an id, or 'none' for teachers without a section. */
export const filterFaculty = (faculty, { search, sectionId }) => {
    const found = finder(search);
    return faculty.filter((teacher) => {
        const ids = teacher.section_ids || [];
        const inSection = sectionId === 'none' ? ids.length === 0 : ids.includes(Number(sectionId));
        return found(teacher.username, teacher.full_name) && (!sectionId || inSection);
    });
};
