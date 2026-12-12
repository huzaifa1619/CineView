import { lazy, Suspense } from 'react';
import { Navigate, Outlet, Routes, Route } from 'react-router-dom';
import HomePage from '../pages/HomePage';
import ProtectedRoute from '../components/ProtectedRoute';

const MoviesPage = lazy(() => import('../pages/MoviesPage'));
const MovieDetailsPage = lazy(() => import('../pages/MovieDetailsPage'));
const CinemaDetailsPage = lazy(() => import('../pages/CinemaDetailsPage'));
const LoginPage = lazy(() => import('../pages/LoginPage'));
const SignupPage = lazy(() => import('../pages/SignupPage'));
const SeatSelectionPage = lazy(() => import('../pages/SeatSelectionPage'));
const CheckoutPage = lazy(() => import('../pages/CheckoutPage'));
const BookingConfirmationPage = lazy(() => import('../pages/BookingConfirmationPage'));
const MyBookingsPage = lazy(() => import('../pages/MyBookingsPage'));
const DigitalTicketPage = lazy(() => import('../pages/DigitalTicketPage'));
const VerifyTicketPage = lazy(() => import('../pages/VerifyTicketPage'));
const AccountPage = lazy(() => import('../pages/AccountPage'));
const AdminDashboardPage = lazy(() => import('../pages/admin/AdminDashboardPage'));
const AdminMoviesPage = lazy(() => import('../pages/admin/AdminMoviesPage'));
const AdminCinemasPage = lazy(() => import('../pages/admin/AdminCinemasPage'));
const AdminShowtimesPage = lazy(() => import('../pages/admin/AdminShowtimesPage'));
const AdminMovieEditorPage = lazy(() => import('../pages/admin/AdminMovieEditorPage'));
const AdminCinemaEditorPage = lazy(() => import('../pages/admin/AdminCinemaEditorPage'));
const AdminHallsPage = lazy(() => import('../pages/admin/AdminHallsPage'));
const AdminShowtimeEditorPage = lazy(() => import('../pages/admin/AdminShowtimeEditorPage'));
const AdminBookingsPage = lazy(() => import('../pages/admin/AdminBookingsPage'));
const AdminBookingDetailsPage = lazy(() => import('../pages/admin/AdminBookingDetailsPage'));
const AdminUsersPage = lazy(() => import('../pages/admin/AdminUsersPage'));
const AdminReportsPage = lazy(() => import('../pages/admin/AdminReportsPage'));
const adminLoading = <div role="status" className="grid min-h-screen place-items-center bg-[#080808] text-neutral-300">Loading admin page…</div>;

export default function AppRoutes() {
  return (
    <Routes>
      {/* Public routes */}
      <Route path="/" element={<HomePage />} />
      <Route path="/movies" element={<MoviesPage />} />
      <Route path="/movies/:id" element={<MovieDetailsPage />} />
      <Route path="/cinemas/:id" element={<CinemaDetailsPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />

      {/* Protected booking & checkout routes */}
      <Route
        path="/booking"
        element={
          <ProtectedRoute>
            <SeatSelectionPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/checkout"
        element={
          <ProtectedRoute>
            <CheckoutPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/checkout/:showtimeId"
        element={
          <ProtectedRoute>
            <CheckoutPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/booking-confirmation/:bookingReference"
        element={
          <ProtectedRoute>
            <BookingConfirmationPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/my-bookings"
        element={
          <ProtectedRoute>
            <MyBookingsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/tickets/:bookingReference"
        element={
          <ProtectedRoute>
            <DigitalTicketPage />
          </ProtectedRoute>
        }
      />
      <Route path="/account/:section?" element={<ProtectedRoute>
        <Suspense fallback={<div role="status" className="grid min-h-screen place-items-center">Loading account settings…</div>}>
          <AccountPage />
        </Suspense>
      </ProtectedRoute>} />
      <Route path="/verify-ticket/:token" element={<VerifyTicketPage />} />

      <Route
        path="/admin"
        element={
          <ProtectedRoute requiredRole="admin">
            <Suspense fallback={adminLoading}>
              <Outlet />
            </Suspense>
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<AdminDashboardPage />} />
        <Route path="movies" element={<AdminMoviesPage />} />
        <Route path="movies/new" element={<AdminMovieEditorPage />} />
        <Route path="movies/:id/edit" element={<AdminMovieEditorPage />} />
        <Route path="cinemas" element={<AdminCinemasPage />} />
        <Route path="cinemas/new" element={<AdminCinemaEditorPage />} />
        <Route path="cinemas/:id/edit" element={<AdminCinemaEditorPage />} />
        <Route path="cinemas/halls" element={<AdminHallsPage key="workspace" />} />
        <Route path="cinemas/halls/new" element={<AdminHallsPage key="create" creating />} />
        <Route path="showtimes" element={<AdminShowtimesPage />} />
        <Route path="showtimes/new" element={<AdminShowtimeEditorPage />} />
        <Route path="showtimes/:id/edit" element={<AdminShowtimeEditorPage />} />
        <Route path="bookings" element={<AdminBookingsPage />} />
        <Route path="bookings/:reference" element={<AdminBookingDetailsPage />} />
        <Route path="users" element={<AdminUsersPage />} />
        <Route path="reports" element={<AdminReportsPage />} />
      </Route>

      {/* Catch-all 404 */}
      <Route
        path="*"
        element={
          <div
            className="min-h-screen flex flex-col items-center justify-center gap-4"
            style={{ background: '#080808' }}
          >
            <span className="text-6xl font-black" style={{ color: '#E50914' }}>
              404
            </span>
            <p style={{ color: '#A3A3A3' }}>Page not found.</p>
            <a href="/" className="text-sm underline" style={{ color: '#E50914' }}>
              Go home
            </a>
          </div>
        }
      />
    </Routes>
  );
}
