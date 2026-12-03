import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ProveedorDeReel } from './components/reel/contexto';
import { LienzoDeReel } from './components/reel/lienzo';
import './index.css';
import './estudio.css';
import './navegacion.css';
import './movimiento.css';
import './inicio.css';

// El lienzo del reel va antes que el estudio: con un reel activo queda de fondo y el estudio flota encima.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ProveedorDeReel>
      <LienzoDeReel />
      <App />
    </ProveedorDeReel>
  </StrictMode>,
);
