import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'de.feyrn.app',
  appName: 'Feyrn',
  webDir: 'dist',
  // Dark only: no white flash behind the page (start, rubber-band scrolling, keyboard).
  backgroundColor: '#0A0A0F',
  plugins: {
    SplashScreen: {
      launchShowDuration: 0,
    },
  },
};

export default config;
