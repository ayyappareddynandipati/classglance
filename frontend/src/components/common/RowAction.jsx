import { IconButton, Tooltip } from '@mui/material';

/** An icon button in a table row. `of` names the row, so a screen reader says "Delete Student Asha". */
const RowAction = ({ title, of, icon: Icon, color, onClick }) => (
    <Tooltip title={title}>
        <IconButton size="small" color={color} aria-label={`${title} ${of}`} onClick={onClick}>
            <Icon />
        </IconButton>
    </Tooltip>
);

export default RowAction;
