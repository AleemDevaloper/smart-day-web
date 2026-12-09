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

Alarm settings let you enable or disable task alarms, scheduled reminders, and daily alarms separately, choose a tone, and control alarm sound and vibration. Use the preview button to hear the selected tone. Browser notifications are an optional, separate setting.

## Run the Laravel API locally

Requirements: PHP 8.3+ and Composer.

```powershell
cd backend
composer install
Copy-Item .env.example .env
php artisan key:generate
php artisan migrate
php artisan serve --host 127.0.0.1 --port 8000
```

Laravel defaults to SQLite locally; set `DB_CONNECTION`, `DB_HOST`, `DB_DATABASE`, `DB_USERNAME`, and `DB_PASSWORD` in `backend/.env` to use MySQL or PostgreSQL. Never commit `.env` files or production credentials.

In the project root, configure the frontend API URL and start Vite:

```powershell
'VITE_API_BASE_URL=http://127.0.0.1:8000/api/v1' | Set-Content .env.local
npm install
npm run dev
```

The Laravel API allows the local Vite ports and the deployed Vercel origin by default. Change `CORS_ALLOWED_ORIGINS` in the Laravel environment to your exact frontend origin(s); do not use `*` for production.

## Storage migration behavior

Switching from local to database storage copies the local dataset to a new/empty cloud account. If the account already has data, Smart Day asks whether to use the database copy or replace it with this browser's copy; the local browser copy is retained. Switching back to local downloads the latest database copy before changing modes. If the API is unavailable, the app does not silently switch or overwrite data.

## Deploying

Vercel hosts the React/Vite frontend; it does not run this Laravel/PHP API. Deploy the `backend/` Laravel project separately, for example to **Laravel Cloud** (managed Laravel hosting) or a PHP server managed with **Laravel Forge**. A PHP-capable VPS or Laravel-compatible host is another option. Provision a managed MySQL or PostgreSQL database with the API host, enable HTTPS, and set production environment variables (`APP_KEY`, `APP_ENV=production`, `APP_DEBUG=false`, database credentials, `APP_URL`, and `CORS_ALLOWED_ORIGINS`). Point the web server at Laravel's `backend/public` directory, install Composer dependencies, and run migrations as part of deployment.

On the Vercel project, set `VITE_API_BASE_URL=https://<your-api-domain>/api/v1` for the production environment and redeploy the frontend. The frontend calls the API directly; CORS must allow `https://smart-day-web.vercel.app` (and any custom domain). The API currently stores each user's complete Smart Day dataset as one JSON document, capped at 2 MB, in a database row. This is a straightforward first backend; separate relational tables can be introduced later if you need server-side search, reporting, or concurrent multi-device editing.

See the [Laravel deployment guide](https://laravel.com/docs/13.x/deployment) for production server requirements and deployment recommendations.
