import { useState } from 'react';
import { Button, FormControl, InputLabel, MenuItem, Select, TextField } from '@mui/material';
import api from '../../api/axios';
import { useFeedback } from '../../context/FeedbackContext';
import { DEFAULT_FACULTY_PASSWORD } from '../../utils/facultyLogin';
import { saveCsv, saveFile } from '../../utils/saveFile';
import BulkImportDialog from './BulkImportDialog';

/** What can be imported. `field` is the name of the extra choice, when there is one. */
const TARGETS = {
    students: {
        title: 'Import Students (CSV / Excel)',
        endpoint: '/students/import',
        sampleCsv: 'name,roll_number,email,section\nDavid Leota,CS24001,david.leota@example.com,3rd Year - CSE - A\n',
        errorMessage: 'Failed to import students',
        field: 'section_id',
        description: (
            <>
                Upload a <code>.csv</code> or <code>.xlsx</code> file with columns <strong>name</strong>,{' '}
                <strong>roll_number</strong>, optional <strong>email</strong>, and <strong>section</strong> (or pick a
                default section below).
            </>
        ),
    },
    sections: {
        title: 'Import Sections (CSV / Excel)',
        endpoint: '/sections/import',
        sampleCsv: 'year,branch,section\n3rd Year,CSE,A\n3rd Year,CSE,B\n',
        errorMessage: 'Failed to import sections',
        field: 'academic_year',
        description: (
            <>
                Upload a <code>.csv</code> or <code>.xlsx</code> file with columns <strong>year</strong>,{' '}
                <strong>branch</strong>, and <strong>section</strong> (or <strong>name</strong> +{' '}
                <strong>academic_year</strong>). Combined names like <code>3rd Year - CSE - A</code> are generated
                automatically.
            </>
        ),
    },
    faculty: {
        title: 'Import Faculty (CSV / Excel)',
        endpoint: '/users/import',
        sampleCsv:
            'username,full_name,password,email,sections\nprof_sharma,Dr. Rajesh Sharma,Faculty@123,sharma@example.com,3rd Year - CSE - A\nprof_mehta,Prof. Priya Mehta,,mehta@example.com,"3rd Year - CSE - A, 3rd Year - CSE - B"\n',
        errorMessage: 'Failed to import faculty',
        field: 'default_password',
        description: (
            <>
                Upload a <code>.csv</code> or <code>.xlsx</code> file with column <strong>username</strong>, plus
                optional <strong>full_name</strong>, <strong>password</strong>, <strong>email</strong>, and
                comma-separated <strong>sections</strong> (<code>all</code> = every section, blank = none). If password
                is empty, faculty get the default below. Admin rows get an auto-generated password.
            </>
        ),
    },
    timetable: {
        title: 'Import Timetable (CSV / Excel)',
        endpoint: '/timetable/import',
        sampleCsv:
            'section,faculty,subject,day_of_week,start_time,end_time\n3rd Year - CSE - A,prof_sharma,Data Structures,Monday,09:00,10:00\n',
        errorMessage: 'Failed to import timetable slots',
        description: (
            <>
                Upload a <code>.csv</code> or <code>.xlsx</code> file with columns <strong>section</strong>,{' '}
                <strong>subject</strong>, <strong>day_of_week</strong>, <strong>start_time</strong>,{' '}
                <strong>end_time</strong>, and optional <strong>faculty</strong>.
            </>
        ),
    },
};

const saveFacultyLogins = (created) =>
    saveCsv(
        'imported_faculty_credentials.csv',
        [
            'username,full_name,role,email,sections,password',
            ...created.map((user) =>
                [
                    user.username,
                    `"${user.full_name || ''}"`,
                    user.role,
                    user.email || '',
                    `"${(user.sections || []).join(', ') || 'No sections'}"`,
                    `"${user.password || ''}"`,
                ].join(','),
            ),
        ].join('\n'),
    );

/**
 * Imports students, sections, faculty or the timetable (`target`) from a spreadsheet.
 * Give it a new `key` for every opening.
 */
const ImportDialog = ({ open, target, sections, onClose, onImported }) => {
    const { notifyError } = useFeedback();
    const [file, setFile] = useState(null);
    const [extra, setExtra] = useState(target === 'faculty' ? DEFAULT_FACULTY_PASSWORD : '');
    const [result, setResult] = useState(null);
    const [isImporting, setIsImporting] = useState(false);
    if (!target) return null;
    const { title, endpoint, sampleCsv, errorMessage, field, description } = TARGETS[target];

    const submit = async () => {
        const formData = new FormData();
        formData.append('file', file);
        const value = String(extra).trim();
        if (field && value) formData.append(field, value);
        setIsImporting(true);
        try {
            const res = await api.post(endpoint, formData);
            setResult(res.data);
            onImported(target);
        } catch (error) {
            notifyError(error, errorMessage);
        } finally {
            setIsImporting(false);
        }
    };

    const downloadSampleExcel = async () => {
        try {
            const res = await api.get('/students/import-template', { params: { target }, responseType: 'blob' });
            saveFile(`${target}_template.xlsx`, res.data);
        } catch (error) {
            notifyError(error, 'Failed to download Excel template');
        }
    };

    const extraFields = {
        students: (
            <FormControl fullWidth size="small">
                <InputLabel id="import-section-label">Default Section (Optional)</InputLabel>
                <Select
                    labelId="import-section-label"
                    value={extra}
                    label="Default Section (Optional)"
                    onChange={(e) => setExtra(e.target.value)}
                >
                    <MenuItem value="">Use file column</MenuItem>
                    {sections.map((section) => (
                        <MenuItem key={section.id} value={section.id}>
                            {section.name}
                        </MenuItem>
                    ))}
                </Select>
            </FormControl>
        ),
        sections: (
            <TextField
                label="Default Academic Year (Optional)"
                size="small"
                placeholder="e.g. 2026-2027"
                fullWidth
                value={extra}
                onChange={(e) => setExtra(e.target.value)}
            />
        ),
        faculty: (
            <TextField
                label="Default Password for Blank Rows (Optional)"
                size="small"
                autoComplete="off"
                placeholder="Leave empty to auto-generate per faculty"
                fullWidth
                value={extra}
                onChange={(e) => setExtra(e.target.value)}
            />
        ),
    };

    return (
        <BulkImportDialog
            open={open}
            onClose={onClose}
            title={title}
            description={description}
            sampleCsvFilename={`${target}_template.csv`}
            sampleCsvContent={sampleCsv}
            onDownloadExcel={downloadSampleExcel}
            file={file}
            onFileChange={setFile}
            isImporting={isImporting}
            onSubmit={submit}
            result={result}
            extraFields={extraFields[target]}
            extraResultAction={
                target === 'faculty' && result?.created?.length > 0 ? (
                    <Button size="small" variant="outlined" onClick={() => saveFacultyLogins(result.created)}>
                        Download Faculty Credentials CSV
                    </Button>
                ) : null
            }
        />
    );
};

export default ImportDialog;
