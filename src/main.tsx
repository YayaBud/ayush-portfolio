import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/instrument-sans';
import '@fontsource-variable/geist-mono';
import './styles/tokens.css';
import './styles/typography.css';
import './styles/layout.css';
import App from './App';
import { forced as forcedReduceMotion } from './hooks/useReducedMotion';

// the CSS half of the `?reduce-motion` preview (the OS setting is handled by the media query)
if (forcedReduceMotion()) document.documentElement.dataset.reduceMotion = '1';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
