import React from 'react';
import ReactDOM from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import PreferredCinemaProvider from './context/PreferredCinemaProvider';
import App from './App';
import Toasts from './components/Toasts';
import './styles/index.css';

const router = createBrowserRouter([{ path: '*', element: <App /> }]);

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Toasts>
      <AuthProvider>
        <PreferredCinemaProvider>
          <RouterProvider router={router} />
        </PreferredCinemaProvider>
      </AuthProvider>
    </Toasts>
  </React.StrictMode>
);
