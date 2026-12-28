import Typography from '@mui/material/Typography';
import { useTranslation } from 'react-i18next';
import type { AndroidAppVersion } from '../native/android';
import { PlanRow } from './PlanSurfaces';

export type AboutVersion =
  | { platform: 'android'; info: AndroidAppVersion | null | undefined }
  | { platform: 'web'; value?: string };

export function AboutVersionRow({ version }: { version: AboutVersion }) {
  const { t } = useTranslation();
  const label = t(version.platform === 'android' ? 'app.about.appVersion' : 'app.about.webVersion');
  const value = version.platform === 'android'
    ? version.info && `${version.info.name} (${version.info.code})`
    : version.value;
  const pending = version.platform === 'android' && version.info === undefined;
  return (
    <PlanRow label={label} trailing={
      <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'end' }}>
        {value ? <bdi dir="ltr">{value}</bdi> : t(pending ? 'app.about.versionLoading' : 'app.about.versionUnavailable')}
      </Typography>
    } />
  );
}
