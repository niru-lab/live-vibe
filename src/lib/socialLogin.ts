import { Capacitor } from '@capacitor/core';

/**
 * Google/Apple sign-in runs through Lovable's web OAuth broker, which needs a real browser
 * window and returns to a web origin. Inside the native iOS shell (WKWebView) that flow
 * cannot complete, so the buttons are hidden there until native sign-in is built.
 * Showing only email login on iOS also satisfies App Store guideline 4.8
 * (no third-party login → Sign in with Apple not required).
 */
export const socialLoginAvailable = (): boolean => !Capacitor.isNativePlatform();
