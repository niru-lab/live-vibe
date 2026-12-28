import type * as React from 'npm:react@18.3.1';
import { template as betaWelcome } from './beta-welcome.tsx';
import { template as betaInvitation } from './beta-invitation.tsx';
export interface TemplateEntry {
  component: React.ComponentType<any>;
  subject: string | ((data: Record<string, any>) => string);
  displayName?: string;
  previewData?: Record<string, any>;
  to?: string;
  from?: string;
}
export const TEMPLATES: Record<string, TemplateEntry> = { beta_welcome: betaWelcome, beta_invitation: betaInvitation };
