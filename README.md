# Smart Day Web

Smart Day is a responsive, installable task and routine planner built with React, TypeScript, and Vite.

## Run locally

```sh
npm install
npm run dev
```

Run `npm run build` for a production build and `npm run lint` for lint checks.

## Accounts and data

The first visit offers a device-only account or a database account. Device-only credentials and data stay in this browser. Database accounts use the Laravel API in `backend/`; select **Database storage** in Settings to sync Smart Day data across signed-in devices. Access tokens are stored in browser local storage. Use HTTPS in production and protect accounts with strong, unique passwords.

Onboarding has three skippable pages. Browser notification permission is requested only after the user chooses to enable alerts. In-app alarms work while Smart Day is open; delivery while it is closed depends on the browser and device.

Alarm settings let you enable or disable task alarms, scheduled reminders, and daily alarms separately, choose a tone, and control alarm sound and vibration. Use the preview button to hear the selected tone. Browser notifications are an optional, separate setting. When enabled on a supported deployed browser, Web Push can show scheduled notifications while the page is closed. Push delivery is best-effort and cannot work while the phone is powered off; OS/browser restrictions, network access, and battery settings can also affect delivery.

### Configure background browser alarms

Background browser alarms use Laravel Web Push and require HTTPS, browser notification permission, and a running Laravel scheduler. Only the browser push subscription and alarm/reminder titles and times are sent to the backend for this feature, including when the rest of the app uses local storage.

1. From `backend/`, run `php artisan webpush:generate-vapid-keys`. Store the generated public and private keys securely; never commit them.
2. Set `WEB_PUSH_VAPID_PUBLIC_KEY`, `WEB_PUSH_VAPID_PRIVATE_KEY`, and `WEB_PUSH_VAPID_SUBJECT` (for example, `mailto:admin@your-domain.com`) in the Laravel environment. The subject should be a contact URI controlled by the app owner.
3. Apply the migration with `php artisan migrate --force`.
4. Configure the host's scheduler to run `php artisan schedule:run` every minute. The Laravel schedule dispatches due notifications with `smartday:dispatch-web-push`.
5. Set the frontend's `VITE_API_BASE_URL` to the Laravel API URL ending in `/api/v1`, then redeploy the frontend.

On Windows, if local PHP reports that it cannot create a key, set `OPENSSL_CONF` to the OpenSSL configuration bundled with PHP before running the Artisan command:

```powershell
$env:OPENSSL_CONF = Join-Path (Split-Path (Get-Command php).Source) 'extras\ssl\openssl.cnf'
php artisan webpush:generate-vapid-keys
```

Browser push usually cannot play a custom alarm tone or guarantee an exact-time alert; notification sound and timing are controlled by the operating system and push service. Keep the native Expo app for OS-scheduled local alarms where stronger device-level scheduling is needed. No app can ring while the phone is fully powered off.

## Themes and AI assistant

Settings includes Dark, Light, System, and Mixed color modes plus a scrollable theme gallery based on the supplied mobile design references. Each preset applies its own colors and matching collage artwork to the home greeting; you can also choose a compressed image for the time-and-progress card.

The Smart Day assistant is available to signed-in database accounts. Its Laravel endpoint calls OpenRouter without exposing provider credentials to the browser. Set `OPENROUTER_API_KEY` as a secret environment variable in Laravel Cloud (or locally in the ignored `backend/.env`) and set `OPENROUTER_MODEL=openai/gpt-oss-20b:free`. Free model availability, rate limits, and terms may change. The optional “Include today's task titles and habits” toggle shares only that limited summary; otherwise, planner data is not added to the AI request. Voice input and read-aloud use browser speech features and require your explicit interaction.

## Run the Laravel API locally

Requirements: PHP 8.3+, Composer, and MySQL 8+.

```powershell
cd backend
composer install
Copy-Item .env.example .env
php artisan key:generate
php artisan migrate
php artisan serve --host 127.0.0.1 --port 8000
```

Create the database in MySQL, then set the local MySQL connection values in `backend/.env` before running migrations:

```sql
CREATE DATABASE smart_day CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Tests use an in-memory SQLite database. Never commit `.env` files or production credentials.

In the project root, configure the frontend API URL and start Vite:

```powershell
'VITE_API_BASE_URL=http://127.0.0.1:8000/api/v1' | Set-Content .env.local
npm install
npm run dev
```

The Laravel API allows the local Vite ports and the deployed Vercel origin by default. Change `CORS_ALLOWED_ORIGINS` in the Laravel environment to your exact frontend origin(s); do not use `*` for production.

## Storage migration behavior

Switching from local to database storage copies the local dataset to a new/empty cloud account. If the account already has data, Smart Day asks whether to use the database copy or replace it with this browser's copy; the local browser copy is retained. Switching back to local downloads the latest database copy before changing modes. If the API is unavailable, the app does not silently switch or overwrite data.

## Deploying to Laravel Cloud

The Laravel API is in `backend/` and is already pushed to the `main` branch of this repository. In [Laravel Cloud](https://cloud.laravel.com):

1. Choose **New application**, connect GitHub, and select `AleemDevaloper/smart-day-web`.
2. When Cloud detects the monorepo, select **`backend/`** as the Laravel application directory. This makes `backend/` the root for builds and runtime commands.
3. Use a supported PHP runtime (the project requires PHP 8.3+). For this API-only Laravel app, set the build command to `composer install --no-dev --optimize-autoloader && php artisan optimize`; frontend assets are built separately by Vercel.
4. Set the deploy command to `php artisan migrate --force`.
5. From the environment infrastructure canvas, **Add database** → create or attach a **Laravel MySQL** database in the same region as the app, and attach it to the environment. Laravel Cloud injects `DB_CONNECTION`, `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, and `DB_PASSWORD`; redeploy after attaching the database.
6. Configure environment variables: `APP_ENV=production`, `APP_DEBUG=false`, `APP_URL` (the Cloud domain), `CORS_ALLOWED_ORIGINS=https://smart-day-web.vercel.app`, and `SANCTUM_TOKEN_EXPIRATION=43200`. Set `OPENROUTER_API_KEY` as a secret in Cloud and `OPENROUTER_MODEL=openai/gpt-oss-20b:free`. Set a valid `APP_KEY` (Laravel Cloud may generate one; otherwise generate with `php artisan key:generate --show`). Do not put API keys or database credentials in Git.
7. For background alarms, generate VAPID keys locally with `php artisan webpush:generate-vapid-keys`, then add `WEB_PUSH_VAPID_PUBLIC_KEY`, `WEB_PUSH_VAPID_PRIVATE_KEY`, and `WEB_PUSH_VAPID_SUBJECT` to Cloud environment secrets. Never commit the private key.
8. In Laravel Cloud, open the environment's **App cluster**, enable the **Scheduler** toggle, then save and redeploy. Cloud runs `schedule:run` every minute. The dispatch task uses `onOneServer()` and `withoutOverlapping()` to avoid duplicate dispatch across replicas. Without the scheduler, queued background alarms will not be sent.
9. Deploy, then confirm the Cloud environment is healthy at `/up`. Laravel Cloud enables push-to-deploy by default, so pushes to the configured Git branch deploy automatically.
10. In Vercel project settings, set `VITE_API_BASE_URL=https://<your-laravel-cloud-domain>/api/v1` for Production and redeploy the frontend. Add your exact Vercel/custom domain to `CORS_ALLOWED_ORIGINS`; do not use `*`.

If configuring a direct SSL connection to MySQL, Laravel Cloud's MySQL guidance uses `MYSQL_ATTR_SSL_CA=/etc/ssl/certs/ca-certificates.crt`. The database attached to the environment must be the same Laravel MySQL resource that supplies Laravel's `DB_*` values.

See the official [Laravel Cloud quickstart](https://cloud.laravel.com/docs/quickstart), [monorepo deployment guide](https://cloud.laravel.com/docs/monorepos), [Laravel PHP deployment guide](https://cloud.laravel.com/docs/deploy-guides/laravel), [Laravel Cloud scheduler guide](https://cloud.laravel.com/docs/scheduled-tasks), [Laravel MySQL docs](https://cloud.laravel.com/docs/resources/databases/laravel-mysql), and [push-to-deploy guide](https://cloud.laravel.com/docs/deployments).

## Other deployment options

Vercel hosts the React/Vite frontend; it does not run this Laravel/PHP API. Other choices include a PHP server managed with **Laravel Forge** or a PHP-capable VPS. Provision a managed MySQL database with the API host, enable HTTPS, configure production environment variables, and run migrations during deployment.

The API currently stores each user's complete Smart Day dataset as one JSON document, capped at 2 MB, in a database row. This is a straightforward first backend; separate relational tables can be introduced later if you need server-side search, reporting, or concurrent multi-device editing.

See [Laravel deployment documentation](https://laravel.com/docs/13.x/deployment) for production server requirements and deployment recommendations.
