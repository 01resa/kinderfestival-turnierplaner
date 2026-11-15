import { useRef, useState, type ReactNode } from 'react';
import AutorenewIcon from '@mui/icons-material/Autorenew';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import Container from '@mui/material/Container';
import Fab from '@mui/material/Fab';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { parseTournamentJson } from './data';
import { createTournament } from './domain/factory';
import { t } from './i18n';
import { useStore } from './state/store';
import { AppHeader } from './components/AppHeader';
import { ConfirmDialog } from './components/common';
import { NoticeSnackbar } from './components/NoticeSnackbar';
import { FieldGrid } from './components/schedule/FieldGrid';
import { MatchList } from './components/schedule/MatchList';
import { SettingsSection } from './components/settings/SettingsSection';
import { GenerateConfirmDialog, useGenerate } from './components/settings/useGenerate';
import { pickFile, shareElementAsImage } from './components/share';

export function App(props: { headerActions?: ReactNode }) {
  const status = useStore((s) => s.status);
  const tournament = useStore((s) => s.tournament);
  const hasSchedule = tournament.schedule !== null;
  const [settingsOpen, setSettingsOpen] = useState(() => !hasSchedule);
  const [highlight, setHighlight] = useState('');
  const [confirmNew, setConfirmNew] = useState(false);
  const scheduleRef = useRef<HTMLDivElement>(null);
  const { request, blocked } = useGenerate();

  if (status === 'loading') {
    return (
      <Box sx={{ display: 'grid', placeItems: 'center', minHeight: '100dvh' }} role="status" aria-live="polite">
        <Stack spacing={2} sx={{ alignItems: 'center' }}>
          <CircularProgress aria-hidden />
          <Typography>{t('app.loading')}</Typography>
        </Stack>
      </Box>
    );
  }

  const handleImport = async () => {
    const file = await pickFile('application/json,.json');
    if (!file) return;
    const result = parseTournamentJson(await file.text());
    if (result.ok) {
      useStore.getState().replace(result.tournament, {
        severity: 'success',
        message: 'undo.imported',
        params: { name: result.tournament.name },
      });
    } else {
      useStore.getState().notify({ severity: 'error', message: 'import.error', params: { errors: result.errors.join('; ') } });
    }
  };

  const handleShareImage = async () => {
    if (!scheduleRef.current) return;
    try {
      await shareElementAsImage(
        scheduleRef.current,
        `spielplan-${tournament.config.start.slice(0, 10)}`,
        t('image.shareTitle', { name: tournament.name }),
      );
    } catch (err) {
      console.error(err);
      useStore.getState().notify({ severity: 'error', message: 'image.error' });
    }
  };

  return (
    <>
      <Link
        href="#schedule"
        className="no-print"
        sx={{
          position: 'absolute',
          left: 8,
          top: -48,
          zIndex: 2000,
          bgcolor: 'background.paper',
          p: 1.5,
          borderRadius: 2,
          '&:focus': { top: 8 },
        }}
      >
        {t('app.skipToSchedule')}
      </Link>

      <AppHeader
        hasSchedule={hasSchedule}
        onPrint={() => window.print()}
        onShareImage={handleShareImage}
        onImport={handleImport}
        onNew={() => setConfirmNew(true)}
        extraActions={props.headerActions}
      />

      <Container component="main" maxWidth="xl" sx={{ py: 2, pb: 12, px: { xs: 2, sm: 3 } }}>
        <Box className="print-only" sx={{ display: 'none', mb: 2 }}>
          <Typography variant="h1">{tournament.name}</Typography>
        </Box>
        <Stack spacing={2}>
          {/* Oben: Einstellungen */}
          <SettingsSection expanded={settingsOpen} onToggle={setSettingsOpen} />

          {/* Mitte + unten: auf großen Bildschirmen nebeneinander */}
          <Box
            sx={{
              display: 'grid',
              gap: 2,
              gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 5fr) minmax(0, 6fr)' },
              alignItems: 'start',
              '@media print': { display: 'block', '& > * + *': { mt: 2, breakBefore: 'page' } },
            }}
          >
            <MatchList ref={scheduleRef} highlightTeamId={highlight} onHighlight={setHighlight} />
            <Box sx={{ position: { lg: 'sticky' }, top: { lg: 80 } }}>
              <FieldGrid highlightTeamId={highlight} />
            </Box>
          </Box>
        </Stack>
      </Container>

      <Fab
        variant="extended"
        color="primary"
        className="no-print"
        onClick={() => {
          request();
          if (!blocked) setSettingsOpen(false);
        }}
        disabled={blocked}
        sx={{ position: 'fixed', right: { xs: 16, sm: 24 }, bottom: { xs: 16, sm: 24 }, gap: 1 }}
      >
        <AutorenewIcon aria-hidden />
        {hasSchedule ? t('generate.recompute') : t('generate.button')}
      </Fab>

      <GenerateConfirmDialog />
      <ConfirmDialog
        open={confirmNew}
        title={t('confirm.new.title')}
        text={t('confirm.new.text')}
        confirmLabel={t('confirm.new.ok')}
        onConfirm={() => {
          useStore.getState().replace(createTournament(), { severity: 'info', message: 'undo.reset' });
          setSettingsOpen(true);
        }}
        onClose={() => setConfirmNew(false)}
      />
      <NoticeSnackbar />
    </>
  );
}
