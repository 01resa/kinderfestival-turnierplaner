import { useState, type ReactNode } from 'react';
import BrightnessAutoIcon from '@mui/icons-material/BrightnessAuto';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import FileUploadIcon from '@mui/icons-material/FileUpload';
import ImageIcon from '@mui/icons-material/Image';
import LightModeIcon from '@mui/icons-material/LightMode';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import NoteAddIcon from '@mui/icons-material/NoteAdd';
import PrintIcon from '@mui/icons-material/Print';
import SportsSoccerIcon from '@mui/icons-material/SportsSoccer';
import AppBar from '@mui/material/AppBar';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Toolbar from '@mui/material/Toolbar';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useColorScheme } from '@mui/material/styles';
import { exporters } from '../data';
import { t } from '../i18n';
import { useStore } from '../state/store';
import { exportTournament } from './share';

const themeModes = [
  { mode: 'light', icon: <LightModeIcon />, label: 'header.theme.light' },
  { mode: 'dark', icon: <DarkModeIcon />, label: 'header.theme.dark' },
  { mode: 'system', icon: <BrightnessAutoIcon />, label: 'header.theme.system' },
] as const;

export function AppHeader(props: {
  onPrint: () => void;
  onShareImage: () => void;
  onImport: () => void;
  onNew: () => void;
  hasSchedule: boolean;
  /** Zusätzliche Aktionen (z. B. Installieren-Button der PWA). */
  extraActions?: ReactNode;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const { mode, setMode } = useColorScheme();
  const tournament = useStore((s) => s.tournament);
  const close = () => setAnchor(null);
  const run = (fn: () => void) => () => {
    close();
    fn();
  };
  const currentMode = themeModes.find((m) => m.mode === (mode ?? 'system')) ?? themeModes[2];
  const nextMode = themeModes[(themeModes.indexOf(currentMode) + 1) % themeModes.length]!;

  return (
    <AppBar position="sticky" color="default" elevation={0} className="no-print" sx={{ bgcolor: 'surfaceContainer' }}>
      <Toolbar sx={{ gap: 1 }}>
        <SportsSoccerIcon color="primary" aria-hidden />
        <Typography variant="h1" component="h1" sx={{ flexGrow: 1, minWidth: 0 }} noWrap>
          <Typography component="span" variant="inherit" sx={{ display: { xs: 'none', sm: 'inline' } }}>
            {t('app.title')}
          </Typography>
          <Typography component="span" variant="inherit" sx={{ display: { sm: 'none' } }}>
            {t('app.shortTitle')}
          </Typography>
        </Typography>
        {props.extraActions}
        <Tooltip title={t(nextMode.label)}>
          <IconButton aria-label={t(nextMode.label)} onClick={() => setMode(nextMode.mode)}>
            {currentMode.icon}
          </IconButton>
        </Tooltip>
        <Tooltip title={t('header.menu')}>
          <IconButton
            aria-label={t('header.menu')}
            aria-haspopup="menu"
            aria-controls={anchor ? 'app-menu' : undefined}
            aria-expanded={anchor ? 'true' : undefined}
            onClick={(e) => setAnchor(e.currentTarget)}
            edge="end"
          >
            <MoreVertIcon />
          </IconButton>
        </Tooltip>
        <Menu id="app-menu" anchorEl={anchor} open={!!anchor} onClose={close}>
          <MenuItem onClick={run(props.onPrint)} disabled={!props.hasSchedule}>
            <ListItemIcon>
              <PrintIcon />
            </ListItemIcon>
            <ListItemText>{t('header.print')}</ListItemText>
          </MenuItem>
          <MenuItem onClick={run(props.onShareImage)} disabled={!props.hasSchedule}>
            <ListItemIcon>
              <ImageIcon />
            </ListItemIcon>
            <ListItemText>{t('header.image')}</ListItemText>
          </MenuItem>
          <Divider />
          {exporters.map((exporter) => (
            <MenuItem key={exporter.id} onClick={run(() => exportTournament(tournament, exporter))}>
              <ListItemIcon>
                <FileDownloadIcon />
              </ListItemIcon>
              <ListItemText>{t(exporter.labelKey)}</ListItemText>
            </MenuItem>
          ))}
          <MenuItem onClick={run(props.onImport)}>
            <ListItemIcon>
              <FileUploadIcon />
            </ListItemIcon>
            <ListItemText>{t('header.import')}</ListItemText>
          </MenuItem>
          <Divider />
          <MenuItem onClick={run(props.onNew)}>
            <ListItemIcon>
              <NoteAddIcon />
            </ListItemIcon>
            <ListItemText>{t('header.new')}</ListItemText>
          </MenuItem>
        </Menu>
      </Toolbar>
    </AppBar>
  );
}
