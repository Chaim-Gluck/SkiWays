import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Button, Checkbox, FormControlLabel, Stack, Typography } from '@mui/material';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import FileUploadOutlinedIcon from '@mui/icons-material/FileUploadOutlined';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import { backupAllowsOffPiste, decodeSavedBackup, encodeSavedBackup, savedChanges, type SavedBackup } from '../state/savedBackup';
import {
  applySavedChanges, exportSavedFile, hasNativeSavedFilePicker, MAX_BACKUP_BYTES, pickNativeSavedFile,
  savedSnapshot, SAVED_GROUPS, type SavedGroup,
} from '../state/savedStorage';
import { PlanRow, PlanRows, type PanelBackAction } from './PlanSurfaces';
import { UtilityDialog } from './UtilityDialog';

type Step = { kind: 'menu' } | { kind: 'clear' } | { kind: 'confirmClear' } | { kind: 'restore'; backup: SavedBackup };

export function SavedDataDialog({ onClose, back, canChange, centerOnMap }: {
  onClose: () => void; back?: PanelBackAction; canChange: boolean; centerOnMap?: boolean;
}) {
  const { t } = useTranslation();
  const titleId = useId();
  const descriptionId = useId();
  const [step, setStep] = useState<Step>({ kind: 'menu' });
  const [selected, setSelected] = useState<SavedGroup[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ key: string; severity: 'success' | 'error' }>();
  const input = useRef<HTMLInputElement>(null);
  const groups = step.kind === 'restore' ? step.backup.groups : SAVED_GROUPS;
  const selectedNames = selected.map(group => t(`savedData.groups.${group}`)).join(t('savedData.separator'));
  const goToMenu = () => {
    setSelected([]);
    setMessage(undefined);
    setStep({ kind: 'menu' });
  };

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
    if (busy || !canChange || (step.kind !== 'confirmClear' && step.kind !== 'restore') || selected.length === 0) return;
    void run(async () => {
      await applySavedChanges(savedChanges(savedSnapshot(), selected, step.kind === 'restore' ? step.backup : undefined));
      window.location.reload();
    }, 'savedData.writeError');
  };
  const titleKey = {
    menu: 'savedData.title', clear: 'savedData.clearTitle',
    restore: 'savedData.confirm.restore', confirmClear: 'savedData.confirmTitle',
  }[step.kind];
  const backAction = step.kind === 'menu' ? back : step.kind === 'confirmClear'
    ? { label: t('app.backTo', { screen: t('savedData.clearTitle') }), onClick: () => setStep({ kind: 'clear' }) }
    : { label: t('app.backTo', { screen: t('savedData.title') }), onClick: goToMenu };

  return (
    <UtilityDialog id={titleId} title={t(titleKey)} descriptionId={descriptionId} busy={busy}
      confirm={step.kind === 'confirmClear'} centerOnMap={centerOnMap} onClose={onClose} back={backAction}>
        <Stack spacing={1.25}>
          {message && <Alert severity={message.severity}>{t(message.key)}</Alert>}
          {!canChange && <Alert severity="info">{t('savedData.navigationActive')}</Alert>}
          {step.kind === 'menu' ? (
            <>
              <Typography id={descriptionId} variant="body2" color="text.secondary">{t('savedData.localOnly')}</Typography>
              <PlanRows>
                <PlanRow label={t('savedData.export')} leading={<FileDownloadOutlinedIcon fontSize="small" color="action" />} disabled={busy}
                  onClick={() => void run(async () => {
                    const snapshot = savedSnapshot();
                    if (!Object.keys(snapshot).length) {
                      setMessage({ key: 'savedData.emptyFile', severity: 'error' });
                    } else if (await exportSavedFile(encodeSavedBackup(snapshot))) {
                      setMessage({ key: 'savedData.exportStarted', severity: 'success' });
                    }
                  }, 'savedData.exportError')} />
                <PlanRow label={t('savedData.import')} leading={<FileUploadOutlinedIcon fontSize="small" color="action" />}
                  disabled={busy || !canChange} onClick={choose} />
                <PlanRow label={t('savedData.clear')} leading={<DeleteOutlinedIcon color="error" fontSize="small" />}
                  disabled={busy || !canChange} onClick={() => {
                    setMessage(undefined);
                    setSelected([]);
                    setStep({ kind: 'clear' });
                  }} />
              </PlanRows>
              <input ref={input} type="file" accept=".json,application/json" hidden onChange={event => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = '';
                if (file && canChange) void run(async () => {
                  if (file.size > MAX_BACKUP_BYTES) throw new Error('Backup exceeds the size limit');
                  inspect(await file.text());
                }, 'savedData.importError');
              }} />
            </>
          ) : step.kind === 'confirmClear' ? (
            <>
              <Alert severity="warning" role="none" id={descriptionId} sx={{ '& .MuiAlert-message': { minWidth: 0 } }}>
                <Typography variant="body2">{t('savedData.confirmHelp')}</Typography>
                <Typography variant="body2" sx={{ mt: 0.5, fontWeight: 750 }}>
                  {t('savedData.clearSelected', { groups: selectedNames })}
                </Typography>
              </Alert>
              <Stack spacing={0.5}>
                <Button autoFocus fullWidth disabled={busy} onClick={goToMenu} sx={{ minHeight: 44 }}>{t('common.cancel')}</Button>
                <Button variant="outlined" color="error" fullWidth sx={{ minHeight: 44 }}
                  disabled={busy || !canChange || !selected.length} onClick={confirm}>
                  {t('savedData.confirm.clear')}
                </Button>
              </Stack>
            </>
          ) : (
            <>
              <Typography id={descriptionId} variant="body2" color="text.secondary">{t(`savedData.${step.kind}Help`)}</Typography>
              <PlanRows>
                {groups.map(group => (
                  <FormControlLabel key={group} labelPlacement="start" sx={{
                    m: 0, ps: 1.25, gap: 1, width: '100%', minHeight: 44, justifyContent: 'space-between',
                    '&:not(.Mui-disabled):hover': { bgcolor: 'action.hover' },
                  }}
                  control={<Checkbox checked={selected.includes(group)} disabled={busy || !canChange}
                    onChange={(_, checked) => setSelected(current => checked
                      ? [...current, group] : current.filter(item => item !== group))} />}
                  label={t(`savedData.groups.${group}`)}
                  slotProps={{ typography: { variant: 'body2', sx: { fontWeight: 700 } } }} />
                ))}
              </PlanRows>
              {step.kind === 'restore' && selected.includes('preferences') && backupAllowsOffPiste(step.backup) && (
                <Alert severity="warning">{t('savedData.offPiste')}</Alert>
              )}
              {selected.length > 0 && (
                <Typography variant="body2" color="text.secondary" aria-live="polite">
                  {t(`savedData.${step.kind}Selected`, { groups: selectedNames })}
                </Typography>
              )}
              {step.kind === 'clear' ? (
                <Button variant="outlined" color="error" fullWidth sx={{ minHeight: 44 }}
                  disabled={busy || !canChange || !selected.length} onClick={() => setStep({ kind: 'confirmClear' })}>
                  {t('savedData.reviewClear')}
                </Button>
              ) : (
                <Button variant="contained" fullWidth sx={{ minHeight: 44 }}
                  disabled={busy || !canChange || !selected.length} onClick={confirm}>
                  {t('savedData.confirm.restore')}
                </Button>
              )}
            </>
          )}
        </Stack>
    </UtilityDialog>
  );
}
