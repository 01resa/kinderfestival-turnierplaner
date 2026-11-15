import { useEffect, useState } from 'react';
import InstallMobileIcon from '@mui/icons-material/InstallMobile';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Snackbar from '@mui/material/Snackbar';
import Alert from '@mui/material/Alert';
import Tooltip from '@mui/material/Tooltip';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { t } from '../i18n';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** Fängt den Browser-Installationsdialog ab, um ihn per Button anzubieten. */
function useInstallPrompt() {
  const [event, setEvent] = useState<BeforeInstallPromptEvent | null>(null);
  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvent(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setEvent(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = async () => {
    if (!event) return;
    await event.prompt();
    await event.userChoice;
    setEvent(null);
  };
  return { canInstall: !!event, install };
}

/** Installieren-Button für die App-Leiste (nur sichtbar, wenn der Browser es anbietet). */
export function InstallButton() {
  const { canInstall, install } = useInstallPrompt();
  if (!canInstall) return null;
  return (
    <>
      <Tooltip title={t('header.install')}>
        <IconButton aria-label={t('header.install')} onClick={install} sx={{ display: { sm: 'none' } }}>
          <InstallMobileIcon />
        </IconButton>
      </Tooltip>
      <Button
        variant="outlined"
        startIcon={<InstallMobileIcon />}
        onClick={install}
        sx={{ display: { xs: 'none', sm: 'inline-flex' } }}
      >
        {t('header.install')}
      </Button>
    </>
  );
}

/** Registriert den Service Worker und meldet Offline-Bereitschaft bzw. Updates. */
export function ServiceWorkerNotices() {
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  const close = () => {
    setOfflineReady(false);
    setNeedRefresh(false);
  };

  return (
    <Snackbar
      open={offlineReady || needRefresh}
      onClose={(_, reason) => reason !== 'clickaway' && offlineReady && close()}
      autoHideDuration={needRefresh ? null : 5000}
      anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      className="no-print"
    >
      <Alert
        severity={needRefresh ? 'info' : 'success'}
        variant="filled"
        onClose={close}
        action={
          needRefresh ? (
            <Button color="inherit" size="small" onClick={() => void updateServiceWorker(true)}>
              {t('header.updateNow')}
            </Button>
          ) : undefined
        }
      >
        {needRefresh ? t('header.updateAvailable') : t('header.offlineReady')}
      </Alert>
    </Snackbar>
  );
}
