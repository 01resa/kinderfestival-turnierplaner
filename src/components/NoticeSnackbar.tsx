import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Snackbar from '@mui/material/Snackbar';
import { t } from '../i18n';
import { useStore } from '../state/store';

/** Rückmeldungen inkl. „Rückgängig“ für destruktive Aktionen. */
export function NoticeSnackbar() {
  const notice = useStore((s) => s.notice);
  const { undo, dismissNotice } = useStore.getState();

  return (
    <Snackbar
      key={notice?.id}
      open={!!notice}
      autoHideDuration={notice?.undo ? 10_000 : 5_000}
      onClose={(_, reason) => reason !== 'clickaway' && dismissNotice()}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      sx={{ bottom: { xs: 88, sm: 24 } }}
      className="no-print"
    >
      <Alert
        severity={notice?.severity ?? 'info'}
        variant="filled"
        onClose={dismissNotice}
        sx={{ alignItems: 'center' }}
        action={
          notice?.undo ? (
            <Button color="inherit" size="small" onClick={undo} sx={{ fontWeight: 700 }}>
              {t('undo.action')}
            </Button>
          ) : undefined
        }
      >
        {notice ? t(notice.message, notice.params) : ''}
      </Alert>
    </Snackbar>
  );
}
