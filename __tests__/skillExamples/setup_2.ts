// Generated from skills/glasslikeui/setup.md by npm run skill:examples. Do not edit.
const query = matchMedia('(prefers-color-scheme: light)');
const apply = () => document.documentElement.setAttribute('data-theme', query.matches ? 'light' : 'dark');
apply();
query.addEventListener('change', apply);
