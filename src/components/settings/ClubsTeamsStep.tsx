import { useState } from 'react';
import AddIcon from '@mui/icons-material/Add';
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
import type { Club, Team } from '../../domain/model';
import { LIMITS } from '../../domain/limits';
import { CLUB_COLORS, teamDisplayName, teamsOfClub } from '../../domain/teams';
import { t } from '../../i18n';
import { useStore } from '../../state/store';
import { DraftTextField, EmptyState } from '../common';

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

function ClubCard(props: { club: Club; onRenameTeam: (team: Team) => void }) {
  const { club } = props;
  const { clubs, teams } = useStore((s) => s.tournament);
  const { renameClub, removeClub, addTeam, removeTeam, setClubColor } = useStore.getState();
  const validate = useClubNameValidator(club.id);
  const [colorAnchor, setColorAnchor] = useState<HTMLElement | null>(null);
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
              <PaletteIcon sx={{ color: club.color }} />
            </IconButton>
          </Tooltip>
          <Tooltip title={t('clubs.remove', { name: club.name })}>
            <IconButton aria-label={t('clubs.remove', { name: club.name })} onClick={() => removeClub(club.id)}>
              <DeleteOutlineIcon />
            </IconButton>
          </Tooltip>
          <Menu anchorEl={colorAnchor} open={!!colorAnchor} onClose={() => setColorAnchor(null)}>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, 48px)', gap: 0.5, px: 1 }}>
              {CLUB_COLORS.map((color) => (
                <MenuItem
                  key={color}
                  selected={color === club.color}
                  aria-label={color}
                  onClick={() => {
                    setClubColor(club.id, color);
                    setColorAnchor(null);
                  }}
                  sx={{ p: 0, justifyContent: 'center', borderRadius: 2 }}
                >
                  <Box sx={{ width: 32, height: 32, borderRadius: '50%', bgcolor: color }} />
                </MenuItem>
              ))}
            </Box>
          </Menu>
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
