import AutorenewIcon from '@mui/icons-material/Autorenew';
import CasinoIcon from '@mui/icons-material/Casino';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { t } from '../../i18n';
import { useStore } from '../../state/store';
import { issueText, useFeasibility, useGenerate } from './useGenerate';

export function IssueList() {
  const issues = useFeasibility();
  const clubs = useStore((s) => s.tournament.clubs);
  const clubName = (id: string) => clubs.find((c) => c.id === id)?.name ?? '?';
  if (issues.length === 0) {
    return <Alert severity="success">{t('generate.allGood')}</Alert>;
  }
  return (
    <Stack spacing={1} component="ul" sx={{ m: 0, p: 0, listStyle: 'none' }} aria-live="polite">
      {issues.map((issue, i) => (
        <Alert component="li" key={`${issue.code}-${i}`} severity={issue.severity}>
          {issueText(issue, clubName)}
        </Alert>
      ))}
    </Stack>
  );
}

export function GenerateStep() {
  const { request, blocked, hasSchedule } = useGenerate();
  return (
    <Stack spacing={2}>
      <Typography color="text.secondary">{t('step.generate.hint')}</Typography>
      <IssueList />
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
        <Button variant="contained" startIcon={<AutorenewIcon />} onClick={() => request()} disabled={blocked}>
          {hasSchedule ? t('generate.recompute') : t('generate.button')}
        </Button>
        {hasSchedule && (
          <Button
            variant="outlined"
            startIcon={<CasinoIcon />}
            onClick={() => request(true)}
            disabled={blocked}
            title={t('generate.variant.help')}
          >
            {t('generate.variant')}
          </Button>
        )}
      </Stack>
    </Stack>
  );
}
