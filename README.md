# Hostel Life Manager — Version 2

A mobile-friendly hostel organizer built with plain HTML, CSS and JavaScript. Supabase JavaScript v2 is loaded from its CDN; there is no backend server.

Version 2 adds income tracking, an income/expense/balance summary and editing for all saved records while retaining the original hostel tools and weekly food budget.

## Set up Supabase

1. In the Supabase dashboard for the project configured in `config.js`, open **Project Settings → API**.
2. Copy the project's **publishable key** (or legacy `anon` public key) and replace `PASTE_YOUR_PUBLISHABLE_KEY_HERE` in `config.js`.
3. Keep the Supabase URL in `config.js` as configured. Never put a secret key or `service_role` key in this frontend.
4. In Supabase **Authentication → URL Configuration**, add the app's local and deployed URLs to the allowed redirect URLs. Password reset links redirect to the current app URL with query parameters and hash removed, so allow that exact app URL. For GitHub Pages, this is typically `https://<username>.github.io/<repository>/`.
5. In **Authentication → Providers → Email**, configure email confirmation as desired. When confirmation is enabled, new users are told to confirm their address before logging in.

The app expects the existing `income`, `expenses`, `food_stock`, `shopping_items` and `recipes` tables and their Row Level Security policies. Ensure each table's policies let authenticated users select, insert, update and delete only their own rows. For example, policies should check `auth.uid() = user_id` for the table's `user_id` column. Keep RLS enabled.

## Run locally

Serve this folder over HTTP rather than opening `index.html` directly. One easy option, if Python is installed, is:

```sh
python -m http.server 8000
```

Then open `http://localhost:8000`. Configure `http://localhost:8000/**` as an allowed Supabase redirect URL if you use email confirmation. The app also shows a setup notice instead of initializing Supabase while the key is still the placeholder.

## Deploy to GitHub Pages

1. Create a GitHub repository and add `index.html`, `style.css`, `app.js`, `config.js` and this README.
2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, select the branch and `/ (root)` folder, then save.
4. Wait for GitHub Pages to publish the site and add its URL to Supabase's allowed redirect URLs.

GitHub Pages is static hosting; it does not need a build step or a backend server. `config.js` is public in the deployed site, so it must contain only the Supabase URL and publishable/anon key. Row Level Security is what protects users' data.

## Features

- Email/password sign up, login and logout
- Forgot-password email flow, recovery-link validation and in-app new-password confirmation
- Income records with source, amount, date and optional note; add, search, edit and delete
- Dashboard totals for income, expenses and current balance (income minus expenses)
- Add, search, edit and delete expenses, food stock, shopping items and recipes
- Weekly food spending progress against the ₹1,000 limit
- Food expiry warnings and a searchable shopping checklist with done/undo
- Responsive dark interface with compact two-row navigation on iPhone-sized screens
- Clear loading, success and error feedback
