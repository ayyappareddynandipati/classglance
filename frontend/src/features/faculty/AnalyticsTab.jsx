import React from 'react';
import AnalyticsView from '../../components/common/AnalyticsView';

const FacultyAnalyticsTab = (props) => (
    <AnalyticsView
        {...props}
        allowAllSections={false}
        emptyDescription="Run attendance sessions to view section attendance rates."
    />
);

export default FacultyAnalyticsTab;
