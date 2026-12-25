import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import Login from './pages/Login';
import Landing from './pages/Landing';
import PrivateRoute from './components/PrivateRoute';
import FeedbackProvider from './components/common/FeedbackProvider';
import Loader from './components/common/Loader';

const StudentDashboard = lazy(() => import('./pages/StudentDashboard'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const FacultyDashboard = lazy(() => import('./pages/FacultyDashboard'));
const Privacy = lazy(() => import('./pages/Privacy'));
const NotFound = lazy(() => import('./pages/NotFound'));

function App() {
    return (
        <Router>
            <AuthProvider>
                <FeedbackProvider>
                    {/* The first Tab on every page: jump over the menu. Each page has a <main id="main">. */}
                    <a href="#main" className="skip-link">
                        Skip to content
                    </a>
                    <Suspense fallback={<Loader fullScreen />}>
                        <Routes>
                            <Route path="/" element={<Landing />} />
                            <Route path="/login" element={<Login />} />
                            <Route path="/privacy" element={<Privacy />} />

                            <Route element={<PrivateRoute roles={['admin']} />}>
                                <Route path="/admin" element={<AdminDashboard />} />
                            </Route>

                            <Route element={<PrivateRoute roles={['faculty']} />}>
                                <Route path="/faculty" element={<FacultyDashboard />} />
                            </Route>

                            <Route element={<PrivateRoute roles={['student']} />}>
                                <Route path="/student" element={<StudentDashboard />} />
                            </Route>

                            <Route path="*" element={<NotFound />} />
                        </Routes>
                    </Suspense>
                </FeedbackProvider>
            </AuthProvider>
        </Router>
    );
}

export default App;
