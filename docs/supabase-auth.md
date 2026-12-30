# Go RoBo customer sign-in

Use the existing [Go-RoBo-Services project](https://supabase.com/dashboard/project/iftjfycerfievnxmosjy) for the storefront and admin portal. Both apps check the project URL in `lib/supabase-config.ts`. An empty or mismatched URL disables Supabase access. The storefront keeps its existing Neon, direct Google, and phone integrations.

## Before deployment

1. Check the project status in the Supabase dashboard. If paused, restore that project and wait for it to report healthy. The [Free plan](https://supabase.com/docs/guides/platform/billing-on-supabase) counts active projects across organizations where you are an owner or admin. Paused projects do not consume a slot. Low activity can cause another automatic pause.
2. Set `NEXT_PUBLIC_SUPABASE_URL=https://iftjfycerfievnxmosjy.supabase.co` and use the publishable key from that project's **Connect** dialog for `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. The older `NEXT_PUBLIC_SUPABASE_ANON_KEY` remains supported. Remove any stale value belonging to a different project. Keep the matching `SUPABASE_SERVICE_ROLE_KEY` server-only for privileged database operations. Check that `USER_SESSION_SECRET` and `ADMIN_TOKEN_SECRET` have separate random values. Keep the existing Neon connection.
3. Set `NEXT_PUBLIC_APP_URL` to the actual storefront origin. In [Auth URL configuration](https://supabase.com/dashboard/project/iftjfycerfievnxmosjy/auth/url-configuration), set that origin as the Site URL. Allow the exact callback, for example `https://go-robo.vercel.app/auth/callback`. Add `http://localhost:3000/auth/callback` only if testing locally. Rebuild after changing public variables.
4. In [Auth providers](https://supabase.com/dashboard/project/iftjfycerfievnxmosjy/auth/providers), configure Google with the provider redirect URI `https://iftjfycerfievnxmosjy.supabase.co/auth/v1/callback`. This differs from the existing direct Google callback at `/api/auth/google/callback`. When direct credentials are configured, the app keeps direct Google first to preserve order ownership. Supabase Google is used when direct credentials are absent and the Supabase Google provider is enabled. Plan any migration of existing account IDs before switching providers.
5. For Supabase email sign-in alongside direct Google, enable the email provider, set up [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp), and set the server variable `SUPABASE_EMAIL_SIGN_IN_ENABLED=true`. Supabase's default mail service limits recipients to project team members. Open each single-use link in the same browser that requested it. The login screen hides email when unavailable.
6. Review the deployed table grants, row-level security policies and role protections before opening sign-up. Check that customers cannot change their own role or read other users' orders, addresses or photos. The application uses the server's verified identity, trusted roles and confirmed contact details. The service key bypasses RLS, so the server checks ownership as well.

## Optional order copy

The original Neon order queue remains intact. The old `ORDER_MIRROR_TOKEN` is ignored. Leave `GOROBO_ORDER_MIRROR_TOKEN` unset unless the private mirror table and `gorobo-order-sync` function are ready on Go-RoBo-Services. To enable it, configure a fresh secret of 32 random bytes encoded as 64 lowercase hex characters in each sending app. Set the function secret `GOROBO_ORDER_MIRROR_SHA256` to the lowercase SHA-256 hex digest of the exact token string. The function refuses a different project URL or a missing fingerprint. Confirm the queue, table and function on the target project before sending any customer data.

## Verification

- Run `pnpm test`, `pnpm typecheck` and `pnpm build`. The Auth tests use the Supabase SDK with a mocked HTTP transport. They do not send mail or access customer records.
- Check `/api/auth/supabase-status` for configured and reachable. Check `/api/auth/google/status` separately for provider availability.
- In a fresh browser, visiting `/dashboard/billing` should open `/login`. After signing in, confirm that billing opens and the customer can only view their own orders. Repeat with a second account and a delivery photo. Verify that a customer cannot open `/admin`.
- Sign out and reopen `/dashboard/orders`. It should return to login. The catalog, cart, and tracking page should still be available.
