import React from 'react';
import AnalyticsView from '../../components/common/AnalyticsView';

const AdminAnalyticsTab = (props) => (
    <AnalyticsView
        {...props}
        allowAllSections
        emptyDescription="Add students and run attendance sessions to view section analytics."
    />
);

export default AdminAnalyticsTab;
