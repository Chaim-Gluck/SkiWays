import type { ReactNode } from 'react';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';

interface Task {
  id: string;
  label: string;
  detail?: ReactNode;
  icon: ReactNode;
  onClick: () => void;
}

export function PanelTaskList({ tasks }: { tasks: Task[] }) {
  return (
    <List disablePadding sx={{ border: 1, borderColor: 'divider', borderRadius: 2, overflow: 'hidden' }}>
      {tasks.map(({ id, label, detail, icon, onClick }, index) => (
        <ListItem key={id} disablePadding divider={index < tasks.length - 1}>
          <ListItemButton component="button" type="button" onClick={onClick}
            sx={{ width: '100%', px: 1.25, textAlign: 'start' }}>
            <ListItemIcon sx={{ minWidth: 32, color: 'primary.main' }}>{icon}</ListItemIcon>
            <ListItemText primary={label} secondary={detail}
              slotProps={{ primary: { variant: 'body2', sx: { fontWeight: 700 } }, secondary: { variant: 'caption' } }} />
            <ChevronRightIcon fontSize="small" aria-hidden sx={{
              color: 'text.secondary', transform: theme => theme.direction === 'rtl' ? 'scaleX(-1)' : undefined,
            }} />
          </ListItemButton>
        </ListItem>
      ))}
    </List>
  );
}
