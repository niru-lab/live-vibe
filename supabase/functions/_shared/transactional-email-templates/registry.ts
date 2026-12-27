import type * as React from 'npm:react@18.3.1';
import { template as betaWelcome } from './beta-welcome.tsx';
export interface TemplateEntry {
  component: React.ComponentType<any>;
  subject: string | ((data: Record<string, any>) => string);
  displayName?: string;
  previewData?: Record<string, any>;
  to?: string;
}
export const TEMPLATES: Record<string, TemplateEntry> = { beta_welcome: betaWelcome };
