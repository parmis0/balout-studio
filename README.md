# استودیو بلوط · Balout Studio

Website for a custom cabinet maker, in Persian (right to left). The hero is a real-time 3D kitchen whose
cabinets open when you click them.

![Home page](docs/preview.jpg)

> وب‌سایت نمونه برای یک کابینت‌سازی، با آشپزخانه سه‌بعدی تعاملی. نام، اطلاعات تماس و قیمت‌ها نمونه‌اند.

## Features

- **3D kitchen**: 11 parts with close-ups, a guided tour and doors that open
- **Exploded cabinet**: scrolling pulls a base cabinet apart, layer by layer
- **Price calculator**: drag the walls of a floor plan and a receipt is printed
- **Material guide**: 3D sample door with real finishes, rated side by side
- **Contact form** written as a sentence: requests are stored in PostgreSQL and get a tracking code
- **Bots on Telegram and Bale**, connected in the panel: after the form, customers ask about prices, materials and delivery; what the bot
  does not know goes to the owner, whose reply comes back to the customer
- **Admin panel**: requests with search, status, notes and history, behind a login
- **Editable content**: texts, prices, questions and project photos are changed in the panel; the page, the
  price calculator and the bot follow at once
- **Ready for search engines**: the server writes every text into the HTML, with structured data, a sitemap
  and previews for shared links
- Works on phones, with the keyboard and with `prefers-reduced-motion`

## Run it

Needs [Node.js](https://nodejs.org) 22.12 or newer. No database to install: development uses
[PGlite](https://pglite.dev), PostgreSQL inside Node.js, and keeps its data in `.data/`.

```bash
npm install
npm run dev
```

The site opens on http://localhost:5173 and passes `/api` on to the server on port 3000.

| Command                | What it does                                               |
| ---------------------- | ---------------------------------------------------------- |
| `npm run dev`          | Site and API together, both reload on changes              |
| `npm test`             | API, bot and panel tests on a temporary database           |
| `npm run build`        | Builds the site into `dist/`                               |
| `npm start`            | Serves `dist/` and the API from one address, port 3000     |
| `npm run admin:create` | Makes an account for the panel (stop the dev server first) |
| `npm run db:leads`     | Prints the latest requests (stop the dev server first)     |
| `npm run db:generate`  | Writes a migration after a change in `server/db/schema.js` |
| `npm run lint`         | Checks the code with ESLint                                |
| `npm run format`       | Formats everything with Prettier                           |

### In production

The `Dockerfile` builds an image that serves the site and the API on port 3000, for any host that runs
containers. [docs/deploy.fa.md](docs/deploy.fa.md) explains it step by step, in Persian. For a free demo,
`render.yaml` describes the site for [Render](https://render.com), with the database on
[Neon](https://neon.com): see [docs/render.fa.md](docs/render.fa.md). GitHub Actions
starts the same image with a real PostgreSQL on every push (`.github/workflows/ci.yml`).

Without Docker: `npm run build`, then `npm start`. Both ways need these variables (see `.env.example`):

- `NODE_ENV=production`
- `DATABASE_URL`: address of a PostgreSQL database. Migrations are applied at start.
- `SITE_URL`: public address, for example `https://example.com`. Without it there is no canonical link,
  sitemap, structured data or preview picture.
- `TRUST_PROXY` (not needed on Vercel): addresses of the proxies in front of the server, for most hosts `loopback,uniquelocal`.
  Without it all visitors count as one, the rate limit blocks real customers, and the panel's cookie is
  not marked as HTTPS only.

- `SECRET_KEY`: 32 or more random characters. It locks the bot tokens entered in the panel; when it changes,
  they have to be entered again.

### The bots

One bot on Telegram and one on Bale can run at the same time. In the panel, open «ربات‌ها»:

1. Get a token from [@BotFather](https://t.me/BotFather) on Telegram or [@botfather](https://ble.ir/botfather)
   on Bale, with `/newbot`.
2. Paste it, with the password of the panel. The server checks it with the messenger and stores it locked.
3. Open the link that appears: whoever presses "start" there gets the requests and questions. The link works
   once, for 15 minutes.

The links to the bots are on the site while the bots answer; without any, the page shows the phone. The form
ends with a button for each bot. A messenger does not let a bot write first, so the customer has to press it.
The link holds a secret code that works once, within 7 days.

- Answers use the content of the panel; the keywords are in `server/bot/topics.js`. A question added in the
  panel is shown on the site, but the bot passes it on to the owner.
- The owner answers a customer by replying to the message the bot sent them, also when the customer is on the
  other messenger. The panel can write to the customer of a request too.
- Photos, voices and files reach the owner when both use the same messenger.
- In production with an `https` address (`SITE_URL`, or the one Vercel provides) the messengers bring each
  message to `POST /api/v1/bots/:platform/:key`, which also wakes a host that sleeps when idle. Everywhere
  else the bots fetch their messages, and then only one server may run per token.
- Use a second bot for development once the site is online: starting the same one on your computer takes the
  messages away from the site for a while.
- The host must be able to reach `api.telegram.org` and `tapi.bale.ai`.
- One bot can also be set with `BOT_TOKEN`, `BOT_PLATFORM` and `BOT_OWNER_ID` (send `/id` to the bot for the
  number). What is set in the panel wins.

### The admin panel

1. Stop the dev server and run `npm run admin:create`. It asks for a username and a password. Running it
   again with the same username sets a new password and signs that person out everywhere.
2. Start the site and open `/admin`, for example http://localhost:5173/admin.

Forgot the name or the password? Set `ADMIN_RECOVERY_KEY` (32 or more random characters) on the server, restart
it and use the link on the sign-in page. A key works once; remove it afterwards.

Customers who use the bot see the status of their request there.

- Several people can have an account, all with the same rights. Say `y` when the command asks whether the
  account is for someone else: the password is then temporary, and they choose their own at first sign-in.
- «حساب» in the panel changes the own password, signs out other devices and removes accounts. Changing the
  password and removing an account ask for the current password again. Accounts are only added on the server, so a stolen login cannot add one.
- Passwords need 12 characters, must not be easy to guess and are stored as scrypt hashes.
- A login lasts 7 days, or 2 days without use, in a cookie that scripts cannot read.
- Wrong passwords are limited per address (10 in 15 minutes) and per account (20 in 15 minutes).

## Change the content

Open `/admin` and choose «محتوای سایت». Each section can be set back to the text the site came with.

- Words in braces are filled in: `{ضمانت}`, `{ساخت}`, `{شهر}`, `{برند}`, `{قیمت اقتصادی}`, `{قیمت استاندارد}`,
  `{قیمت لوکس}`. Numbers can be shifted, for example `{ضمانت+2}`.
- Photos are made smaller, stored in the database as WebP and lose hidden data such as the place.
- Saved content is written into the HTML, so a visit needs no extra request.

The section «گوگل» sets the title and description of the search result and shows a preview.

These stay in the code:

| What                       | Where                        |
| -------------------------- | ---------------------------- |
| The texts it starts with   | `shared/content/defaults.js` |
| Door materials and colours | `src/data/materials.js`      |
| Parts of the 3D kitchen    | `src/data`                   |
| Headings of the sections   | `index.html`                 |
| Colours and font           | `src/styles/tokens.css`      |

## Structure

```text
index.html          Page markup
admin.html          Admin panel, filled by src/admin
public/assets/      Images, 3D models and baked light
src/
  main.js           Starts everything
  content.js        Content of the page: saved in the panel, otherwise the defaults
  config/           Model URLs
  data/             Materials and kitchen parts
  fonts/            Vazirmatn, cut down to Persian and basic Latin
  lib/              Small helpers: DOM, formatting, events, smooth scroll
  admin/            Admin panel: sign-in, requests, content editor
  sections/         One module per section of the page
  scenes/           three.js scenes: kitchen, cabinet, door
  ui/               Cursor, magnetic buttons, scroll reveals
  styles/           Design tokens, base styles and one file per section
server/
  index.js          Starts the server
  app.js            Plugins, security headers and routes
  db/               Tables, migrations and the connection
  bot/              Telegram and Bale assistants: manager -> webhook or polling -> conversation -> topics
  admin/            Login and the API of the panel
  content/          Saved texts and photos, and the page that holds them
  leads/            Requests: route -> validation -> service -> repository
  tests/            API and bot tests
shared/             Used by the browser and the server: content, phone rules, statuses, messages,
                    and page/, which writes the content into index.html
```

The page and the 3D scenes never import each other. They talk through the window events listed in
`src/lib/events.js`.

Each scene has two halves. `engine.js` draws with three.js and runs in a web worker
(`src/scenes/shared/worker.js`), so it may not touch the page. `index.js` is the page's side: buttons,
pointer and text. They send each other messages through `src/scenes/shared/run-scene.js`, which runs the
engine on the page itself where a browser cannot draw in a worker.

## API

`POST /api/v1/leads` stores a request for a visit.

```json
{
  "requestId": "0b8f6c0e-4f0e-4a57-9b57-0d5b3c1f2a10",
  "name": "سارا احمدی",
  "phone": "09121234567",
  "projectType": "آشپزخانه"
}
```

Optional: `area`, `preferredTime`, `message`, `estimate`. The answer is
`201 { "data": { "trackingCode": "BL-7K3M9Q", "createdAt": "...", "chats": [{ "platform", "label", "url" }] } }`; `chats` is
empty while no bot answers. Sending the same `requestId` again
returns the first answer with `200`. Errors look like
`{ "error": { "code", "message", "details": [{ "field", "message" }] } }`.

Against abuse: 20 requests per address in an hour, 3 per phone number a day (spam does not count), a hidden trap field
(marks the request as spam instead of dropping it), JSON only, 16 kB at most.

The panel uses `/api/v1/admin`, which needs its login cookie: `POST`, `GET` and `DELETE /session`; `PUT /password`; `DELETE /sessions/others`;
`POST` and `PUT /recovery` (no cookie, needs `ADMIN_RECOVERY_KEY`); `GET /accounts`; `POST /accounts/:id/removal`;
`GET /leads?status=&q=&page=`; `GET /leads/days`; `GET` and `PATCH /leads/:id`; `POST /leads/:id/notes`; `POST /leads/:id/messages`;
`GET /bots`; `PUT /bots/:platform`; `POST /bots/:platform/owner-link`, `/removal` and `/test`;
`DELETE /leads/:id/notes/:noteId`; `GET /content`; `PUT` and `DELETE /content/:section`; `POST /images`
(JPG, PNG or WebP, 10 MB at most). It allows 10 login attempts per address in 15 minutes.

`GET /api/health` checks the database connection.

## How the page stays fast

The light is baked in Blender Cycles, so nothing is lit in real time. Models are compressed with Draco,
lightmaps are AVIF with a WebP fallback, phones get smaller files, and the cabinet and door are only
downloaded when their section is near.

Before the 3D kitchen appears, `src/scenes/kitchen/warm-up.js` compiles the shaders and uploads the
textures, so the first seconds do not stutter.

- The 3D scenes never block the page, and draw only while something moves.
- The page opens on a picture of the kitchen (`public/assets/img/hero-first*`); the 3D version takes over
  when it is ready. After a change to the model, the light or the first camera, take these pictures again.
- The 3D kitchen starts with tiny lightmaps and without what closed doors hide (`Kitchen_Inside.gz.glb`).
  Both are completed once it is on screen. Phones move at a lower resolution than they rest at.
- `src/main.js` starts the page in small steps, and lays it out section by section.
- The two font files are requested first, so text is laid out once.

Lighthouse 12 on a development machine, production build, before and after this work: phone 34 → 85 (main
thread blocked for 11.3 s → 0.3 s), desktop 59 → 97. The score varies by a few points from run to run.

## Search engines

- `shared/page` fills `index.html` on the server; the same templates run in the browser when there is no server.
- The business data for Google (address, phone, hours, prices) is only published once the sample address
  **and** phone number have been replaced in the panel.
- The first photo of the gallery becomes the preview of shared links once it is an uploaded one.
- `/robots.txt` and `/sitemap.xml` come from `server/content/search.js`; the panel is `noindex`.
- After going online: add the site to [Search Console](https://search.google.com/search-console), send the
  sitemap, and check the page with the [Rich Results Test](https://search.google.com/test/rich-results).

## Built with

[three.js](https://threejs.org) · [GSAP](https://gsap.com) · [Lenis](https://lenis.darkroom.engineering) ·
[Vite](https://vite.dev) · [Vazirmatn](https://github.com/rastikerdar/vazirmatn) · Blender ·
[Fastify](https://fastify.dev) · [PostgreSQL](https://www.postgresql.org) · [Drizzle](https://orm.drizzle.team) · [Zod](https://zod.dev)

## About the kitchen model

I modelled the kitchen in Blender, using a photo of a real kitchen as the reference. The design of that kitchen
is not mine, and I could not find out whose it is. The photo is not part of this repository. If it is your
work, please open an issue and I will credit you or remove the model.

The model is here as a portfolio piece; it is not a project of a real cabinet maker.

## Not done yet

Hosting.
