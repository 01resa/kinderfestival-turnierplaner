import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider } from '@mui/material/styles';
import '@fontsource/roboto/latin-400.css';
import '@fontsource/roboto/latin-500.css';
import '@fontsource/roboto/latin-700.css';
import './index.css';
import { App } from './App';
import { InstallButton, ServiceWorkerNotices } from './pwa/PwaControls';
import { startPersistence, useStore } from './state/store';
import { theme } from './theme';

startPersistence();
void useStore.getState().load();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider theme={theme} defaultMode="system">
      <CssBaseline enableColorScheme />
      <App headerActions={<InstallButton />} />
      <ServiceWorkerNotices />
    </ThemeProvider>
  </StrictMode>,
);
