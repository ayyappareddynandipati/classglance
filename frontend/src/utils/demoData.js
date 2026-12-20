// Live demo: the backend serves real read-only demo accounts (POST /auth/demo-login).
export const READ_ONLY_DEMO_EVENT = 'classglance:read-only';

// The three demo roles shown on the "Try the live demo" buttons.
export const DEMO_ROLES = [
    { role: 'admin', label: 'Admin', note: 'view all' },
    { role: 'faculty', label: 'Faculty', note: 'live class' },
    { role: 'student', label: 'Student', note: 'my attendance' },
];
