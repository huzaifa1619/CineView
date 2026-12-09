import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import PreferredCinemaProvider from './context/PreferredCinemaProvider';
import App from './App';
import './styles/index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <PreferredCinemaProvider>
          <App />
        </PreferredCinemaProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
