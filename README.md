# Samieyul Islam Yamaan: portfolio + admin dashboard

The public site is plain HTML, CSS and JavaScript hosted on **GitHub Pages**.
All of its text, images and section settings live in a **Supabase** database,
and you edit them from a private dashboard at **`/admin`**. When you click
**Publish**, the live site changes straight away: no code edits, no rebuild,
no redeploy.

```
 Visitor ──► GitHub Pages (index.html, css, js) ──► Supabase: reads the "published" content
 You     ──► /admin (login) ──► Supabase: save draft → preview → publish
                                  ├─ Postgres: content, history, admin roles (Row Level Security)
                                  ├─ Auth: your email + password
                                  └─ Storage: uploaded images and PDFs
```

**Why not Next.js?** Your brief suggested Next.js but asked for the simplest
reliable setup. This one keeps your existing GitHub Pages hosting and build-free
workflow, costs nothing, and still covers every requirement (login, roles,
uploads, preview, instant publishing). Supabase enforces the security rules,
so a server of your own isn't needed.

---

## 1. Files

| Path | What it is |
|---|---|
| `index.html`, `css/site.css` | Page shell and the whole visual design (colours are variables at the top of the CSS) |
| `js/render.js` | Builds each section from the content |
| `js/motion.js` | Intro, scroll and hover animation |
| `js/sound.js` | Enter screen, background music, soft hover/click sounds |
| `js/space.js` | Animated space background: nebula band, twinkling stars, shooting stars, nova flares |
| `assets/audio/space-theme.mp3` | Background music (your Interstellar theme, volume-levelled, 2 MB) |
| `js/content.js` | Loads published content, or the draft in preview mode, or falls back to `content/site.js` |
| `js/config.js` | **The only file you fill in:** your Supabase URL and public key |
| `js/icons.js` | Line icons shared by the site and the dashboard |
| `content/site.js` | All your portfolio content, converted from your old `js/data.js`. Imported into the database on first login, and used as a backup if the database is unreachable |
| `admin/` | The dashboard (`index.html`, `admin.js`, `admin.css`, `schema.js` = which fields are editable) |
| `supabase/schema.sql` | Database tables, security rules, storage bucket. Run once |
| `assets/` | Your original images and files, plus `.webp` copies of every image (7 MB → 1.6 MB) that the site uses |
| `.github/workflows/static.yml` | Your existing GitHub Pages deploy (unchanged) |
| `.github/workflows/keepalive.yml` | Pings the database every 3 days so the free Supabase project doesn't pause |
| `tests/` | The automated tests used to check this build (not needed to run the site) |

Your original site (`js/data.js`, `js/main.js`, `js/fx.js`, `css/style.css`) is
untouched in your `Yamaan_portfolio_1-main` folder and in your GitHub history.

---

## 2. One-time setup (about 20 minutes)

Supabase moves menu items around occasionally, so if a name below differs
slightly, look for the nearest match.

### 2.1 Create the Supabase project
1. Sign up at <https://supabase.com> (free) and click **New project**. Pick a
   region close to Bangladesh (for example Singapore or Mumbai) and save the
   database password somewhere safe.
2. When it's ready, open **SQL Editor → New query**, paste the whole of
   `supabase/schema.sql`, and click **Run**. You should see "Success".

### 2.2 Create your login and make it an admin
1. **Authentication → Users → Add user → Create new user**: your email plus a
   strong password (12+ characters). Tick **Auto confirm user**.
2. Back in **SQL Editor**, run this (with your email):
   ```sql
   insert into public.admins (user_id, role)
   select id, 'admin' from auth.users where email = 'sameyulyamaan@gmail.com'
   on conflict (user_id) do update set role = 'admin';
   ```
   To give someone edit-only access later (they can save drafts and upload,
   but not publish), create their user the same way and run it with `'editor'`.
3. **Authentication → Sign In / Providers**: turn **off** "Allow new users to
   sign up". Nobody can create an account on your project, and anyone who
   somehow did still couldn't edit, because only users in `admins` can.
4. **Authentication → URL Configuration**: set **Site URL** to your live site,
   e.g. `https://yamaands.github.io/Yamaan_portfolio_1/`, and add
   `https://yamaands.github.io/Yamaan_portfolio_1/admin/` under **Redirect URLs**.
   The "Forgot password" email uses this.

### 2.3 Connect the site
1. **Project Settings → API Keys**: copy the **Project URL** and the
   **publishable** key (older projects call it the **anon public** key; either works).
2. Paste both into `js/config.js`:
   ```js
   SUPABASE_URL: "https://abcdxyz.supabase.co",
   SUPABASE_ANON_KEY: "sb_publishable_…",
   ```
   This key is meant to be public. It can only do what the database rules
   allow, which for visitors is "read the published content". **Never** put
   the `secret` / `service_role` key in this repo.

### 2.4 Deploy to GitHub Pages
Copy this folder's contents into your `Yamaan_portfolio_1` repository,
replacing the old files, then commit and push:
```bash
git add -A
git commit -m "Full-stack portfolio with admin dashboard"
git push
```
Your existing workflow deploys it. Check **Settings → Pages → Source = GitHub
Actions**. The site appears at `https://<username>.github.io/<repo>/` within a
minute or two.

### 2.5 First login and first publish
1. Open `https://…/admin/` and sign in.
2. The dashboard loads your content from `content/site.js` ("Unsaved changes").
3. Click **Save draft**, then **Publish**. From now on the live site reads from
   the database.

### 2.6 Keep the free project awake (recommended)
In GitHub: **Settings → Secrets and variables → Actions → New repository secret**.
Add `SUPABASE_URL` and `SUPABASE_ANON_KEY` with the same values as `config.js`.
The **Keep Supabase awake** workflow then runs every 3 days. You can test it
from the **Actions** tab with **Run workflow**.

---

## 3. Updating your portfolio (everyday use)

1. Go to `https://…/admin/` and sign in.
2. Pick a section on the left: **Profile & hero, Sections & order, Stats,
   Projects, Experience, Education, Leadership, Focus areas, Skills,
   Achievements, Certifications, Social links**.
3. Edit, then:
   - **Save draft** (or Ctrl/Cmd + S) stores your changes. Visitors don't see them yet.
   - **Preview** opens the site showing your draft, with a banner at the bottom.
   - **Publish** makes the draft live. You can add a short note ("added SQ Hues report").

Things you can do:
- **Projects:** add (+ Add project), edit, duplicate, delete; reorder with ↑ ↓ or
  by dragging the ⋮⋮ handle; ★ marks a project as *featured* (the large cards).
  The category becomes a filter button on the site automatically.
- **Images and PDFs:** click **Upload** or **Replace** on any image or file
  field. Images are resized and converted to WebP in your browser before
  upload, so they load fast. Allowed: JPG, PNG, WebP, GIF (max 8 MB) and PDF
  (max 10 MB). You can also paste an outside link (Google Drive, Credly…).
- **Sections & order:** untick a section to hide it, ↑ ↓ to reorder, rename
  headings and menu labels, and **+ Add custom section** for new parts
  (e.g. "Volunteering", "Publications") with text and cards.
- **Hero photo style:** **Natural colours** (default) keeps your real skin tone
  and only fades the photo's edges; **Orange-tinted** blends the whole photo into
  the glow; **Cut-out PNG** is for a photo with the background removed.
- **Gold highlight:** in Certifications, switch on *Gold highlight* to show a
  certificate as a large glowing card (on for CSCA and CSWA).
- **Status badges:** in Leadership, set Status to *Completed* or *Ongoing*.
- **Sound** (Profile & hero → Sound): switch music or hover/click sounds on/off,
  upload a different MP3, and pick the volume.
- **History & backup:** every publish is kept (latest 60). **Restore to draft**
  brings any old version back. **Download backup** saves all your text as a
  `.json` file, and **Load a backup** puts it back.
- **Media library:** every upload, marked "in use" or "unused"; copy links
  or delete files you no longer use.

---

## 4. Running it on your computer

From this folder:
```bash
python -m http.server 8000
```
Open <http://localhost:8000>. With `config.js` empty it shows `content/site.js`.
With `config.js` filled in it shows your live database content, and
<http://localhost:8000/admin/> works too. (Add `http://localhost:8000/admin/`
to Supabase's Redirect URLs if you want password-reset emails to work locally.)
Double-clicking `index.html` also works for a quick look (it shows
`content/site.js`), but the dashboard needs a server like the one above.

---

## 5. Configuration ("environment variables")

The site has no build step, so its settings are in `js/config.js` rather than a `.env` file.

| Setting | Where | Secret? |
|---|---|---|
| `SUPABASE_URL` | `js/config.js`, and GitHub secret for keep-alive | No |
| `SUPABASE_ANON_KEY` (publishable / anon key) | `js/config.js`, and GitHub secret for keep-alive | No (public by design) |
| `MEDIA_BUCKET` | `js/config.js` (default `media`) | No |
| Database password, `service_role` / secret key | Only in your Supabase account and password manager | **Yes: never put them in the repo** |
| Admin email + password | Supabase Auth | **Yes** |

---

## 6. How the sound works

- Music is part of the experience. Browsers never let a website play sound
  before the visitor's first click, so the loading screen ends with a glowing
  **Enter ✦** button (with your name). Clicking it, or pressing Enter, opens the
  site and starts the music. There's no mute button on the site; visitors can
  still lower their device or tab volume.
- Returning visitors whose browser already allows sound skip the Enter screen.
- The music loops quietly, swells a little while scrolling, and pauses when
  the tab is in the background.
- Hovering links and cards gives a faint tick, clicking a soft pop, and opening
  a project a light swoosh (generated in the browser, no extra files).
- To change it: Profile & hero → Sound (music file, volume, effects; turning
  "Music + Enter screen" off removes both).
- The current track is Hans Zimmer's *Day One* (Interstellar), which is
  copyrighted. Playing it on a public website without a licence can lead to a
  takedown or claim. A royalty-free track is the safe choice.

## 7. Security, in short

- Visitors can read **only** the published content (Row Level Security).
- Only logged-in users listed in `admins` can read or change the draft or upload files.
- Only `admin` users can publish or delete files. Publishing runs in a database
  function that re-checks the role on the server.
- Roles can only be changed from the SQL editor, never from the website.
- The database rejects content that isn't a portfolio object, or is over ~3 MB.
  Storage rejects file types other than images, PDFs and MP3s, and files over 10 MB.
- The dashboard validates required fields, lengths, emails, and blocks
  `javascript:` style links. The public site also refuses to render unsafe link
  types and escapes all text.
- `/admin` is marked `noindex` so search engines skip it.

---

## 8. Services and costs

| Service | Used for | Cost |
|---|---|---|
| GitHub Pages | Hosting the site and dashboard | Free for public repositories |
| GitHub Actions | Deploy + keep-alive ping | Free for public repositories |
| Supabase Free plan | Database, login, file storage | $0. Limits: 500 MB database, 1 GB file storage, 5 GB egress per month, max 2 active projects. **Free projects pause after about a week with no activity** (the keep-alive workflow prevents this; if it ever pauses, restore it from the Supabase dashboard; meanwhile the site shows `content/site.js`) |
| Supabase Pro (optional) | No pausing, daily backups | From $25/month. Not needed for a portfolio |
| Google Fonts (Poppins) | Typography | Free |
| jsDelivr CDN | Loads the Supabase library in the dashboard | Free |
| Custom domain (optional) | e.g. `yamaan.dev` | Around $10–15/year from a registrar. Set it in GitHub Pages settings, then update Supabase's Site URL |

Your content is tiny (about 30 KB of text) so you'll be far below every limit.

**Backups:** the free plan has no automatic database backups. Your safety net is
(1) publish history inside the database, (2) **History & backup → Download
backup** after big edits, and (3) `content/site.js` in the repo. To refresh
(3), open `content/site.js`, replace everything after `window.PF_SEED = ` with the contents of a downloaded backup, and push. Uploaded files can be
downloaded from Supabase → **Storage → media**.

---

## 9. What was tested, and what wasn't

Tested in this build:
- `supabase/schema.sql` on a real PostgreSQL 16 database, with stand-ins for
  Supabase's `auth` and `storage` schemas (`tests/rls_test.sql`). It installs
  cleanly, can be re-run, and all 21 permission checks behave as intended
  (visitors, strangers, editors and admins each get exactly their access).
- The dashboard and site in a real Chromium browser against a simulated
  Supabase (`tests/test_admin.py` + `tests/mock-supabase.js`): 39/39 checks.
  These cover login and refusal of wrong or non-admin accounts, editing,
  validation, add, reorder, feature, delete, upload with WebP resize, file-type
  rejection, hiding and adding sections, save, preview, publish, history,
  backup download, media library, editor role restrictions, and fallback when
  unconfigured. They also check that every edit shows up on the public site.
- Desktop (1440 px) and phone (390 px) layouts, the mobile menu, project popup,
  filters and expandable rows, all with no JavaScript errors.

**Not tested yet** (needs your accounts, so it happens during setup above):
your real Supabase project, real email/password login, real uploads to
Supabase Storage, and the GitHub Pages deployment. After step 2.5, do one
check: edit a word, publish, and reload the live site.

---

## 10. Where the design differs from the reference

- **Motion source.** The animation reference is a 9-second Pinterest video, not
  a live site, so timings and easing were matched by eye from its frames. Used
  from it: blurred text rising in line by line, "echo" copies behind section
  headings that slide as you scroll, a fanned photo stack (About), cards
  sliding up in sequence, list rows lighting up as they pass the middle of the
  screen, and the big "Let's work together." ending. Not used: the coloured
  pill tags floating around the hero.
- **Hero portrait.** The reference uses a cut-out studio portrait. Your photo
  keeps its natural colours and its edges fade into the orange glow. For the
  closest match, upload a background-removed PNG and choose *Cut-out PNG*.
- **Section mapping.** The reference's "Services" grid shows your focus areas,
  and its "Blogs" cards show your featured projects. Its blog row alternates
  image and text tiles; here every featured card is an image with the title on
  top. The reference doesn't show anything below Blogs, so Experience,
  Leadership, Education, Skills, Recognition and Contact were designed in the
  same style (dark cards, thin borders, orange accent, Poppins).
- **Logo.** The reference has a custom "a" mark; this uses a bold lowercase "y"
  (editable under Profile & hero → Logo letter(s)).
- **Contact form** opens the visitor's email app (as your old site did); there
  is no server-side sending.

---

## 11. Content worth a second look (copied exactly from your old `data.js`)

Fix any of these in the dashboard. Nothing was rewritten on your behalf.
- **AI-Based PPE Detection System:** its *Report* points to `LINE_BALANCE.png`
  (the line-balancing report), and its *My contribution* ends with a sentence
  copied from the line-balancing project.
- **Smart Automatic Bird Feeder…:** the title has "Production Line Balancing
  Dashboard" stuck on the end.
- **SQ Hues experience:** second bullet ends with "Describe another responsibility."
- **Category "Line Balanmcing & Work Study"** has a typo.
- **Both achievements** are dated 2027.
- **Removed because they were placeholders:** the GitHub link
  `github.com/yourusername/scm-optimization` on three projects, and the Google
  Scholar and ResearchGate profile links.
- **Skipped because the files don't exist:** `Pvm-2.jpeg`, `logos/ruet.png`, `logos/sqgroup.png`.
- **New short texts written from your own content** (edit freely): big hero
  name "samieyul / yamaan"; right-side line "Supply Chain. Operations.
  Logistics."; stats "12+ Projects · 7 Certifications · 3.62 CGPA at RUET".
  The first four projects are marked featured, and the focus cards are your
  eight academic interests (with no descriptions yet).

### Updated from your December 2026 CV
- CGPA 3.63 (education and stats strip); degree end "Expected Jan 2027".
- CSCA marked complete: certificate image, Certificate No. 2610302008, verify
  link www.iscea.org/verify-certification, Oct 2026. CSCA and CSWA shown as gold key certifications.
- Elevate Campus Ambassador (Aug 2025 – Aug 2026), Nestlé Youth Influencer
  (Oct 2025 – Dec 2026) and NesRiser (Jul 2026 – Oct 2026) marked **Completed**;
  Joint Secretary (Jan 2023 – Present) marked **Ongoing**.
- Added HSC and SSC (GPA 5.00/5.00) to Education, and "2nd Runner-up –
  Presentio 1.0" to Achievements.
- CV download replaced with the new CV.
- Not added: your phone number (kept off the public site; add it under
  Profile & hero → Phone if you want it shown).

### Text rewritten from your CV (Dec 2026)
- About = your CV professional summary; "Where I'm headed" = its closing lines.
- Hero line, focus cards, skills (three CV groups), SQ Hues attachment bullets,
  NesRiser / Youth Influencer / PVM / IPE Club descriptions, achievement names
  and the six CV projects (now listed first; the first four are featured).
- New **Research projects** section: your thesis and the co-authored case study.
- Stats: 3.63 CGPA · CSCA · 500+ students engaged.
- Projects not on your CV (SQ Hues RCA, line balancing, PPE, bird feeder,
  supply chain analysis, video editing) keep their earlier text.
