# Pub website, dark theme

A complete website for a pub: menu, tap list, events, live table booking, private hire enquiries and a staff area for editing everything. It is set up for VINTAGE 7. The beers, dishes, prices and contact details are made-up sample content.

![Home page](docs/home.png)

The home page opens with a 3D glass pitcher being poured half full on a walnut table, in front of a photo of the bar. The beer sloshes as the pointer moves.

## Run it

You need [Node.js](https://nodejs.org) 22.13 or newer. There is nothing else to install.

```bash
cp .env.example .env    # Windows: copy .env.example .env
npm start
```

Open http://localhost:3000. The staff area is at http://localhost:3000/admin. If `ADMIN_PASSWORD` is empty, a temporary password is printed when the site starts.

| Command | What it does |
| --- | --- |
| `npm start` | Runs the site |
| `npm run dev` | Runs it and restarts when a file changes |
| `npm test` | Runs the automated tests |
| `npm run backup` | Saves a copy of the database in `data/backups` |

## Make it yours

Sign in at `/admin` and choose **Edit the site**. Start with **Pub details**, then opening hours, booking rules, taps, menu, events and questions. Changes go live when you save.

Some things live in the code:

- **Colours and fonts:** the variables at the top of `public/css/site.css`
- **Private hire spaces, privacy notice, booking terms, accessibility page:** `src/views/pages.js`
- **Logo, tab icon, table and home page photo:** `public/img` (replace `bar.webp` to change the home page photo, `arch.webp` to change the photo behind the pages)
- **Photos:** add files to `public/photos`, then list them under **Photos** in the staff area

The files in `content/` are only the starting content. Once staff save a section, the saved version in the database is used instead.

## How it is organised

```
server.js            Reads settings and starts the site
src/app.js           Routes: pages, forms, staff area
src/booking.js       Table availability, booking, cancelling
src/time.js          Opening hours, time zones, the "open now" status
src/schema.js        Every editable field and its rules
src/store.js         SQLite database
src/auth.js          Staff sign-in
src/http.js          Security headers, files, rate limits
src/views/           Page templates
public/              Styles, scripts, fonts, images
public/js/pitcher3d.js  The 3D pitcher on the home page (WebGL, no libraries)
content/             Starting content
test/                Automated tests
```

## Put it online

It needs a host that runs Node.js (or Docker) and keeps a disk between restarts. Static hosts such as GitHub Pages will not work, because bookings need a server.

1. Set `NODE_ENV=production`, `BASE_URL=https://your-domain` and an `ADMIN_PASSWORD` of 12 characters or more.
2. Point `DATA_DIR` at the persistent disk.
3. Serve it over HTTPS. Staff sign-in needs it once `BASE_URL` starts with `https://`.
4. Behind a reverse proxy, set `TRUST_PROXY=1` so rate limits apply per guest.
5. Run one copy of the server only. Bookings are checked inside that one process.
6. Schedule `npm run backup` and copy the backups somewhere else.

With Docker:

```bash
docker build -t pub-site .
docker run -p 3000:3000 -v pub-data:/data -e BASE_URL=https://your-domain -e ADMIN_PASSWORD='a-long-password' pub-site
```

## Booking messages

Guests see their confirmation on screen, with a private link to cancel and a calendar file. **The site does not send emails, SMS or WhatsApp messages by itself.** Set `NOTIFY_WEBHOOK_URL` and it will send JSON for `booking.created`, `booking.cancelled` and `enquiry.created` to a service that does. Failed messages are logged and not retried, so treat the staff area as the record.

## Before you launch

- [ ] Replace the sample name, address, phone, menu, prices and allergens
- [ ] Check the allergen list with the kitchen
- [ ] Set the legal drinking age for your state or country (the sample uses 21)
- [ ] Have a lawyer check the privacy notice, booking terms and any drink promotions
- [ ] Edit the claims about step-free access, spaces and capacity so they are true for your pub
- [ ] Add your own photos
- [ ] Link the site from your Google Business Profile

## Not included

Online payments and deposits, ticket sales, QR table ordering, loyalty and an AI assistant. Each needs an account with an outside provider.

## Licences

Code: MIT, see `LICENSE`. Fonts: Young Serif and Instrument Sans, SIL Open Font License, copies in `public/fonts`.
