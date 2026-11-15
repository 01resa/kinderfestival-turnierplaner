import { useEffect, useState, type ReactNode } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import TextField, { type TextFieldProps } from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { t } from '../i18n';

/** Leerer Zustand mit Erklärung und Call-to-Action. */
export function EmptyState(props: { icon: ReactNode; title: string; text: string; action?: ReactNode }) {
  return (
    <Box sx={{ textAlign: 'center', py: 4, px: 2, color: 'text.secondary' }}>
      <Box aria-hidden sx={{ fontSize: 48, color: 'primary.main', '& svg': { fontSize: 48 } }}>
        {props.icon}
      </Box>
      <Typography variant="h3" component="p" sx={{ color: 'text.primary', mt: 1 }}>
        {props.title}
      </Typography>
      <Typography sx={{ mt: 0.5, mb: props.action ? 2 : 0, maxWidth: 420, mx: 'auto' }}>{props.text}</Typography>
      {props.action}
    </Box>
  );
}

export function ConfirmDialog(props: {
  open: boolean;
  title: string;
  text: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog open={props.open} onClose={props.onClose} aria-labelledby="confirm-title" aria-describedby="confirm-text">
      <DialogTitle id="confirm-title">{props.title}</DialogTitle>
      <DialogContent>
        <DialogContentText id="confirm-text">{props.text}</DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={props.onClose}>{t('confirm.cancel')}</Button>
        <Button
          variant="contained"
          onClick={() => {
            props.onConfirm();
            props.onClose();
          }}
          autoFocus
        >
          {props.confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/**
 * Textfeld mit lokalem Entwurf: Ungültige Eingaben werden inline gemeldet,
 * aber nie in den Store übernommen – so geht beim Tippen nichts verloren.
 */
export function DraftTextField(
  props: Omit<TextFieldProps, 'value' | 'onChange' | 'error'> & {
    value: string;
    validate?: (value: string) => string | null;
    onCommit: (value: string) => void;
    /** Bei jeder gültigen Eingabe sofort übernehmen statt erst beim Verlassen. */
    live?: boolean;
  },
) {
  const { value, validate, onCommit, live, helperText, ...rest } = props;
  const [draft, setDraft] = useState(value);
  // Externe Änderungen (z. B. Rückgängig) übernehmen; ungültige Entwürfe bleiben sonst stehen.
  useEffect(() => setDraft(value), [value]);
  const error = validate?.(draft) ?? null;

  const commit = () => {
    if (!error && draft !== value) onCommit(draft);
  };

  return (
    <TextField
      {...rest}
      value={draft}
      error={!!error}
      helperText={error ?? helperText}
      onChange={(e) => {
        setDraft(e.target.value);
        if (live && !validate?.(e.target.value) && e.target.value !== value) onCommit(e.target.value);
      }}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
        if (e.key === 'Escape') setDraft(value);
      }}
    />
  );
}

export function SectionTitle(props: { id?: string; icon?: ReactNode; children: ReactNode; actions?: ReactNode }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', mb: 1.5 }}>
      {props.icon && (
        <Box aria-hidden sx={{ display: 'flex', color: 'primary.main' }}>
          {props.icon}
        </Box>
      )}
      <Typography variant="h2" id={props.id} sx={{ flexGrow: 1 }}>
        {props.children}
      </Typography>
      {props.actions}
    </Box>
  );
}
