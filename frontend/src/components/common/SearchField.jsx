import { InputAdornment, TextField } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';

const startAdornment = (
    <InputAdornment position="start">
        <SearchIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
    </InputAdornment>
);

/** A search box. The placeholder is also its name for screen readers, unless it has a label. */
const SearchField = ({ value, onChange, placeholder, label, sx }) => (
    <TextField
        size="small"
        label={label}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        sx={sx}
        slotProps={{ input: { startAdornment }, htmlInput: { 'aria-label': label ? undefined : placeholder } }}
    />
);

export default SearchField;
