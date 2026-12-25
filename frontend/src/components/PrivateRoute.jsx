import React, { useEffect } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import Loader from './common/Loader';
import { useAuth } from '../context/AuthContext';

const PrivateRoute = ({ roles }) => {
    const { user, loading, hasRoleSession, switchRole, sessions } = useAuth();
    const requiredRoles = roles || [];
    const matchedRole = requiredRoles.length > 0 ? requiredRoles.find((role) => hasRoleSession(role)) : user?.role;

    useEffect(() => {
        if (matchedRole && user?.role !== matchedRole) {
            switchRole(matchedRole);
        }
    }, [matchedRole, user?.role, switchRole]);

    if (loading) return <Loader fullScreen />;
    if (requiredRoles.length > 0 && !matchedRole) return <Navigate to="/login" replace />;
    // The first password is still in use: the login page asks for a new one (the backend refuses everything else).
    if (matchedRole && sessions?.[matchedRole]?.first_login) return <Navigate to="/login" replace />;
    if (requiredRoles.length > 0 && matchedRole && !user) return <Loader fullScreen />;
    if (!user && requiredRoles.length === 0) return <Navigate to="/login" replace />;

    return <Outlet />;
};

export default PrivateRoute;
