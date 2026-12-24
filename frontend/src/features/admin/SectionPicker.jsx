import React from 'react';
import { Autocomplete, Box, Button, Checkbox, ListItemText, TextField, Typography } from '@mui/material';

// Every typed word must appear, so "3rd cse" finds "3rd Year - CSE - A".
const matchWords = (sections, { inputValue }) => {
    const words = inputValue.toLowerCase().split(/\s+/).filter(Boolean);
    return sections.filter((section) => {
        const text = `${section.name} ${section.academic_year || ''}`.toLowerCase();
        return words.every((word) => text.includes(word));
    });
};

const SectionPicker = ({ sections, value, onChange }) => {
    const chosen = sections.filter((section) => value.includes(section.id));
    const allChosen = chosen.length === sections.length;

    return (
        <Box>
            <Autocomplete
                multiple
                disableCloseOnSelect
                options={sections}
                value={chosen}
                onChange={(_, picked) => onChange(picked.map((section) => section.id))}
                getOptionLabel={(section) => section.name}
                getOptionKey={(section) => section.id}
                isOptionEqualToValue={(a, b) => a.id === b.id}
                filterOptions={matchWords}
                noOptionsText={sections.length === 0 ? 'No sections yet. Add one in the Sections tab.' : 'No match'}
                slotProps={{ listbox: { sx: { maxHeight: 240 } } }}
                renderOption={({ key, ...props }, section, { selected }) => (
                    <li key={key} {...props}>
                        <Checkbox checked={selected} size="small" sx={{ mr: 1, p: 0.5 }} tabIndex={-1} disableRipple />
                        <ListItemText primary={section.name} secondary={section.academic_year} sx={{ my: 0 }} />
                    </li>
                )}
                renderInput={(params) => (
                    <TextField
                        {...params}
                        label="Assigned Sections"
                        placeholder={chosen.length === 0 ? 'Search, e.g. 3rd CSE' : ''}
                    />
                )}
            />
            <Box
                sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1,
                    mt: 0.5,
                    pl: 1.75,
                }}
            >
                <Typography variant="caption" color={chosen.length === 0 ? 'warning.main' : 'text.secondary'}>
                    {chosen.length === 0
                        ? 'No section chosen. The teacher cannot take attendance until you assign one.'
                        : `${chosen.length} of ${sections.length} chosen`}
                </Typography>
                {sections.length > 0 && !allChosen && (
                    <Button
                        size="small"
                        sx={{ flexShrink: 0 }}
                        onClick={() => onChange(sections.map((section) => section.id))}
                    >
                        Select all
                    </Button>
                )}
            </Box>
        </Box>
    );
};

export default SectionPicker;
