import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../renderer/index.css';
import { MobileApp } from './MobileApp';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Elemento #root não encontrado.');
}

createRoot(rootElement).render(
  <StrictMode>
    <MobileApp />
  </StrictMode>
);
