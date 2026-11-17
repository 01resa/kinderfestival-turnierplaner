import { useRef, useState, type ChangeEvent, type ClipboardEvent } from 'react';
import AddIcon from '@mui/icons-material/Add';
import AddPhotoAlternateIcon from '@mui/icons-material/AddPhotoAlternateOutlined';
import ContentPasteIcon from '@mui/icons-material/ContentPaste';
import FileUploadIcon from '@mui/icons-material/FileUploadOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import EditIcon from '@mui/icons-material/Edit';
import GroupsIcon from '@mui/icons-material/Groups';
import PaletteIcon from '@mui/icons-material/Palette';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { normalizeHex } from '../../domain/color';
import type { Club, Team } from '../../domain/model';
import { LIMITS } from '../../domain/limits';
import { CLUB_COLORS, teamDisplayName, teamsOfClub } from '../../domain/teams';
import { t } from '../../i18n';
import { useStore } from '../../state/store';
import { outlineShadowSx, outlineSx } from '../clubColorSx';
import { DraftTextField, EmptyState } from '../common';
import { canReadClipboard, imageFromClipboardData, LOGO_ACCEPT, LogoError, processLogo, readClipboardImage } from '../logo';
import { pickFile } from '../share';

function useClubNameValidator(ownId?: string) {
  const clubs = useStore((s) => s.tournament.clubs);
  return (value: string) => {
    const name = value.trim();
    if (!name) return t('clubs.nameRequired');
    if (clubs.some((c) => c.id !== ownId && c.name.trim().toLowerCase() === name.toLowerCase())) {
      return t('clubs.nameDuplicate');
    }
    return null;
  };
}

function AddClubForm() {
  const addClub = useStore((s) => s.addClub);
  const full = useStore((s) => s.tournament.clubs.length >= LIMITS.maxClubs);
  const validate = useClubNameValidator();
  const [name, setName] = useState('');
  const [touched, setTouched] = useState(false);
  // Duplikate sofort melden, Pflichtfeld erst nach dem Absenden.
  const error = touched || name !== '' ? validate(name) : null;

  const submit = () => {
    if (full) return;
    setTouched(true);
    if (validate(name)) return;
    addClub(name);
    setName('');
    setTouched(false);
  };

  return (
    <Box
      component="form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      sx={{ display: 'flex', gap: 1, alignItems: 'flex-start', flexWrap: { xs: 'wrap', sm: 'nowrap' } }}
    >
      <TextField
        id="new-club-name"
        label={t('clubs.newName')}
        placeholder={t('clubs.newName.placeholder')}
        value={name}
        onChange={(e) => setName(e.target.value)}
        error={!full && !!error}
        helperText={full ? t('clubs.limitReached', { max: LIMITS.maxClubs }) : (error ?? ' ')}
        disabled={full}
        autoComplete="off"
      />
      <Button
        type="submit"
        variant="contained"
        startIcon={<AddIcon />}
        disabled={full}
        sx={{ flexShrink: 0, mt: { sm: 0.5 } }}
      >
        {t('clubs.add')}
      </Button>
    </Box>
  );
}

function TeamRenameDialog(props: { team: Team | null; onClose: () => void }) {
  const { clubs, teams } = useStore((s) => s.tournament);
  const renameTeam = useStore((s) => s.renameTeam);
  const [value, setValue] = useState('');
  const team = props.team;
  const auto = team ? teamDisplayName({ ...team, customName: undefined }, clubs, teams) : '';

  return (
    <Dialog
      open={!!team}
      onClose={props.onClose}
      slotProps={{ transition: { onEnter: () => setValue(team?.customName ?? '') } }}
      aria-labelledby="rename-team-title"
      fullWidth
      maxWidth="xs"
    >
      <Box
        component="form"
        onSubmit={(e) => {
          e.preventDefault();
          if (team) renameTeam(team.id, value);
          props.onClose();
        }}
      >
        <DialogTitle id="rename-team-title">{t('teams.rename')}</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            margin="dense"
            label={t('teams.customName')}
            placeholder={auto}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            helperText={t('teams.customName.help', { auto })}
            slotProps={{ htmlInput: { maxLength: 80 } }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={props.onClose}>{t('confirm.cancel')}</Button>
          <Button type="submit" variant="contained">
            {t('teams.rename')}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

/** Farbauswahl: große Palette, Farbcode und freier Farbwähler. */
function ColorMenu(props: { club: Club; anchor: HTMLElement | null; onClose: () => void }) {
  const { club } = props;
  const setClubColor = useStore((s) => s.setClubColor);
  return (
    <Menu
      anchorEl={props.anchor}
      open={!!props.anchor}
      onClose={props.onClose}
      slotProps={{ list: { 'aria-label': t('clubs.colorPalette'), sx: { pb: 0 } } }}
    >
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(6, 44px)', gap: 0.5, px: 1 }}>
        {CLUB_COLORS.map((color) => (
          <MenuItem
            key={color}
            selected={color === club.color.toUpperCase()}
            aria-label={color}
            onClick={() => {
              setClubColor(club.id, color);
              props.onClose();
            }}
            sx={{ p: 0, minHeight: 44, justifyContent: 'center', borderRadius: 2 }}
          >
            <Box sx={[{ width: 30, height: 30, boxSizing: 'border-box', borderRadius: '50%', bgcolor: color }, ...outlineSx(color)]} />
          </MenuItem>
        ))}
      </Box>
      {/* Tastatureingaben im Textfeld nicht als Menü-Navigation behandeln */}
      <Box
        sx={{ display: 'flex', gap: 1, alignItems: 'flex-start', px: 1.5, pt: 1.5, pb: 1 }}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') e.stopPropagation();
        }}
      >
        <DraftTextField
          size="small"
          label={t('clubs.colorCode')}
          value={club.color.toUpperCase()}
          validate={(v) => (normalizeHex(v) ? null : t('clubs.colorCode.invalid'))}
          onCommit={(v) => setClubColor(club.id, normalizeHex(v)!)}
          helperText={t('clubs.colorCode.help')}
          sx={{ width: 170 }}
          slotProps={{ htmlInput: { maxLength: 7, spellCheck: false, autoComplete: 'off' } }}
        />
        <Tooltip title={t('clubs.colorPicker')}>
          <Box
            component="input"
            type="color"
            aria-label={t('clubs.colorPicker')}
            value={club.color.toLowerCase()}
            onChange={(e: ChangeEvent<HTMLInputElement>) => {
              const hex = normalizeHex(e.target.value);
              if (hex) setClubColor(club.id, hex);
            }}
            sx={{ width: 48, height: 40, p: 0.25, border: 1, borderColor: 'divider', borderRadius: 1, bgcolor: 'transparent', cursor: 'pointer' }}
          />
        </Tooltip>
      </Box>
    </Menu>
  );
}

/** Logo setzen per Datei, Einfügen (Strg+V) oder Zwischenablage-Knopf. */
function LogoDialog(props: { club: Club; open: boolean; onClose: () => void }) {
  const { club } = props;
  const { setClubLogo, removeClubLogo, notify } = useStore.getState();
  const [busy, setBusy] = useState(false);
  // Ref statt nur State: Ein zweites Einfügen im selben Render-Durchlauf sieht sonst noch `busy = false`.
  const busyRef = useRef(false);

  const apply = async (blob: Blob | null) => {
    if (!blob || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const { dataUrl, color } = await processLogo(blob);
      setClubLogo(club.id, dataUrl, color); // meldet „übernommen“ mit Rückgängig
    } catch (err) {
      const tooLarge = err instanceof LogoError && err.code === 'tooLarge';
      notify({ severity: 'error', message: tooLarge ? 'clubs.logo.tooLarge' : 'clubs.logo.invalid' });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const fromClipboard = async () => {
    if (busyRef.current) return;
    try {
      const blob = await readClipboardImage();
      if (blob) await apply(blob);
      else notify({ severity: 'info', message: 'clubs.logo.clipboardEmpty' });
    } catch {
      notify({ severity: 'warning', message: 'clubs.logo.clipboardDenied' });
    }
  };

  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      aria-labelledby={`logo-title-${club.id}`}
      fullWidth
      maxWidth="xs"
      onPaste={(e: ClipboardEvent) => {
        const file = imageFromClipboardData(e.clipboardData);
        e.preventDefault();
        // Während ein Logo verarbeitet wird, wird nichts weiteres eingefügt (sonst gewinnt das langsamere Bild).
        if (busyRef.current) return;
        if (file) void apply(file);
        else notify({ severity: 'info', message: 'clubs.logo.clipboardEmpty' });
      }}
    >
      <DialogTitle id={`logo-title-${club.id}`}>
        {t('clubs.logo.title')} – {club.name}
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ alignItems: 'center' }}>
          <Box
            tabIndex={0}
            role="group"
            aria-label={t('clubs.logo.pasteZone')}
            sx={{
              width: '100%',
              minHeight: 140,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 1,
              border: '2px dashed',
              borderColor: 'divider',
              borderRadius: 3,
              p: 2,
              color: 'text.secondary',
              opacity: busy ? 0.5 : 1,
            }}
          >
            {club.logo ? (
              <Box
                component="img"
                src={club.logo}
                alt={t('clubs.logo', { name: club.name })}
                sx={{ maxWidth: 96, maxHeight: 96, objectFit: 'contain' }}
              />
            ) : (
              <Typography variant="body2">{t('clubs.logo.none')}</Typography>
            )}
            <Typography variant="caption">{t('clubs.logo.pasteZone')}</Typography>
          </Box>
          <Typography variant="body2" color="text.secondary">
            {t('clubs.logo.hint')}
          </Typography>
          <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1, justifyContent: 'center' }}>
            <Button
              variant="outlined"
              startIcon={<FileUploadIcon />}
              disabled={busy}
              onClick={() => void pickFile(LOGO_ACCEPT).then(apply)}
            >
              {t('clubs.logo.pick')}
            </Button>
            {canReadClipboard() && (
              <Button variant="outlined" startIcon={<ContentPasteIcon />} disabled={busy} onClick={() => void fromClipboard()}>
                {t('clubs.logo.clipboard')}
              </Button>
            )}
            {club.logo && (
              <Button color="error" startIcon={<DeleteOutlineIcon />} disabled={busy} onClick={() => removeClubLogo(club.id)}>
                {t('clubs.logo.remove')}
              </Button>
            )}
          </Stack>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="contained" onClick={props.onClose}>
          {t('clubs.logo.close')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function ClubCard(props: { club: Club; onRenameTeam: (team: Team) => void }) {
  const { club } = props;
  const { clubs, teams } = useStore((s) => s.tournament);
  const { renameClub, removeClub, addTeam, removeTeam } = useStore.getState();
  const validate = useClubNameValidator(club.id);
  const [colorAnchor, setColorAnchor] = useState<HTMLElement | null>(null);
  const [logoOpen, setLogoOpen] = useState(false);
  const clubTeams = teamsOfClub(teams, club.id);

  return (
    <Card component="li" sx={{ listStyle: 'none', borderLeft: 6, borderLeftColor: club.color }}>
      <CardContent sx={{ pb: '12px !important' }}>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
          <DraftTextField
            label={t('clubs.rename')}
            value={club.name}
            validate={validate}
            onCommit={(v) => renameClub(club.id, v.trim())}
            size="small"
            slotProps={{ htmlInput: { maxLength: 80 } }}
          />
          <Tooltip title={t('clubs.color', { name: club.name })}>
            <IconButton
              aria-label={t('clubs.color', { name: club.name })}
              aria-haspopup="menu"
              onClick={(e) => setColorAnchor(e.currentTarget)}
            >
              <PaletteIcon sx={[{ color: club.color }, ...outlineShadowSx(club.color)]} />
            </IconButton>
          </Tooltip>
          <Tooltip title={t('clubs.logo', { name: club.name })}>
            <IconButton aria-label={t('clubs.logo', { name: club.name })} aria-haspopup="dialog" onClick={() => setLogoOpen(true)}>
              {club.logo ? (
                <Box component="img" src={club.logo} alt="" sx={{ width: 24, height: 24, objectFit: 'contain' }} />
              ) : (
                <AddPhotoAlternateIcon />
              )}
            </IconButton>
          </Tooltip>
          <Tooltip title={t('clubs.remove', { name: club.name })}>
            <IconButton aria-label={t('clubs.remove', { name: club.name })} onClick={() => removeClub(club.id)}>
              <DeleteOutlineIcon />
            </IconButton>
          </Tooltip>
          <ColorMenu club={club} anchor={colorAnchor} onClose={() => setColorAnchor(null)} />
          <LogoDialog club={club} open={logoOpen} onClose={() => setLogoOpen(false)} />
        </Box>

        <List dense aria-label={t('clubs.teamCount', { count: clubTeams.length })}>
          {clubTeams.length === 0 && (
            <ListItem>
              <ListItemText secondary={t('teams.none')} />
            </ListItem>
          )}
          {clubTeams.map((team) => {
            const name = teamDisplayName(team, clubs, teams);
            return (
              <ListItem
                key={team.id}
                disableGutters
                secondaryAction={
                  <Stack direction="row">
                    <Tooltip title={t('teams.renameFor', { name })}>
                      <IconButton aria-label={t('teams.renameFor', { name })} onClick={() => props.onRenameTeam(team)}>
                        <EditIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title={t('teams.remove', { name })}>
                      <IconButton aria-label={t('teams.remove', { name })} onClick={() => removeTeam(team.id)}>
                        <DeleteOutlineIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </Stack>
                }
                sx={{ pr: 12 }}
              >
                <ListItemText primary={name} slotProps={{ primary: { noWrap: true } }} />
              </ListItem>
            );
          })}
        </List>
        <Button
          size="small"
          startIcon={<AddIcon />}
          onClick={() => addTeam(club.id)}
          disabled={clubTeams.length >= LIMITS.maxTeamsPerClub}
          aria-label={t('clubs.addTeamFor', { name: club.name })}
        >
          {t('clubs.addTeam')}
        </Button>
        {clubTeams.length >= LIMITS.maxTeamsPerClub && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
            {t('teams.limitReached', { max: LIMITS.maxTeamsPerClub })}
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}

export function ClubsTeamsStep() {
  const clubs = useStore((s) => s.tournament.clubs);
  const [renaming, setRenaming] = useState<Team | null>(null);

  return (
    <Stack spacing={2}>
      <Typography color="text.secondary">{t('step.clubs.hint')}</Typography>
      <AddClubForm />
      {clubs.length === 0 ? (
        <EmptyState
          icon={<GroupsIcon />}
          title={t('clubs.empty.title')}
          text={t('clubs.empty.text')}
          action={
            <Button variant="outlined" onClick={() => document.getElementById('new-club-name')?.focus()}>
              {t('clubs.add')}
            </Button>
          }
        />
      ) : (
        <Box
          component="ul"
          sx={{
            m: 0,
            p: 0,
            display: 'grid',
            gap: 1.5,
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', xl: 'repeat(3, minmax(0, 1fr))' },
          }}
        >
          {clubs.map((club) => (
            <ClubCard key={club.id} club={club} onRenameTeam={setRenaming} />
          ))}
        </Box>
      )}
      <TeamRenameDialog team={renaming} onClose={() => setRenaming(null)} />
    </Stack>
  );
}
