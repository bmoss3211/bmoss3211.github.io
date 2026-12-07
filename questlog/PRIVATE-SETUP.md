# Private Questlog on GitHub Pages

GitHub Pages still hosts the public static files. Supabase verifies your identity and stores the private board. Private data does not belong in Git, Pages source files, example records, issue/PR text, or analytics. With the config blank, the existing local-only mode is unchanged. The private UI clears its in-memory session on navigation or reload; sign in again on the next visit. Do not use a reused account password.

## Provision a dedicated Supabase project

1. In a project you own, enable email/password sign-in, turn off new user sign-ups and anonymous sign-ins, and leave unrelated providers disabled. In **Authentication → Users**, create the one owner and confirm its email using the dashboard. Set a unique password in the dashboard; do not copy it into any source file or chat.
2. Run [private-schema.sql](./private-schema.sql) as the administrator in that project's SQL Editor. Copy the owner’s Auth User UID from the dashboard. Still in the SQL Editor, run:

   ```sql
   insert into public.questlog_state (owner_id)
   values ('replace-with-owner-auth-user-uuid'::uuid);
   ```

3. In [private-config.js](./private-config.js), set `url` to the project's `https://PROJECT_REF.supabase.co` and `publishableKey` to its `sb_publishable_...` key. Those values are intended for public client code. Never use a secret key, service-role key, database URL/password, or account password. Configure only the public values in the test branch until the access checks pass. Use a test-only board first.
4. Test a signed-out visit, sign-in as owner, and sign-in as a temporary non-owner without adding that user to the board. Confirm that the last user cannot read or change the board and anonymous requests cannot read or change it. Test save/reload/second-device sync and confirm concurrent stale edits are refused. Verify the GitHub Pages project origin runs only scripts you trust: the existing URL shares an origin with the rest of the portfolio. If that origin ever hosts code you do not trust, use a dedicated origin for the private app instead.
5. After configuring and verifying the production project, deploy the configured static files to GitHub Pages. In the original browser profile that holds the jobs, open **the same Pages URL**, sign in as owner, and choose **Import this browser’s jobs and notes**. Confirm the counts, then verify from another browser. The import skips fictional jobs and IDs already saved online and leaves every browser copy as-is. After verifying the backup, browser-only data can be cleared separately if desired. A different origin or profile cannot see the source browser’s local records.

The database allows reads and changes only for the owner ID on the one provisioned board. The client does not support public account creation. Anyone with repository access can read the app code, not the private data. GitHub never stores these records; Supabase does. Access tokens stay in memory and are not persisted to browser storage.

References: [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/about-github-pages), [Supabase auth settings](https://supabase.com/docs/guides/auth/general-configuration), [API keys](https://supabase.com/docs/guides/getting-started/api-keys), [row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security).

## Automated check

Run `node --test questlog/private.test.cjs` from the repository root. It drives the actual tracker scripts with a mocked Supabase endpoint and synthetic rows; it does not replace a live permission test on the Supabase project.
