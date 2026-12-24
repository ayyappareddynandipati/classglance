import React, { useId } from 'react';
import { FormControl, FormHelperText, InputLabel, Select } from '@mui/material';

/** A dropdown with a label, "*" when required, and its error below. */
const SelectField = ({ label, required, error, helperText, size, fullWidth, children, ...props }) => {
    const id = useId();
    return (
        <FormControl fullWidth={fullWidth} size={size} required={required} error={error}>
            <InputLabel id={id} shrink={props.displayEmpty || undefined}>
                {label}
            </InputLabel>
            <Select labelId={id} label={label} {...props}>
                {children}
            </Select>
            {helperText && <FormHelperText>{helperText}</FormHelperText>}
        </FormControl>
    );
};

export default SelectField;
