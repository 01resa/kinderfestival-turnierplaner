import RepeatIcon from '@mui/icons-material/Repeat';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import Chip from '@mui/material/Chip';
import Tooltip from '@mui/material/Tooltip';
import { t } from '../../i18n';

/** Markierungen für Derby (gleicher Verein) und Wiederholung. */
export function MatchFlags(props: { derby: boolean; meeting: number }) {
  return (
    <>
      {props.derby && (
        <Tooltip title={t('schedule.flag.derby.long')}>
          <Chip
            size="small"
            color="warning"
            icon={<WarningAmberIcon />}
            label={t('schedule.flag.derby')}
            aria-label={t('schedule.flag.derby.long')}
            sx={{ mr: 0.5, mt: 0.5 }}
          />
        </Tooltip>
      )}
      {props.meeting > 1 && (
        <Tooltip title={t('schedule.flag.repeat.long', { n: props.meeting })}>
          <Chip
            size="small"
            color="error"
            variant="outlined"
            icon={<RepeatIcon />}
            label={t('schedule.flag.repeat', { n: props.meeting })}
            aria-label={t('schedule.flag.repeat.long', { n: props.meeting })}
            sx={{ mr: 0.5, mt: 0.5 }}
          />
        </Tooltip>
      )}
    </>
  );
}
