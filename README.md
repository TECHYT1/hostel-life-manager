# Hostel Life Manager

A mobile-friendly hostel organizer built with plain HTML, CSS and JavaScript. Supabase JavaScript v2 is loaded from its CDN; there is no backend server.

## Set up Supabase

1. In the Supabase dashboard for the project configured in `config.js`, open **Project Settings → API**.
2. Copy the project's **publishable key** (or legacy `anon` public key) and replace `PASTE_YOUR_PUBLISHABLE_KEY_HERE` in `config.js`.
3. Keep the Supabase URL in `config.js` as configured. Never put a secret key or `service_role` key in this frontend.
4. In Supabase **Authentication → URL Configuration**, add the app's local and deployed URLs to the allowed redirect URLs. For GitHub Pages, this is typically `https://<username>.github.io/<repository>/`.
5. In **Authentication → Providers → Email**, configure email confirmation as desired. When confirmation is enabled, new users are told to confirm their address before logging in.

The app expects the existing `expenses`, `food_stock`, `shopping_items` and `recipes` tables and their Row Level Security policies. Ensure each table's policies let authenticated users select, insert, update and delete only their own rows. For example, policies should check `auth.uid() = user_id` for the table's `user_id` column. Keep RLS enabled.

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
- Dashboard totals, weekly food spending and a ₹1,000 weekly food budget
- Add, search and delete expenses; food stock; and recipes
- Food expiry warnings and a searchable shopping checklist with done/undo
- Responsive dark interface, loading feedback and visible errors
