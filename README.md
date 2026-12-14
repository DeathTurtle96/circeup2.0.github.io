# CircleUp Split Project

## Files
- `index.html`: page markup and references to the separated CSS and JavaScript.
- `css/styles.css`: stylesheet blocks extracted from the original CircleUp page.
- `js/app.js`: original main application JavaScript, preserved as one file for this safe first split.
- `assets/`: reserved for static assets.

## GitHub Pages deployment
1. Extract this ZIP.
2. Replace the repository's `index.html`.
3. Upload the `css/` and `js/` folders beside `index.html`, keeping their names and paths.
4. Keep any other existing repository assets referenced by the page.
5. Commit the changes, wait for GitHub Pages, then hard-refresh with `Ctrl + Shift + R`.

No Supabase database, policies, triggers, Edge Functions, or user data are changed by this file split.
