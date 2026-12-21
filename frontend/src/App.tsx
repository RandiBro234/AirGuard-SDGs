import React from 'react';
import { AlertVerification } from './pages/AlertVerification';
import { Dashboard } from './pages/Dashboard';
import { Landing } from './pages/Landing';

export const App: React.FC = () => {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (path === '/dashboard') {
    return <Dashboard />;
  }
  if (path === '/verifikasi-alert') {
    return <AlertVerification />;
  }
  return <Landing />;
};

export default App;
