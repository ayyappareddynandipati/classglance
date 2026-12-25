import AnalyticsView from '../../components/common/AnalyticsView';
import { saveCsv } from '../../utils/saveFile';

const downloadCsv = (rows) =>
    saveCsv(
        'attendance_analytics.csv',
        [
            'Name,Roll Number,Section,Sessions,Present,Late,Attendance %',
            ...rows.map((r) =>
                [
                    `"${r.name}"`,
                    r.roll_number,
                    `"${r.section_name}"`,
                    r.total_sessions,
                    r.present_count,
                    r.late_count,
                    r.attendance_percentage,
                ].join(','),
            ),
        ].join('\n'),
    );

const AdminAnalyticsTab = (props) => (
    <AnalyticsView
        {...props}
        allowAllSections
        downloadAnalyticsCsv={() => downloadCsv(props.analyticsData.students || [])}
        emptyDescription="Add students and run attendance sessions to view section analytics."
    />
);

export default AdminAnalyticsTab;
