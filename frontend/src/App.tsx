import React from 'react';
import { Dashboard } from './pages/Dashboard';
import { Landing } from './pages/Landing';

export const App: React.FC = () => {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (path === '/dashboard') {
    return <Dashboard />;
  }
  return <Landing />;
};

export default App;
