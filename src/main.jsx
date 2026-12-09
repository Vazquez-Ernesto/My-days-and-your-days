import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { StoreProvider } from './state/store.jsx';
import '@fontsource-variable/nunito'; // tipografía incluida en la app (funciona sin internet)
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <StoreProvider>
      <App />
    </StoreProvider>
  </React.StrictMode>,
);

// El service worker se registra desde index.html (lo agrega vite.config.js al compilar).
