import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/direction-1.css';
import './styles/direction-2.css';
import './styles/direction-3.css';
import './styles/direction-4.css';
import './styles/direction-5.css';
import './styles/direction-6.css';

const container = document.getElementById('root');
if (container === null) throw new Error('Root element #root is missing from index.html');

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
