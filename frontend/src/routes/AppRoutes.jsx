import { Routes, Route } from 'react-router-dom';
import HomePage        from '../pages/HomePage';
import LoginPage       from '../pages/LoginPage';
import SignupPage      from '../pages/SignupPage';
import BookingDemoPage from '../pages/BookingDemoPage';
import ProtectedRoute  from '../components/ProtectedRoute';

export default function AppRoutes() {
  return (
    <Routes>
      {/* Public routes */}
      <Route path="/"       element={<HomePage />} />
      <Route path="/login"  element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />

      {/* Protected routes — Module 1 demo */}
      <Route
        path="/booking"
        element={
          <ProtectedRoute>
            <BookingDemoPage />
          </ProtectedRoute>
        }
      />

      {/* Catch-all 404 */}
      <Route
        path="*"
        element={
          <div className="min-h-screen flex flex-col items-center justify-center gap-4" style={{ background: '#080808' }}>
            <span className="text-6xl font-black" style={{ color: '#E50914' }}>404</span>
            <p style={{ color: '#A3A3A3' }}>Page not found.</p>
            <a href="/" className="text-sm underline" style={{ color: '#E50914' }}>Go home</a>
          </div>
        }
      />
    </Routes>
  );
}
