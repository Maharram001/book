# Book time with Maharram

A small website where friends book time with you: they choose Friend or Romantic (Romantic needs a password), pick their name, choose what to do, set a date and time, and submit. You see and manage every booking on the dashboard at `/#dashboard`.

## Files

| File | What it is |
|---|---|
| `index.html` | The site: booking form, live "pass" preview, About me section, dashboard |
| `styles.css` | All styling |
| `app.js` | Booking flow, dashboard, Supabase calls |
| `config.js` | **The file you edit**: Supabase keys, name lists, activities, quick times |
| `supabase.sql` | Database setup: table, password check, owner-only access |

## Try it now (demo mode)

Open `index.html` in a browser. With `config.js` keys left empty the site runs in demo mode: bookings are saved only in that browser, the romantic password is `demo`, and the dashboard opens without signing in. Good for testing, not for real bookings.

## Go live (about 10 minutes, free)

1. **Create a Supabase project** at https://supabase.com (free tier is enough).
2. **Set up the database.** Open `supabase.sql`, change the two values in step 2 (your romantic password and your own email), then paste it into Supabase → **SQL Editor** → **Run**.
3. **Create your dashboard login.** Supabase → **Authentication → Users → Add user → Create new user**, using the same email you put in the SQL, plus a password. Tick "Auto confirm user".
4. **Turn off public sign-ups.** Authentication → **Sign In / Providers** → disable "Allow new users to sign up". (Even if left on, only your email can see bookings.)
5. **Connect the site.** Supabase → **Project Settings → API**: copy the *Project URL* and the *anon public* key into `config.js`:
   ```js
   supabaseUrl: "https://xxxx.supabase.co",
   supabaseAnonKey: "eyJ...",
   ```
   The anon key is meant to be public; the database rules decide what it can do.
6. **Publish the folder.** Any static host works:
   - **GitHub Pages**: push these files to a repo → Settings → Pages → deploy from the `main` branch.
   - **Vercel / Netlify**: drag the folder onto the dashboard.

Then open `your-site/#dashboard`, sign in, and share the main link with your friends.

## Everyday changes

- **Activities**: edit the Friends and Romantic lists on the dashboard (`/#dashboard`); changes go live immediately.
- **Names and quick times**: edit the lists in `config.js`.
- **Romantic password**: change it in `supabase.sql` step 2 and run only that `insert … on conflict` statement again.
- **About me**: edit the text in the `<!-- ABOUT ME -->` section of `index.html`.
- **Holiday decorations**: `holidayMode` in `config.js` — `"auto"` (Christmas Dec 1–26, New Year's Eve Dec 27–Jan 6), `"christmas"`, `"newyear"` or `"off"`. Visitors can switch with the button in the header.

## How the security works

- Visitors can't read any bookings. They can only call `submit_booking`, which checks the romantic password **on the server** before saving.
- The password is stored in a private schema the website can't read, and wrong guesses are slowed down.
- Only a signed-in user whose email matches `owner_email` can see, accept, decline or delete bookings.
