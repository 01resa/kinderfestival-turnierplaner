import { useState } from 'react';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import TuneIcon from '@mui/icons-material/Tune';
import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Step from '@mui/material/Step';
import StepButton from '@mui/material/StepButton';
import Stepper from '@mui/material/Stepper';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import type { Theme } from '@mui/material/styles';
import { t } from '../../i18n';
import { useStore } from '../../state/store';
import { ClubsTeamsStep } from './ClubsTeamsStep';
import { GenerateStep } from './GenerateStep';
import { TournamentSettingsStep } from './TournamentSettingsStep';

const steps = [
  { label: 'step.clubs', Component: ClubsTeamsStep },
  { label: 'step.settings', Component: TournamentSettingsStep },
  { label: 'step.generate', Component: GenerateStep },
] as const;

export function SettingsSection(props: { expanded: boolean; onToggle: (expanded: boolean) => void }) {
  const tournament = useStore((s) => s.tournament);
  const wide = useMediaQuery((theme: Theme) => theme.breakpoints.up('md'));
  const [active, setActive] = useState(() => (tournament.clubs.length === 0 ? 0 : 2));
  const StepContent = steps[active]!.Component;

  const completed = [
    tournament.teams.length >= 2,
    true,
    tournament.schedule !== null,
  ];

  return (
    <Accordion
      expanded={props.expanded}
      onChange={(_, open) => props.onToggle(open)}
      component="section"
      aria-label={t('settings.title')}
      className="no-print"
    >
      <AccordionSummary
        expandIcon={<ExpandMoreIcon />}
        aria-controls="settings-content"
        id="settings-header"
        sx={{ '& .MuiAccordionSummary-content': { alignItems: 'center', gap: 1.5, minWidth: 0 } }}
      >
        <TuneIcon color="primary" aria-hidden />
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h2" component="h2">
            {t('settings.title')}
          </Typography>
          <Typography variant="body2" color="text.secondary" noWrap>
            {t('settings.summary', {
              clubs: tournament.clubs.length,
              teams: tournament.teams.length,
              rounds: tournament.config.rounds,
              fields: tournament.fields.length,
            })}
          </Typography>
        </Box>
      </AccordionSummary>
      <AccordionDetails id="settings-content">
        <Stepper
          nonLinear
          activeStep={active}
          orientation={wide ? 'horizontal' : 'vertical'}
          sx={{ mb: 3 }}
        >
          {steps.map((step, i) => (
            <Step key={step.label} completed={completed[i]}>
              <StepButton
                id={`step-tab-${i}`}
                aria-controls="step-panel"
                onClick={() => setActive(i)}
                optional={
                  i === 1 ? (
                    <Typography variant="caption" color="text.secondary">
                      {t('step.optional')}
                    </Typography>
                  ) : undefined
                }
              >
                {t(step.label)}
              </StepButton>
            </Step>
          ))}
        </Stepper>

        <Box role="tabpanel" id="step-panel" aria-labelledby={`step-tab-${active}`}>
          <StepContent />
        </Box>

        <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 3, gap: 1 }}>
          <Button disabled={active === 0} onClick={() => setActive((a) => a - 1)}>
            {t('step.back')}
          </Button>
          {active < steps.length - 1 && (
            <Button variant="contained" onClick={() => setActive((a) => a + 1)}>
              {t('step.next')}
            </Button>
          )}
        </Box>
      </AccordionDetails>
    </Accordion>
  );
}
