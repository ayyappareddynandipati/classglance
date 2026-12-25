import { useId } from 'react';
import { FormControl, InputLabel, MenuItem, Select } from '@mui/material';

/** A dropdown filter. `options` are [{ value, label }]; `all` is the text of the empty choice, if there is one. */
const FilterSelect = ({ label, all, options, value, onChange, minWidth = 150 }) => {
    const labelId = useId();
    return (
        <FormControl size="small" sx={{ minWidth }}>
            <InputLabel id={labelId} shrink>
                {label}
            </InputLabel>
            <Select
                labelId={labelId}
                displayEmpty
                notched
                value={value}
                label={label}
                onChange={(e) => onChange(e.target.value)}
            >
                {all && <MenuItem value="">{all}</MenuItem>}
                {options.map((option) => (
                    <MenuItem key={option.value} value={option.value}>
                        {option.label}
                    </MenuItem>
                ))}
            </Select>
        </FormControl>
    );
};

export default FilterSelect;
