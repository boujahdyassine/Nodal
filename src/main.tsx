import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { installUiMotion } from './core/uiMotion';

installUiMotion();

createRoot(document.getElementById('root')!).render(<App />);
