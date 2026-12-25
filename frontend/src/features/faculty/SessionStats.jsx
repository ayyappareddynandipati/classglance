import { Box } from '@mui/material';
import StatCard from '../../components/common/StatCard';
import SessionTimer from './SessionTimer';

/** Four numbers about the session. Two of them are buttons that choose the list in the log (`view`). */
const SessionStats = ({ live, view, setView }) => {
    const toggle = (name) => setView(view === name ? 'attendance' : name);
    return (
        <Box
            sx={{
                display: 'grid',
                gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, 1fr)' },
                gap: { xs: 1.5, sm: 2.5 },
                mb: 3,
            }}
        >
            <StatCard label="Session Duration" value={<SessionTimer clock={live.clock} />} mono />
            <StatCard
                label="Students Detected"
                value={live.detected.length}
                color="success.main"
                selected={view === 'detected'}
                onClick={() => toggle('detected')}
            />
            <StatCard
                label="Total Logs"
                value={live.preview ? `${live.logs.length} (preview)` : live.logs.length}
                color="primary.main"
                selected={view === 'total'}
                onClick={() => toggle('total')}
            />
            <StatCard
                label="Session Status"
                value={
                    <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Box
                            component="span"
                            sx={{
                                width: 8,
                                height: 8,
                                borderRadius: '50%',
                                bgcolor: live.isActive ? 'success.main' : 'text.disabled',
                            }}
                        />
                        {live.isActive ? 'Active' : 'Inactive'}
                    </Box>
                }
            />
        </Box>
    );
};

export default SessionStats;
