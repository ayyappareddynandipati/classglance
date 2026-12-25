import { Box } from '@mui/material';

const group = { display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' };

/** The row above a table: filters on the left, `actions` on the right. */
const ListToolbar = ({ children, actions }) => (
    <Box sx={{ ...group, justifyContent: 'space-between', gap: 2, mb: 3 }}>
        <Box sx={group}>{children}</Box>
        <Box sx={group}>{actions}</Box>
    </Box>
);

export default ListToolbar;
