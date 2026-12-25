import React from 'react';
import { TextField, Typography } from '@mui/material';
import { dateRangeError } from '../../utils/dateRange';

/** Start and end date of a filter row, with a message when they are the wrong way round. */
const DateRangeFields = ({ filters, onChange }) => {
    const error = dateRangeError(filters);
    return (
        <>
            {[
                ['start_date', 'Start Date'],
                ['end_date', 'End Date'],
            ].map(([field, label]) => (
                <TextField
                    key={field}
                    label={label}
                    type="date"
                    size="small"
                    slotProps={{ inputLabel: { shrink: true } }}
                    error={Boolean(error)}
                    value={filters[field]}
                    onChange={(e) => onChange({ ...filters, [field]: e.target.value })}
                />
            ))}
            {error && (
                // Last in the row, on its own line, so the fields and buttons stay where they are.
                <Typography role="alert" variant="body2" color="error" sx={{ order: 1, flexBasis: '100%' }}>
                    {error}
                </Typography>
            )}
        </>
    );
};

export default DateRangeFields;
