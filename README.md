# Smart Day Web

Smart Day is a responsive, installable task and routine planner built with React, TypeScript, and Vite. Supabase provides user accounts, optional cloud sync, assistant functions, and background Web Push. After signing in, users can choose local browser storage or database storage; local storage works offline.

## Run locally

```powershell
npm install
npm run dev
```

Run `npm run build` for a production build and `npm run lint` for lint checks.

For local development, copy `.env.example` to `.env.local` and set the Supabase project URL and publishable key. Production builds load `.env.production`; Vercel environment variables can override those public values. Supabase sign-in is required to use the app; choose local or database storage independently in Settings.

## Connect Supabase

1. Create a Supabase project and copy its Project URL and **publishable** API key from the project API settings.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env.local` for local development and in the Vercel project environment for Production, Preview, and Development as needed. Redeploy Vercel after changing its variables.
3. Configure Supabase Auth's Site URL as `https://smart-day-web.vercel.app` and add `https://smart-day-web.vercel.app/auth/callback` to the Redirect URLs allow-list. For local signup testing, also allow your local Vite callback URL, such as `http://localhost:5173/auth/callback`. Production signup confirmations redirect to the Vercel callback, where Supabase JS consumes the returned tokens and verifies the session.
4. From the repository root, link the Supabase CLI to your project and apply the included database migration:

   ```powershell
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push --remote
   ```

To enable Google or Apple sign-in, open **Supabase Dashboard → Authentication → Sign In / Providers**, enable each provider, and enter its provider credentials. Add `https://<project-ref>.supabase.co/auth/v1/callback` to the provider's allowed callback URLs. Google requires an OAuth client ID and secret; Apple requires an Apple Developer Services ID, Team ID, Key ID, and private key. Keep provider secrets in Supabase, not in frontend environment variables. The app returns through `/auth/callback`, which must remain in Supabase's redirect URL allow-list.

The migration creates the per-user `smartday_data` JSONB table with row-level security. Users can read and write only their own row. The browser's public key is safe to use only because database access is protected by RLS; never put a Supabase secret/service-role key in Vercel frontend variables.

The People & chat feature adds searchable profiles, chat requests, text messages, private file attachments, and recorded voice messages (files up to 25 MB). Signed-in users can find profiles by display name, request a chat, and send messages only after the recipient accepts. Profile names, About text, and profile photos are visible to signed-in users; email addresses and planner data are not included in the directory. Attachments are stored in a private bucket and served with short-lived signed URLs. Apply the latest migration with `npx supabase db push --remote` before using this feature.

Supabase sessions persist in the browser, so returning users go directly to the app until they log out. Switching storage copies planner data between the local browser and the signed-in Supabase account; signing out does not delete local planner data. Previous local-only or backend accounts and passwords are not transferred. Create a Supabase account; planner data still in this browser can be copied to it from Settings.

### Confirmation email branding

The Supabase Auth service sends confirmation messages; the app never handles or emails access tokens itself. To brand the message, open **Supabase Dashboard → Authentication → Email Templates → Confirm signup** and use the HTML from [`supabase/templates/confirm-signup.html`](./supabase/templates/confirm-signup.html). Keep `{{ .ConfirmationURL }}` in the button link so Supabase can validate the one-time token before redirecting to the app. Configure a custom SMTP provider under **Authentication → SMTP Settings** to send from your own verified address/domain; without SMTP, Supabase's built-in sender and delivery limits apply. Keep all SMTP credentials in Supabase, never in Vite environment variables.

## Assistant

The `assistant-chat` Edge Function keeps the OpenRouter credential off the frontend and limits signed-in users to 10 requests per minute. Set the key as a Supabase Function secret and deploy:

```powershell
npx supabase secrets set OPENROUTER_API_KEY=<your-private-key> OPENROUTER_MODEL=openai/gpt-oss-20b:free APP_URL=https://smart-day-web.vercel.app
npx supabase functions deploy assistant-chat
```

The model's availability, free-tier limits, and terms may change. The optional “Include today's task titles and habits” setting shares only that limited summary; otherwise, planner data is not added to the AI request. Voice input and read-aloud use browser speech features and require your explicit interaction.

## Background browser notifications

In-app alarms work while Smart Day is open. Background Web Push for alarms and chat messages requires HTTPS, browser permission enabled in Settings, VAPID keys, deployed Supabase Functions, and Supabase Cron for scheduled alarms. Chat notifications are sent to the recipient's opted-in push subscriptions; the sender's name and message text or attachment name are included in the notification. Push is best-effort: browser/OS restrictions, connectivity, and battery settings can delay or prevent delivery. A powered-off phone cannot receive app notifications.

1. Generate a VAPID key pair locally with `npx web-push generate-vapid-keys`. Keep the private key secret; do not paste it into source files or commit it.
2. Add the values privately to Supabase Functions secrets:

   ```powershell
   npx supabase secrets set WEB_PUSH_VAPID_PUBLIC_KEY=<public-key> WEB_PUSH_VAPID_PRIVATE_KEY=<private-key> WEB_PUSH_VAPID_SUBJECT=mailto:admin@your-domain.com CRON_SECRET=<long-random-secret>
   ```

   `CRON_SECRET` can be generated with Node:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

3. Deploy the push functions:

   ```powershell
   npx supabase functions deploy push-vapid-key
   npx supabase functions deploy push-sync
   npx supabase functions deploy push-unsubscribe
   npx supabase functions deploy push-dispatch
   npx supabase functions deploy chat-notify
   ```

4. In Supabase Database settings, enable the `pg_cron`, `pg_net`, and Vault extensions. In the SQL Editor, store the project function URL and the same `CRON_SECRET` in Vault, then schedule the dispatcher once a minute. Replace both placeholders privately; do not commit real values:

   ```sql
   select vault.create_secret(
     'https://<project-ref>.supabase.co/functions/v1/push-dispatch',
     'smartday_push_dispatch_url'
   );
   select vault.create_secret('<same CRON_SECRET>', 'smartday_push_cron_secret');

   select cron.schedule(
     'smartday-web-push-dispatch',
     '* * * * *',
     $$
     select net.http_post(
       url := (
         select decrypted_secret
         from vault.decrypted_secrets
         where name = 'smartday_push_dispatch_url'
       ),
       headers := jsonb_build_object(
         'Content-Type', 'application/json',
         'x-cron-secret', (
           select decrypted_secret
           from vault.decrypted_secrets
           where name = 'smartday_push_cron_secret'
         )
       ),
       body := '{}'::jsonb
     );
     $$
   );
   ```

### App update notifications

The app checks its deployed commit version while open and shows a **Check now** refresh prompt when a newer build is available. Successful Vercel Production deployments can also send a Web Push announcement to registered devices through `.github/workflows/release-notify.yml`. To enable that broadcast:

1. Apply the migration with `npx supabase db push --remote` and deploy `release-notify`.
2. Generate a long random secret (do not reuse `CRON_SECRET`) and configure it as a Supabase Function secret:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   npx supabase secrets set APP_RELEASE_NOTIFICATION_SECRET=<long-random-secret>
   ```

3. Add GitHub Actions repository secrets named `SUPABASE_URL` and `APP_RELEASE_NOTIFICATION_SECRET`. Use the Supabase Project URL and the same random secret as above.
4. Ensure the Vercel GitHub integration reports successful Production deployments as GitHub `deployment_status` events. The workflow sends one announcement per deployed commit. After adding secrets, run **Actions → Notify Smart Day users about production updates → Run workflow** once to announce the current commit; later production deployments are announced automatically.

Push delivery is limited to devices where a user has enabled browser notifications and the device subscription is still valid. Users without push permission see the in-app update prompt the next time they visit. Browser and operating-system delivery restrictions still apply.

Background schedules store the browser push subscription and alarm/reminder titles and times in the Supabase project, including when planner storage is local. Chat notifications also use the recipient's push subscription and the message preview. The push tables have no public RLS policies and can only be accessed by server-side functions. Supabase's Free plan has quotas and may pause inactive projects; check the current [Supabase pricing and limits](https://supabase.com/pricing).

## Features and limitations

The welcome tour introduces Smart Day before sign-in. After a user's first sign-in, an in-app guided tour opens each main section and explains its features. It can be skipped, navigated step by step, or replayed later from **Settings → Replay feature tour**; completion is saved per account in that browser.

Settings includes Dark, Light, System, and Mixed color modes plus a scrollable theme gallery based on the supplied mobile design references. Each preset applies its own colors and matching collage artwork to the home greeting; you can also choose a compressed image for the time-and-progress card.

Alarm settings let you enable task, reminder, and daily alarms separately, choose a tone, and control sound and vibration. Browser notification sound and timing are controlled by the operating system; Web Push cannot provide the same exact behavior as a native clock app. Use the native Expo app for OS-scheduled local alarms where stronger device-level scheduling is needed. No app can ring while the phone is fully powered off.
