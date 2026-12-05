import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import Viewer from './Viewer';
import './styles.css';

const isEditor = window.location.pathname === '/edit';
createRoot(document.getElementById('root')!).render(
  <React.StrictMode>{isEditor ? <App /> : <Viewer />}</React.StrictMode>,
);
