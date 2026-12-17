import { Dashboard } from './pages/Dashboard';
import { Landing } from './pages/Landing';

function App() {
  const path = window.location.pathname.replace(/\/+$/, '');
  if (path === '/dashboard') return <Dashboard />;
  return <Landing />;
}

export default App;
