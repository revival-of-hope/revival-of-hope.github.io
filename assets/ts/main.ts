// Stack v4 adapter: persistent shell is initialized once; page features have cleanup.
// Keep these imports aligned with the pinned theme when upgrading Stack.
import menu from './menu';
import StackColorScheme from './colorScheme';
import createElement from './createElement';
import { startSite } from './site';

function boot() {
    menu();
    new StackColorScheme(document.getElementById('dark-mode-toggle')!);
    startSite();
}
(window as any).createElement = createElement;
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
else boot();
