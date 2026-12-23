import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import './index.css';
import App from './App.jsx';
import AdminScreen from './admin/AdminScreen.jsx';
import {SessionProvider} from './auth/session';
import {setupAnalytics} from './analytics/analytics';
import {AccessibilityProvider} from './a11y/AccessibilityProvider';

const isAdmin = window.location.pathname === '/admin' || window.location.pathname.startsWith('/admin/');

// The management page is not product usage, so it is not measured.
if (!isAdmin) setupAnalytics();

createRoot(document.getElementById('root')).render(
  isAdmin ? (
    <StrictMode>
      <AdminScreen />
    </StrictMode>
  ) : (
    <StrictMode>
      <SessionProvider>
        <AccessibilityProvider>
          <App />
        </AccessibilityProvider>
      </SessionProvider>
    </StrictMode>
  ),
);
