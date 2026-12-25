import { useMemo } from 'react';
import { Button, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import School from '@mui/icons-material/School';
import UploadFile from '@mui/icons-material/UploadFile';
import Visibility from '@mui/icons-material/Visibility';
import api from '../../api/axios';
import EmptyState from '../../components/common/EmptyState';
import FilterSelect from '../../components/common/FilterSelect';
import RowAction from '../../components/common/RowAction';
import SearchField from '../../components/common/SearchField';
import { useFeedback } from '../../context/FeedbackContext';
import useDialog from '../../hooks/useDialog';
import ListToolbar from './ListToolbar';
import SectionFormDialog from './SectionFormDialog';
import SectionStudentsDialog from './SectionStudentsDialog';
import { NO_SECTION_FILTERS, filterSections } from './filters';

const optionsOf = (values) => [...new Set(values.filter(Boolean))].map((value) => ({ value, label: value }));

const SectionsTab = ({ sections, students, filters, setFilters, onChanged, onDeleteStudent, onOpenImport }) => {
    const { confirm, notifyError } = useFeedback();
    const form = useDialog(); // opened for {} = add, or for the section to edit
    const viewer = useDialog();
    const shown = useMemo(() => filterSections(sections, filters), [sections, filters]);
    const setFilter = (name) => (value) => setFilters({ ...filters, [name]: value });

    const handleDelete = async (section) => {
        const agreed = await confirm({
            title: `Delete ${section.name}?`,
            text: 'Are you sure you want to delete this section?',
            action: 'Delete section',
        });
        if (!agreed) return;
        try {
            await api.delete(`/sections/${section.id}`);
            onChanged();
        } catch (error) {
            notifyError(error, 'Failed to delete section');
        }
    };

    return (
        <Paper elevation={1} sx={{ p: { xs: 2, md: 3 }, borderRadius: '12px' }}>
            <ListToolbar
                actions={
                    <>
                        <Button
                            variant="outlined"
                            startIcon={<UploadFile sx={{ fontSize: 18 }} />}
                            onClick={onOpenImport}
                        >
                            Import CSV / Excel
                        </Button>
                        <Button
                            variant="contained"
                            startIcon={<AddIcon sx={{ fontSize: 18 }} />}
                            onClick={() => form.show({})}
                        >
                            Add Section
                        </Button>
                    </>
                }
            >
                <SearchField
                    placeholder="Search sections"
                    value={filters.search}
                    onChange={setFilter('search')}
                    sx={{ width: 240 }}
                />
                <FilterSelect
                    label="Year"
                    all="All Years"
                    options={optionsOf(sections.map((s) => s.academic_year))}
                    value={filters.year}
                    onChange={setFilter('year')}
                    minWidth={140}
                />
                <FilterSelect
                    label="Branch"
                    all="All Branches"
                    options={optionsOf(sections.map((s) => s.branch))}
                    value={filters.branch}
                    onChange={setFilter('branch')}
                    minWidth={140}
                />
                <Button size="small" variant="outlined" onClick={() => setFilters(NO_SECTION_FILTERS)}>
                    Reset
                </Button>
            </ListToolbar>

            {shown.length === 0 ? (
                <EmptyState
                    icon={School}
                    title="No sections found"
                    description="Create your first section to organize students"
                    action={
                        <Button variant="contained" startIcon={<AddIcon />} onClick={() => form.show({})}>
                            Add Section
                        </Button>
                    }
                />
            ) : (
                <TableContainer>
                    <Table>
                        <TableHead>
                            <TableRow>
                                <TableCell sx={{ fontWeight: 600 }}>Section Name</TableCell>
                                <TableCell sx={{ fontWeight: 600 }}>Year</TableCell>
                                <TableCell sx={{ fontWeight: 600 }}>Branch</TableCell>
                                <TableCell sx={{ fontWeight: 600 }}>Section</TableCell>
                                <TableCell align="right" sx={{ fontWeight: 600 }}>
                                    Actions
                                </TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {shown.map((section) => (
                                <TableRow key={section.id} hover>
                                    <TableCell>{section.name}</TableCell>
                                    <TableCell>{section.academic_year}</TableCell>
                                    <TableCell>{section.branch || '—'}</TableCell>
                                    <TableCell>{section.section_code || '—'}</TableCell>
                                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                                        <RowAction
                                            title="View Students"
                                            of={section.name}
                                            icon={Visibility}
                                            color="info"
                                            onClick={() => viewer.show(section)}
                                        />
                                        <RowAction
                                            title="Edit"
                                            of={section.name}
                                            icon={EditIcon}
                                            color="primary"
                                            onClick={() => form.show(section)}
                                        />
                                        <RowAction
                                            title="Delete"
                                            of={section.name}
                                            icon={DeleteIcon}
                                            color="error"
                                            onClick={() => handleDelete(section)}
                                        />
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            )}

            <SectionFormDialog
                section={form.open ? form.value : null}
                onClose={form.hide}
                onSaved={() => {
                    form.hide();
                    onChanged();
                }}
            />
            <SectionStudentsDialog
                open={viewer.open}
                section={viewer.value}
                students={students}
                onClose={viewer.hide}
                onDelete={onDeleteStudent}
            />
        </Paper>
    );
};

export default SectionsTab;
