import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import Login from './pages/Login';
import PrivateRoute from './components/PrivateRoute';
import Loader from './components/common/Loader';

const Landing = lazy(() => import('./pages/Landing'));
const StudentDashboard = lazy(() => import('./pages/StudentDashboard'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const FacultyDashboard = lazy(() => import('./pages/FacultyDashboard'));

function App() {
    return (
        <Router>
            <AuthProvider>
                <Suspense fallback={<Loader fullScreen />}>
                    <Routes>
                        <Route path="/" element={<Landing />} />
                        <Route path="/login" element={<Login />} />

                        <Route element={<PrivateRoute roles={['admin']} />}>
                            <Route path="/admin" element={<AdminDashboard />} />
                        </Route>

                        <Route element={<PrivateRoute roles={['faculty']} />}>
                            <Route path="/faculty" element={<FacultyDashboard />} />
                        </Route>

                        <Route element={<PrivateRoute roles={['student']} />}>
                            <Route path="/student" element={<StudentDashboard />} />
                        </Route>

                        <Route path="*" element={<Navigate to="/" replace />} />
                    </Routes>
                </Suspense>
            </AuthProvider>
        </Router>
    );
}

export default App;
