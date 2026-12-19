# Deploy the temporary free demo

This demo uses Render Free and SQLite at `/tmp/schema_auditor_demo.sqlite3`. The filesystem
is ephemeral: accounts, sessions, projects, and saved reports can disappear after spin-down,
restart, or redeploy. This setup is for a client presentation, not durable production storage.

## Render API

1. Connect the repository's `uiux-design` branch to the existing Render Free service.
2. Set `ALLOWED_ORIGINS` to the exact frontend URL, for example `https://your-project.vercel.app`.
   Keep `SESSION_COOKIE_SECURE=true` and `SIMPLE_ADMIN_MODE=false` for the hosted product flow.
3. Set `PRODUCT_DATABASE_PATH=/tmp/schema_auditor_demo.sqlite3`. Do not configure or add a
   paid persistent disk for this demo.
4. Do not set `BOOTSTRAP_ADMIN_EMAIL` or `BOOTSTRAP_ADMIN_PASSWORD` until the admin setup
   step. The backend reads these only to create an admin if that email is not already present;
   it does not update an existing account. Confirm the account state before setting them.
5. Copy the public Render service URL and verify `/health` responds.

## Vercel frontend

1. Import the same GitHub repository into Vercel, select `uiux-design` as the production
   branch, and set `frontend` as the root directory.
2. Add `AUDITOR_API_URL` in Vercel for Production, Preview, and Development build scopes,
   using the Render URL without a trailing slash. Vercel builds fail if it is missing.
3. Deploy, then copy the Vercel URL into Render's `ALLOWED_ORIGINS` and redeploy the API.

## Access behavior

- The public site shows only the analyzer and a login button.
- `/admin.html` redirects to login when there is no valid session.
- The admin API and compact dashboard summary both verify the server-side admin role.
- Login fields are cleared on page load and after submitting; the application never pre-fills or displays the password.

Use HTTPS in both services. Browser privacy policies can restrict third-party cookies on some devices because the Vercel frontend and Render API are different sites. If that affects your users, host the frontend behind the same custom domain/reverse proxy as the API before sharing it broadly.
