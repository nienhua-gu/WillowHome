import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import Viewer from './Viewer';
import './styles.css';

const isViewer = window.location.pathname === '/view';
createRoot(document.getElementById('root')!).render(
  <React.StrictMode>{isViewer ? <Viewer /> : <App />}</React.StrictMode>,
);
