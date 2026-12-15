# CircleUp verification report — December 15, 2026

## Scope and result

Verified the current 23-file modularized package, then applied one narrowly scoped live RLS correction discovered during the review. The final package contains 24 files, including the correction SQL. No GitHub deployment was performed.

This review includes static checks, a real Chromium/Playwright browser-script smoke test using a mocked Supabase client, workspace navigation and lazy-loader interaction tests, and read-only inspection of the live Supabase project. It is **not** a signed-in Owner/staff acceptance test, and it does not prove every production action works against real member data.

## Frontend checks passed

- ZIP integrity passes.
- All 13 JavaScript files pass `node --check` individually.
- The 13 scripts also pass as one concatenated classic-script parse, catching cross-script top-level lexical redeclarations.
- All 13 scripts load in Chromium in the exact order declared by `index.html` when supplied with a mocked Supabase client; no page errors or console errors occurred during script initialization.
- All expected Owner, staff, moderation, security, communication, and analytics functions register as global functions.
- The Owner dashboard rendered successfully in Chromium against a mocked empty-data Supabase client and produced all 8 workspace tabs. All 8 tabs were clicked; each selected the correct active tab, exposed exactly one page, updated `aria-selected`, and kept its assigned panel inside the correct workspace.
- Communications, People, Moderation, Security, and Analytics lazy loaders were exercised with stubbed feature renderers. They called the expected functions and passed the selected workspace page where required.
- All local JS/CSS references in `index.html` resolve to files in the package.
- No duplicate static HTML IDs were found.
- Both CSS files parse with zero syntax errors.
- The HTML inline handlers checked by the static scan resolve to functions in the app.

## Live Supabase checks

Project `swrjqjbqcsxmwnekbaxi` (`CircleUp`) is `ACTIVE_HEALTHY`.

All four deployed Edge Functions are active:

| Function | Version | Status |
|---|---:|---|
| `circleup-admin-account` | 24 | Active |
| `circleup-admin-moderation` | 29 | Active |
| `circleup-ban-email` | 6 | Active |
| `circleup-moderate-content` | 28 | Active |

All 33 RPC names referenced by the current frontend were found in the live `public` schema, each with one matching function. The department-message sender RPC has the intended execute grants: `anon=false`, `authenticated=true`, `service_role=false`. Its direct table INSERT policy remains absent; sending is routed through the authenticated RPC.

The private staff-message and department-message tables are configured for Realtime. RLS policies continue to scope message reads to the intended staff users/departments.

The live role table currently contains one `admin` account, zero legacy `moderator` accounts, and zero active Moderation department appointments. Therefore, a real department-member session could not be used to validate staff-specific behavior in this review.

## Live correction applied and verified

The Moderation workspace's private-note buttons write directly to `public.circleup_moderation_notes`. Its previous INSERT/SELECT policies used only `circleup_private.has_admin_permission('manage_reports')`, which did not recognize the new staff-assignment hierarchy. That meant active Moderation staff could be allowed into the Moderation workspace but still be denied access to private case notes.

Applied `circleup_moderation_notes_staff_access.sql` to the existing Supabase project. The policies now allow:

- Existing Owner/admin permission.
- Active Moderation department staff.
- Operations Directors, through `circleup_private.staff_can_access_department('moderation')`.
- INSERT only when `author_id` equals the signed-in user's `auth.uid()`.

Post-change catalog checks confirmed both policies contain the new department-access condition and that RLS remains enabled on the table. No user rows were changed.

## Outstanding Supabase advisories

The current Supabase advisors still report:

- **1 security warning:** leaked-password protection is disabled. Enable it in Supabase Auth settings; it is not fixed by this SQL package. [Supabase guidance](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)
- **41 security warnings:** authenticated users can execute `SECURITY DEFINER` functions. These functions need individual review; blanket revocation would break intended workflows. The inspected functions deny `anon` execution and include signed-in or role/department checks, but the warning count remains open. [Supabase guidance](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable)
- **9 informational RLS findings:** tables have RLS enabled but no policies, so direct API access is denied. Confirm each is intentionally private/inaccessible. [Supabase guidance](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy)
- **19 performance warnings:** overlapping permissive policies remain and should be consolidated one table at a time without changing access logic. [Supabase guidance](https://supabase.com/docs/guides/database/database-linter?lint=0006_multiple_permissive_policies)
- **71 informational performance findings:** foreign keys without covering indexes.
- **12 informational findings:** indexes currently unused.

No blanket RLS changes or broad permission revocations were made.

## Not verified / not claimed

- No signed-in Owner or staff browser session was available. Real user sign-in, live RLS behavior for each staff tier, and every write action still need acceptance testing with the actual accounts.
- No destructive account, post, message, report, or reward action was triggered as a test.
- GitHub Pages was not changed or deployed.
- The app has not been certified free of all production bugs. The Chromium test validated script initialization and dashboard navigation with mocked Supabase behavior, not the entire application against live data.
