import * as React from 'npm:react@18.3.1';
import { renderAsync } from 'npm:@react-email/components@0.0.22';
import { template } from './beta-invitation.tsx';

Deno.test('Invitation uses approved sender and safely personalises the recipient', async () => {
  const html = await renderAsync(React.createElement(template.component, { firstName: '<script>Marc</script>', email: 'test@example.de' }));
  if (template.from !== 'Feyrn <hello@feyrn.de>') throw new Error('Wrong sender');
  if (html.includes('<script>Marc</script>') || !html.includes('test@example.de')) throw new Error('Unsafe personalisation');
});
Deno.test('Invitation without a name uses neutral greeting', async () => {
  const text = await renderAsync(React.createElement(template.component, { email: 'test@example.de' }), { plainText: true });
  if (!text.includes('Hallo!') || text.includes('Hallo ,')) throw new Error('Missing neutral greeting');
});