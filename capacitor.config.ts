import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.skiways.app',
  appName: 'SkiWays',
  webDir: 'dist',
  plugins: { SystemBars: { insetsHandling: 'disable', style: 'DARK' } },
};

export default config;
