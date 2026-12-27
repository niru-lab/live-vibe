import * as React from 'npm:react@18.3.1';
import { renderAsync } from 'npm:@react-email/components@0.0.22';
import { template } from './beta-welcome.tsx';
Deno.test('iPhone receives TestFlight instructions and safe name', async () => {
  const html = await renderAsync(React.createElement(template.component, { firstName: '<script>unsafe</script>', email: 'test@example.de', platform: 'ios' }));
  if (!html.includes('TestFlight') || html.includes('<script>unsafe</script>')) throw new Error('Incorrect iPhone mail');
});
Deno.test('Android receives waiting list, not installation instructions', async () => {
  const html = await renderAsync(React.createElement(template.component, { platform: 'android' }));
  if (!html.includes('Warteliste') || html.includes('TestFlight laden')) throw new Error('Incorrect Android mail');
});
