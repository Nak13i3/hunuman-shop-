import AgeGate from './components/AgeGate.jsx';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { StoreProvider } from './store.jsx';
import './styles.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <StoreProvider>
      <AgeGate>
      <App />
    </AgeGate>
    </StoreProvider>
  </StrictMode>,
);
