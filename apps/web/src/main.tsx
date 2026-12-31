import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'virtual:house-theme.css';
import './page.css';
import { Page } from './page.tsx';

const root = document.getElementById('root');
if (!root) throw new Error('The page has no place to begin.');
createRoot(root).render(<StrictMode><Page /></StrictMode>);
