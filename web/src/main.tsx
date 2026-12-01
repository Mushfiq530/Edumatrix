import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider, ThemeProvider } from './hooks/contexts';
import { I18nProvider } from './lib/i18n';
import App from './App';
import './styles.css';
import './design-overrides.css';

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><BrowserRouter><I18nProvider><ThemeProvider><AuthProvider><App /></AuthProvider></ThemeProvider></I18nProvider></BrowserRouter></React.StrictMode>);
