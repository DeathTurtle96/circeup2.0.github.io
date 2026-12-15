# CircleUp — Modular Owner Dashboard Package

This package continues the existing CircleUp application and existing Supabase project. It does **not** reset the database, replace the project, or include a service-role key. The Owner dashboard uses a restrained charcoal/black design with muted teal accents and no glow effects.

All website files are kept in the repository root. No folders are required.

## Frontend files

Upload **all** of these files together to the root of the GitHub Pages repository. The script order in `index.html` is intentional.

| File | Purpose |
|---|---|
| `index.html` | Main page and script/style loading order |
| `app.js` | Shared CircleUp application runtime, authentication, community features, and shared state |
| `styles.css` | Main application styles |
| `admin-core.js` | Owner dashboard data orchestration, central renderer, shared admin list/pagination helpers |
| `admin-people.js` | Member profile editing, documented account suspensions/restorations, and account deletion |
| `admin-moderation.js` | Blocked-word review queue, moderation workspace, report/content review actions |
| `admin-security.js` | Lockdown, audit/security controls, appeals, verification, access restrictions, email bans, and message archive |
| `admin-rewards.js` | Snowflake adjustments, achievement catalog, badges, and titles |
| `admin-seasonal.js` | Holiday/theme controls and seasonal reward adjustments |
| `admin-communications.js` | Official account inbox, official messages, and announcements |
| `admin-analytics.js` | Admin analytics renderer |
| `admin-staff.js` | Staff appointments, reporting lines, workbench, tasks, private staff messages, and department chats |
| `admin-workspace-classifier.js` | Routes existing dashboard panels into the correct workspace |
| `admin-workspace.js` | Owner dashboard navigation, selected-tab persistence, and refresh behavior |
| `admin-workspace-loaders.js` | Loads Communications, People, Moderation, Security, and Analytics on first visit |
| `admin-workspace.css` | Owner workspace and account-action dialog styles |

The admin modules are classic scripts rather than ES modules so the existing inline actions and shared authenticated application state continue to work. `admin-core.js` remains the central compatibility renderer; feature actions and their handlers are separated into focused files.

## SQL/reference files

These are included for project history and controlled database maintenance:

- `circleup_admin_indexes.sql`
- `circleup_retire_legacy_admin_role_assignment.sql`
- `circleup_retire_legacy_moderator_rpc.sql`
- `circleup_staff_department_message_security.sql`
- `circleup_staff_private_messages_realtime.sql`
- `circleup_moderation_notes_staff_access.sql`

The additive indexes, staff-message realtime publication, department-message sender RPC, legacy-role retirement, and moderation-note access correction are already reflected in the existing Supabase project described below. Do not re-run SQL blindly; review each file and the live database state first.

## Existing Supabase project

- Project: `swrjqjbqcsxmwnekbaxi`
- URL: `https://swrjqjbqcsxmwnekbaxi.supabase.co`
- Browser code uses the project's publishable key only. Never add a `service_role` or secret key to GitHub Pages.
- The Owner dashboard checks both `role = admin` and `permissions.is_owner = true` before showing the Owner workspace. Server-side Edge Functions and database policies remain responsible for authorization.
- Department chat sends use `circleup_staff_send_department_message(text,text)`. The server derives sender identity from the signed-in user and active staff assignment; direct client INSERT is disabled.
- Private staff messages use Supabase Realtime, with SELECT RLS controlling which rows a staff member can receive.
- The legacy Moderator permission RPC and legacy role-assignment endpoint are retired.

No database reset or destructive schema rebuild was performed in this package pass.

## GitHub Pages deployment

1. Open the existing repository: `https://github.com/deathturtle96/circleup2.0.github.io`.
2. Upload/replace every frontend file listed in the table above in the repository root. Keep the filenames exactly as shown.
3. Do not upload only `index.html` and `app.js`: the new `index.html` references the separate admin modules and stylesheets.
4. Commit the changes. GitHub Pages will serve the updated `index.html` after deployment completes.

The SQL/reference files do not need to be uploaded for the frontend to run. Keep them as a separate backup/reference if desired.

## Verification boundaries

The package has been checked for JavaScript syntax, module registration, duplicate global function declarations, HTML duplicate IDs, local asset references, and CSS syntax. A real signed-in Owner/staff browser acceptance test is still required to verify live RLS behavior and every action against the actual accounts. Do not treat static checks as proof that every server workflow is working.
