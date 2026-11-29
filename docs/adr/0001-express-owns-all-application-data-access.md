# Express owns all application data access

Supabase is designed for clients to query tables directly under row-level security policies. Tomowa deliberately doesn't do that: RLS is enabled on `profiles`, `sessions`, and `session_requests` with **no policies**, so publishable-key clients can read nothing, and every read and write goes through the Express API over its server-side connection. Clients use Supabase only to get an access token. This keeps authorization, state-transition rules, and meeting-link privacy in one place (the service layer) instead of split between TypeScript and SQL policies.

## Consequences

- Adding an RLS policy "to make something work from the client" would open a second, unreviewed authorization path. Add an API endpoint instead.
- Database credentials and privileged Supabase keys must stay server-side.
