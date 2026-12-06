import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import Viewer from './Viewer';
import { chooseLang, resolveLang, type Lang } from './i18n';
import { useState } from 'react';
import './styles.css';

const isEditor = window.location.pathname === '/edit';
const initialLang = isEditor ? 'en' : resolveLang();
document.documentElement.lang = initialLang;

// Viewer with its language; switching keeps the 3D scene and only swaps the text.
function ViewerRoot() {
  const [lang, setLang] = useState<Lang>(initialLang);
  return <Viewer lang={lang} onLang={l => { chooseLang(l); setLang(l); }} />;
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>{isEditor ? <App /> : <ViewerRoot />}</React.StrictMode>,
);
