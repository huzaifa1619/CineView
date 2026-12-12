import React from 'react';
import ReactDOM from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import PreferredCinemaProvider from './context/PreferredCinemaProvider';
import App from './App';
import Toasts from './components/Toasts';
import './styles/index.css';

// Give direct document visits distinct keys while preserving the key on refresh.
const entry = window.history.state;
if (!entry?.key) {
  window.history.replaceState({ ...entry, key: Math.random().toString(36).slice(2) }, '');
}

const router = createBrowserRouter([{ path: '*', element: <App /> }]);

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Toasts>
      <AuthProvider>
        <PreferredCinemaProvider>
          {/* Search input values come from the URL and must update between keystrokes. */}
          <RouterProvider router={router} useTransitions={false} />
        </PreferredCinemaProvider>
      </AuthProvider>
    </Toasts>
  </React.StrictMode>
);
