/** Account deletion helpers (PrivacySettings). Every user must be able to delete their account in the app (Apple 5.1.1(v)). */

type AuthUserLike = {
  app_metadata?: { provider?: string; providers?: string[] } | null;
  identities?: { provider: string }[] | null;
};

/** Password accounts confirm with their password; Google/Apple accounts have none and confirm with a word. */
export const hasPasswordLogin = (user: AuthUserLike | null | undefined) => {
  if (!user) return false;
  const providers = new Set<string>([
    ...(user.app_metadata?.providers ?? []),
    ...(user.app_metadata?.provider ? [user.app_metadata.provider] : []),
    ...((user.identities ?? []).map((i) => i.provider)),
  ]);
  return providers.has('email');
};

export const DELETE_CONFIRM_WORD = 'LÖSCHEN';

export const isDeleteWordConfirmed = (input: string) => {
  const v = input.trim().toUpperCase();
  return v === DELETE_CONFIRM_WORD || v === 'LOESCHEN';
};

/** The delete-account function answers `{ success: true, deleted: true }` (older deployments: only `success`). */
export const isDeleteSuccess = (data: unknown) => {
  const d = data as { success?: boolean; deleted?: boolean } | null;
  return !!d && (d.deleted === true || d.success === true);
};
