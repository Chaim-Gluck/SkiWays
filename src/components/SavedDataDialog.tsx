import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel,
  FormGroup, Stack, Typography,
} from '@mui/material';
import { backupAllowsOffPiste, decodeSavedBackup, encodeSavedBackup, savedChanges, type SavedBackup } from '../state/savedBackup';
import {
  applySavedChanges, exportSavedFile, hasNativeSavedFilePicker, MAX_BACKUP_BYTES, pickNativeSavedFile,
  savedSnapshot, SAVED_GROUPS, type SavedGroup,
} from '../state/savedStorage';

type Step = { kind: 'menu' } | { kind: 'clear' } | { kind: 'restore'; backup: SavedBackup };

export function SavedDataDialog({ onClose, canChange }: { onClose: () => void; canChange: boolean }) {
  const { t } = useTranslation();
  const [step, setStep] = useState<Step>({ kind: 'menu' });
  const [selected, setSelected] = useState<SavedGroup[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ key: string; severity: 'success' | 'error' }>();
  const input = useRef<HTMLInputElement>(null);
  const groups = step.kind === 'restore' ? step.backup.groups : SAVED_GROUPS;

  const run = async (fn: () => Promise<void>, errorKey: string) => {
    setBusy(true);
    setMessage(undefined);
    try {
      await fn();
    } catch (error) {
      console.warn('Saved data operation failed.', error);
      setMessage({ key: errorKey, severity: 'error' });
    } finally {
      setBusy(false);
    }
  };
  const inspect = (text: string) => {
    const backup = decodeSavedBackup(text);
    if (!backup.groups.length) {
      setMessage({ key: 'savedData.emptyFile', severity: 'error' });
      return;
    }
    setSelected([]);
    setStep({ kind: 'restore', backup });
  };
  const choose = () => {
    if (hasNativeSavedFilePicker) {
      void run(async () => {
        const text = await pickNativeSavedFile();
        if (text !== null) inspect(text);
      }, 'savedData.importError');
    } else input.current?.click();
  };
  const confirm = () => {
    if (!canChange || step.kind === 'menu' || selected.length === 0) return;
    void run(async () => {
      await applySavedChanges(savedChanges(savedSnapshot(), selected, step.kind === 'restore' ? step.backup : undefined));
      window.location.reload();
    }, 'savedData.writeError');
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="xs" aria-labelledby="saved-data-title">
      <DialogTitle id="saved-data-title">{t(`savedData.${step.kind === 'menu' ? 'title' : step.kind}`)}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          {message && <Alert severity={message.severity}>{t(message.key)}</Alert>}
          {!canChange && <Alert severity="info">{t('savedData.navigationActive')}</Alert>}
          {step.kind === 'menu' ? (
            <>
              <Typography variant="body2">{t('savedData.localOnly')}</Typography>
              <Button variant="outlined" disabled={busy} onClick={() => void run(async () => {
                const snapshot = savedSnapshot();
                if (!Object.keys(snapshot).length) {
                  setMessage({ key: 'savedData.emptyFile', severity: 'error' });
                } else if (await exportSavedFile(encodeSavedBackup(snapshot))) {
                  setMessage({ key: 'savedData.exportStarted', severity: 'success' });
                }
              }, 'savedData.exportError')}>{t('savedData.export')}</Button>
              <Button variant="outlined" disabled={busy || !canChange} onClick={choose}>{t('savedData.import')}</Button>
              <input ref={input} type="file" accept=".json,application/json" hidden onChange={event => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = '';
                if (file) void run(async () => {
                  if (file.size > MAX_BACKUP_BYTES) throw new Error('Backup exceeds the size limit');
                  inspect(await file.text());
                }, 'savedData.importError');
              }} />
              <Button color="error" disabled={busy || !canChange} onClick={() => {
                setMessage(undefined);
                setSelected([]);
                setStep({ kind: 'clear' });
              }}>{t('savedData.clear')}</Button>
            </>
          ) : (
            <>
              <Typography variant="body2">{t(`savedData.${step.kind}Help`)}</Typography>
              <FormGroup>
                {groups.map(group => (
                  <FormControlLabel key={group} control={<Checkbox checked={selected.includes(group)} disabled={busy}
                    onChange={(_, checked) => setSelected(current => checked
                      ? [...current, group] : current.filter(item => item !== group))} />}
                    label={t(`savedData.groups.${group}`)} />
                ))}
              </FormGroup>
              {step.kind === 'restore' && selected.includes('preferences') && backupAllowsOffPiste(step.backup) && (
                <Alert severity="warning">{t('savedData.offPiste')}</Alert>
              )}
              {selected.length > 0 && (
                <Typography variant="body2" color="text.secondary" aria-live="polite">
                  {t(`savedData.${step.kind}Selected`, { groups: selected.map(group => t(`savedData.groups.${group}`)).join(t('savedData.separator')) })}
                </Typography>
              )}
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button disabled={busy} onClick={step.kind === 'menu' ? onClose : () => {
          setMessage(undefined);
          setStep({ kind: 'menu' });
        }}>{t('common.cancel')}</Button>
        {step.kind !== 'menu' && <Button variant="contained" color={step.kind === 'clear' ? 'error' : 'primary'}
          disabled={busy || !canChange || !selected.length} onClick={confirm}>{t(`savedData.confirm.${step.kind}`)}</Button>}
      </DialogActions>
    </Dialog>
  );
}
