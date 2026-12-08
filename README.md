# Smart Day Web

Smart Day is a responsive, installable task and routine planner built with React, TypeScript, and Vite.

## Run locally

```sh
npm install
npm run dev
```

Run `npm run build` for a production build and `npm run lint` for lint checks.

## Local accounts and data

The first visit offers local account creation or login. Credentials, tasks, settings, and other app data stay in this browser's local storage. There is no server authentication, cross-device sync, or cloud backup. Anyone with access to the browser profile can access its local data.

Onboarding has three skippable pages. Browser notification permission is requested only after the user chooses to enable alerts. In-app alarms work while Smart Day is open; delivery while it is closed depends on the browser and device.

Alarm settings let you enable or disable task alarms, scheduled reminders, and daily alarms separately, choose a tone, and control alarm sound and vibration. Use the preview button to hear the selected tone. Browser notifications are an optional, separate setting.
