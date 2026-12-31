import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'virtual:house-theme.css';
import { App } from './app.tsx';
import { plainPath } from './address.ts';
import { holdPageFaults } from './faults.ts';
import { Guard } from './guard.tsx';
import { screenAt } from './places.ts';

holdPageFaults(() => screenAt(plainPath(location.pathname)));
const root = document.getElementById('root');
if (!root) throw new Error('The page has no place to begin.');
createRoot(root).render(<StrictMode><Guard screen="app"><App /></Guard></StrictMode>);
