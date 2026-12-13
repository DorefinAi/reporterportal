# First Reporter portal

Next.js client app for the reporter portal. Reporter authentication and submissions use Supabase directly; the office
backend syncs submissions and statuses using its private service-role key. Never put that service-role key in this app.

## Local setup

Install dependencies with `npm install`, then create `.env.local` with the public browser settings:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
```

The `.env.local` in this checkout is already set for the `reporterportal` Supabase project. These settings are public;
row-level security in `../backend/portal_cloud/schema.sql` protects the data. The office service key belongs only in
the backend's private environment.

## Supabase schema migrations

The portal database schema lives in `supabase/migrations/`. To add a change, create a new timestamped SQL migration
there, review it, and apply it to the linked Supabase project with:

```powershell
npx supabase db push --remote
```

This checkout is linked to project `bttbjypirurgbdddyxmi`. Supabase CLI authentication is provided by the user's
`SUPABASE_ACCESS_TOKEN` environment variable. The initial migration is `20261213000100_reporter_portal.sql`.

The canonical schema contract is `../backend/portal_cloud/schema.sql`; keep that file and the migration in sync when
changing portal tables or row-level security.

## Run locally

```powershell
npm run dev
```
