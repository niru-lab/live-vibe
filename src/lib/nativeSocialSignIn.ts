import { Capacitor } from '@capacitor/core';
import { getSiteUrl } from '@/lib/appUrl';
import { NATIVE_AUTH_PATH, challengeFor, createVerifier, rememberVerifier, type SocialProvider } from '@/lib/nativeAuth';

export const isNativeApp = (): boolean => Capacitor.isNativePlatform();

/**
 * Native app: open the website's sign-in page in the system Safari sheet. The result comes back
 * through de.feyrn.app://login-callback and is handled by NativeAuthBridge.
 */
export const startNativeSocialSignIn = async (provider: SocialProvider): Promise<void> => {
  const verifier = createVerifier();
  const challenge = await challengeFor(verifier);
  rememberVerifier(verifier);
  const { Browser } = await import('@capacitor/browser');
  const url = `${getSiteUrl()}${NATIVE_AUTH_PATH}?provider=${provider}&challenge=${challenge}`;
  // 'fullscreen', not 'popover': on iPad a popover needs an anchor view and the sheet fails to open.
  await Browser.open({ url, presentationStyle: 'fullscreen' });
};
