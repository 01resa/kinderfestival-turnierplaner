import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { LIMITS } from '../../domain/limits';
import { fieldTypeSchema, type FieldType } from '../../domain/model';
import { t } from '../../i18n';
import { useStore } from '../../state/store';
import { DraftTextField } from '../common';

function intValidator(min: number, max: number) {
  return (value: string) => {
    const n = Number(value);
    return value.trim() !== '' && Number.isInteger(n) && n >= min && n <= max
      ? null
      : t('config.invalidNumber', { min, max });
  };
}

function NumberField(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  helperText?: string;
  onCommit: (n: number) => void;
}) {
  return (
    <DraftTextField
      label={props.label}
      type="number"
      value={String(props.value)}
      validate={intValidator(props.min, props.max)}
      onCommit={(v) => props.onCommit(Number(v))}
      helperText={props.helperText ?? ' '}
      live
      slotProps={{ htmlInput: { min: props.min, max: props.max, inputMode: 'numeric' } }}
    />
  );
}

const fieldTypes = fieldTypeSchema.options;

export function TournamentSettingsStep() {
  const tournament = useStore((s) => s.tournament);
  const { setConfig, setFieldCount, setName, addField, updateField, removeField } = useStore.getState();
  const { config, fields } = tournament;

  return (
    <Stack spacing={3}>
      <Typography color="text.secondary">{t('step.settings.hint')}</Typography>
      <Box
        sx={{
          display: 'grid',
          gap: 2,
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', md: 'repeat(3, minmax(0, 1fr))' },
        }}
      >
        <DraftTextField
          label={t('settings.tournamentName')}
          value={tournament.name}
          validate={(v) => (v.trim() ? null : t('clubs.nameRequired'))}
          onCommit={(v) => setName(v.trim())}
          helperText=" "
          slotProps={{ htmlInput: { maxLength: 100 } }}
        />
        <DraftTextField
          label={t('config.start')}
          type="datetime-local"
          value={config.start}
          validate={(v) => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) ? null : t('config.invalidDate'))}
          onCommit={(v) => setConfig({ start: v })}
          helperText=" "
          live
          slotProps={{ inputLabel: { shrink: true }, htmlInput: { step: 60 } }}
        />
        <NumberField
          label={t('config.rounds')}
          value={config.rounds}
          min={1}
          max={LIMITS.maxRounds}
          helperText={t('config.rounds.help')}
          onCommit={(rounds) => setConfig({ rounds })}
        />
        <NumberField
          label={t('config.gameDuration')}
          value={config.gameDurationMin}
          min={1}
          max={120}
          onCommit={(gameDurationMin) => setConfig({ gameDurationMin })}
        />
        <NumberField
          label={t('config.break')}
          value={config.breakMin}
          min={0}
          max={60}
          onCommit={(breakMin) => setConfig({ breakMin })}
        />
        <NumberField
          label={t('config.fieldCount')}
          value={fields.length}
          min={1}
          max={20}
          onCommit={setFieldCount}
        />
      </Box>

      <Box component="section" aria-labelledby="fields-heading">
        <Typography variant="h3" id="fields-heading" sx={{ mb: 1.5 }}>
          {t('fields.title')}
        </Typography>
        <Stack component="ol" spacing={1.5} sx={{ m: 0, p: 0 }}>
          {fields.map((field) => (
            <Card
              component="li"
              key={field.id}
              sx={{
                listStyle: 'none',
                p: 1.5,
                display: 'grid',
                gap: 1.5,
                alignItems: 'start',
                gridTemplateColumns: { xs: '1fr auto', md: 'minmax(0,2fr) minmax(0,1.3fr) minmax(0,2fr) auto' },
              }}
            >
              <DraftTextField
                label={t('fields.name')}
                value={field.name}
                validate={(v) => (v.trim() ? null : t('clubs.nameRequired'))}
                onCommit={(v) => updateField(field.id, { name: v.trim() })}
                size="small"
                slotProps={{ htmlInput: { maxLength: 60 } }}
              />
              <Tooltip title={fields.length <= 1 ? t('fields.minOne') : t('fields.remove', { name: field.name })}>
                <Box component="span" sx={{ gridColumn: { md: 4 }, gridRow: { md: 1 } }}>
                  <IconButton
                    aria-label={t('fields.remove', { name: field.name })}
                    disabled={fields.length <= 1}
                    onClick={() => removeField(field.id)}
                  >
                    <DeleteOutlineIcon />
                  </IconButton>
                </Box>
              </Tooltip>
              <TextField
                select
                size="small"
                label={t('fields.type')}
                value={field.type}
                onChange={(e) => updateField(field.id, { type: e.target.value as FieldType })}
                sx={{ gridColumn: { xs: '1 / -1', md: 'auto' } }}
              >
                {fieldTypes.map((type) => (
                  <MenuItem key={type} value={type}>
                    {t(`fields.type.${type}`)}
                  </MenuItem>
                ))}
              </TextField>
              <DraftTextField
                label={t('fields.note')}
                value={field.note ?? ''}
                onCommit={(v) => updateField(field.id, { note: v.trim() || undefined })}
                size="small"
                sx={{ gridColumn: { xs: '1 / -1', md: 'auto' } }}
                slotProps={{ htmlInput: { maxLength: 120 } }}
              />
            </Card>
          ))}
        </Stack>
        <Button startIcon={<AddIcon />} onClick={addField} sx={{ mt: 1 }} disabled={fields.length >= 20}>
          {t('fields.add')}
        </Button>
      </Box>
    </Stack>
  );
}
