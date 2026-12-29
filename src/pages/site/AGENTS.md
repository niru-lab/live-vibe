# Public website

- Until launch, browsers on published hosts see `WebComingSoon` (link to `/beta`) via `WebGate` in `App.tsx` / `showWebComingSoon` in `src/lib/businessLaunch.ts`; previews, localhost and the native app stay open. Beta, legal pages (incl. `/konto-loeschen`), `/unsubscribe`, `/reset-password`, `/native-auth` and `/business` (own mask) stay reachable — the native sign-in and Apple's deletion link need them. Launch = remove `WebGate`.
