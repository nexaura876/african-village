# African Village, Flensburg

Website and booking system for the hair salon African Village.

Customers choose a style, see the price and request an appointment. The salon sees every request in its own panel and controls everything there alone: bookings, customers, money, prices, opening hours, days off and photos.

**Everything is built, connected and online.** What is still open is in the next list, with the person who does it. Nobody has to write code.

| What | Where |
|---|---|
| Website for customers | https://nexaura876.github.io/african-village/ |
| Salon panel | https://nexaura876.github.io/african-village/admin.html |
| Guide for the salon | [English](guides/Guide-English.pdf), [German](guides/Anleitung-Deutsch.pdf) |

## What is still open

| Who | What |
|---|---|
| The person who buys the domain | [Connect the domain](#connect-the-domain) |
| NEXAURA | [Give the salon its login](#give-the-salon-its-login) and [sign the data contract](#sign-the-data-contract) |
| The salon | [Enter the real prices and open the website](#enter-the-real-prices-and-open-the-website) |

## Connect the domain

For the person who buys the domain. Please keep the order. The same steps [as a PDF](guides/Domain-English.pdf).

### 1. Buy the domain

Any domain company is fine. Take only the domain, no web hosting and no website builder.

These names were still free on 28 December 2026: `africanvillage-flensburg.de` and `african-village-flensburg.de`.

Register it in the name of the shop owner.

### 2. Add it on GitHub

This step needs the login of the NEXAURA account. Without it GitHub shows an error page (404). If you do not have the login, send the domain name to NEXAURA and wait for their OK.

1. Log in and open [Settings, Pages](https://github.com/nexaura876/african-village/settings/pages).
2. Type the domain under **Custom domain**, without `www`.
3. Click **Save**.

### 3. Add the records at the domain company

Open the DNS page of the domain.

1. Delete the old **A**, **AAAA** and **CNAME** records for `@` and `www`, and any record with a star (`*`). Leave MX and TXT records as they are, they belong to e-mail.
2. Add these nine records:

   | Type | Name | Value |
   |---|---|---|
   | A | @ | 185.199.108.153 |
   | A | @ | 185.199.109.153 |
   | A | @ | 185.199.110.153 |
   | A | @ | 185.199.111.153 |
   | AAAA | @ | 2606:50c0:8000::153 |
   | AAAA | @ | 2606:50c0:8001::153 |
   | AAAA | @ | 2606:50c0:8002::153 |
   | AAAA | @ | 2606:50c0:8003::153 |
   | CNAME | www | nexaura876.github.io |

`@` means the domain itself. Some companies want an empty field instead.

### 4. Wait, then turn on the lock

It can take up to 24 hours. Then open the GitHub page from step 2 again and tick **Enforce HTTPS**.

### How to check that it works

- Open the domain: the website appears.
- Open the domain with `/admin.html` at the end: the salon panel appears.

That is all. No file has to be changed, and the old address forwards to the new one.

If the salon already used its panel at the old address: log in once more at the new one, and switch on **Message on this phone** there again (under **Website**).

| If you see this | Do this |
|---|---|
| A page of the domain company | An old record or a forwarding is still active. Remove it, see step 3. |
| "There isn't a GitHub Pages site here" | The name is missing on GitHub or spelled differently, see step 2. |
| A warning about the certificate, or **Enforce HTTPS** cannot be ticked | GitHub is still preparing the certificate. Wait until the 24 hours are over. |

## Give the salon its login

For NEXAURA. The login exists already. It is made by hand, nobody can register from outside.

1. Give the salon the e-mail and the password, best in person.
2. The salon changes the password in the panel: **Website**, then **Change password**.

If something changes later, open [Users in Supabase](https://supabase.com/dashboard/project/djvrutxdjhbkhjhhcrrk/auth/users) with the NEXAURA account.

- **Password forgotten:** delete the user, then **Add user**, **Create new user**. Type the e-mail and a new password (10 characters or more) and tick **Auto Confirm User**. Bookings, customers and money stay.
- **A second person:** create the user the same way. Then run this line in the SQL Editor:

  ```sql
  insert into public.admins select id from auth.users where email = 'EMAIL';
  ```

  With more than one login, a forgotten password also needs this line.

### Sign the data contract

The customers' data is stored in the NEXAURA account. European law (GDPR, article 28) therefore asks for a contract between the salon and NEXAURA, in German *AVV*. NEXAURA has a draft ready. Let an expert check it, then both sign it.

The contract with Supabase is already [part of their terms](https://supabase.com/legal/dpa).

## Enter the real prices and open the website

For the salon. The same list is on the first page of the panel. It is best to connect the domain first, because the login, the messages and the icon on the phone belong to one address.

1. **Check prices.** Name, price, duration and photo of every style. What is there now are examples.
2. **Check opening hours** and enter the days off.
3. **Upload your own photos.** Only show people who agreed to it.
4. **Enter the owner's name.** German law requires it in the legal notice.
5. **Switch on phone messages.** On an iPhone, first open the panel in Safari and tap Share, Add to Home Screen. Then open it from there.
6. Tap **Open the website**. The preview note disappears, and Google may show the website.

Outside the panel:

- Put the new address into the profiles on Google Maps and Facebook.
- Let an expert look at the two legal pages, [Impressum](https://nexaura876.github.io/african-village/impressum.html) and [Datenschutz](https://nexaura876.github.io/african-village/datenschutz.html).
- Sign the [data contract](#sign-the-data-contract) with NEXAURA.

## How it works

1. A customer picks a style, a day and a time on the website and sends the request.
2. The request is saved in the database. The salon gets a message on the phone.
3. The salon taps **Confirm** or **Cancel** in the panel. A WhatsApp message is ready, in the customer's language.
4. After the appointment the salon taps **Done**. The amount then appears under **Money**.

A change in the panel, for example a new price or a day off, is on the website at once.

## Good to know

- **Costs.** The website (GitHub) and the database (Supabase) run on free plans. Only the domain costs money.
- **Money** is an overview. It does not replace a cash register or receipts.
- **Old data.** Names, phone numbers and notes are deleted by themselves one year after an appointment. Day, style and price stay.
- **Backup.** The free plan of the database has no automatic backup. The salon can save the **List for the tax adviser** under Money every month. The paid plan (Pro) makes a backup every day.

### If booking or the panel stops working

The free database falls asleep after about a week with hardly any use. The website and the phone number stay visible, but booking and the panel stop.

- **Wake it up:** open the [project in Supabase](https://supabase.com/dashboard/project/djvrutxdjhbkhjhhcrrk) with the NEXAURA account and click **Resume project**. Everything is there again. This works for up to one year.
- **So that it stays awake:** a [Website check](https://github.com/nexaura876/african-village/actions/workflows/check.yml) is set to open the website, the panel and the database four times a day. GitHub can start it hours late or leave one out. If something does not answer, GitHub sends an e-mail to the NEXAURA account.
- **To check it yourself:** open the same page with the NEXAURA account, click **Run workflow**, then the green button **Run workflow**. A green tick after about a minute means that everything answers.
- GitHub stops this check after 60 days without a change in this project. Daily visitors keep the database awake too. To start the check again, open the same page and click **Enable workflow**.

## For programmers

Static files, no build step, no libraries. To try it on a computer, run `python -m http.server 4173` in this folder.

| File | What it does |
|---|---|
| `index.html`, `js/site.js`, `css/style.css` | the website in German, English and Danish |
| `admin.html`, `js/admin.js`, `js/admin-texts.js`, `css/admin.css` | the salon panel in German and English |
| `js/api.js` | the connection to the database |
| `js/demo.js` | a preview without a database, with the same rules |
| `js/i18n.js`, `js/ui.js`, `js/theme.js` | languages, shared parts, day and night |
| `supabase/schema.sql` | all tables, rules and rights |
| `supabase/config.jsonc` | project settings: nobody can sign up, passwords have 10 characters or more |
| `supabase/functions/notify`, `sw.js`, `manifest.webmanifest` | the message and the icon on the salon's phone |
| `impressum.html`, `datenschutz.html`, `js/legal.js` | the legal pages |
| `.github/workflows/check.yml` | the Website check |

Please keep:

- Price, duration and free times are calculated in the database, not in the browser. Nobody can change them from outside.
- **Money is not a cash register.** Do not add a choice between cash and card, or receipts. In Germany software that records cash payments needs a certified security device (TSE).
- The secret key of Supabase never goes into a file here. Everybody can read these files.

### A new database

Only if a second project is needed. The present one is ready.

1. Create a new project in Supabase, region **Frankfurt**.
2. Under Authentication, Sign In / Providers, switch off **Allow new users to sign up**. Under Email set the minimum password length to 10. Or run `supabase config push`, the settings are in [`supabase/config.jsonc`](supabase/config.jsonc).
3. In the SQL Editor run the whole file [`supabase/schema.sql`](supabase/schema.sql) once.
4. Under Edge Functions deploy [`supabase/functions/notify`](supabase/functions/notify/index.ts) with the name `notify`. Then run it once with **Test**, it makes its own keys.
5. Create the login: Authentication, Users, **Add user**, **Create new user**, with **Auto Confirm User**. The first user becomes the owner of the panel.
6. Copy the Project URL and the public (publishable) key into [`js/config.js`](js/config.js).
7. Change the address in the `preconnect` line of `index.html` and `admin.html`.

Photos: Pexels. Font: Figtree (OFL). Icons: Phosphor (MIT). Map: © OpenStreetMap contributors (ODbL).
