# CareSetu

A runnable full-stack appointment platform for local evaluation. Use synthetic data only until the launch checklist is complete. No secrets are included.

## Start locally

Use Node.js 24 with npm, a running MongoDB 7+ instance and a modern browser. Extract the archive and open a terminal in the directory containing package.json.

1. Run `npm ci`. If bcrypt cannot load a native binary, enable its official install script and rebuild bcrypt for your platform.
2. Copy `.env.example` to `.env` (PowerShell `Copy-Item .env.example .env` or POSIX `cp .env.example .env`).
3. Run `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` twice. Put separate outputs into JWT_SECRET and ADMIN_PASSWORD. Choose ADMIN_EMAIL before startup. The initial admin is created only if that email is unused. Remove the bootstrap password after creation. Changing it in the environment will not change an existing account.
4. Start MongoDB on 127.0.0.1 port 27017 or set MONGO_URI to a dedicated database URI. Optional Docker example
   `docker run -d --name care-mongo -p 127.0.0.1:27017:27017 -v care-data:/data/db mongo:7`
5. Run `npm run build` then `npm start`. Visit http://localhost:3000. For hot reload run `npm run dev` in another terminal with the backend on 3000. Use the Vite URL. Rebuild to refresh the bundled app.
6. Set a monitored email in Dashboard → Website content. The default contact is intentionally invalid.

## Try the workflows

- DEMO=true seeds four fictional listings on the first start without doctors. Images are generated illustrations. Sample profiles have a separate Demo status, limited slots for the next week and no usable login. Use a fresh demo database to regenerate fixtures. Never enter real health information. Production disables fixtures and refuses databases containing demo users.
- Register a patient. Search by city or PIN, choose a doctor and request a slot. All appointment times use India Standard Time. Use My Appointments to reschedule, cancel or download a PDF. An appointment receipt does not establish payment.
- To test both sides, register a new doctor using sample JPEG/PNG and PDF files under 2.5 MB each. In another browser sign in as the bootstrap admin. Under Doctor verification, open the record, inspect the documents and set Under Review. Request missing documents in the note. The doctor can replace files under Profile. For a local simulation use an explicit simulated check note on an isolated test instance only. For real applications check the applicable medical or dental council, name, qualification, registration and standing independently. The NMC lookup is linked for manual checks. Record evidence, attest the match and choose Verified. No automated council API is connected. Doctors can then publish slots, accept or reject requests and complete past confirmed visits. Sensitive profile changes return the account to review. Suspension blocks dashboard actions and removes public listing. Review outstanding appointments manually after suspension.
- Online mode schedules a visit. The clinic must coordinate the meeting separately. No video consultation is hosted.
- Use the floating accessibility button or footer link. Select text first for speech. Voice support depends on the browser and operating system. Preferences are local to this browser.
- State and territory lists use india-states-districts 1.8.0. Districts are editable suggestions because the dataset may omit newer districts. City suggestions use existing listings. Other cities can be entered. PIN validation checks format only.

## Integrations

- Set SMTP_URL to an authenticated SMTP URI, FROM to a verified sender and OTP=true for registration email verification. Reset codes expire after 10 minutes. DEMO without SMTP prints codes to the local server console. SMS_URL accepts authenticated JSON POST requests with to (+91 number) and message. Set SMS_TOKEN for the Bearer header. Adapt this endpoint to your approved messaging provider. SMS is for alerts, OTP currently uses email. In-app notices work independently. The reminder sweep runs every minute for confirmed visits within 24 hours.
- Use Razorpay test credentials RAZOR_KEY and RAZOR_SECRET and enable automatic capture. Confirm an appointment before paying. Set RAZOR_WEBHOOK_SECRET to the webhook signing secret. Subscribe to payment.captured, refund.processed and refund.failed at https://YOUR-HOST/api/razorpay/webhook. Admins can request full refunds on cancelled paid appointments. Verify dashboard settlement, checkout CSP, retries and refund handling in staging. Never expose private keys in Vite variables.
- Run `npm test` against local MongoDB. The suite uses a randomly named database and drops that database. TEST_MONGO_BASE may be a disposable MongoDB server URI ending in a slash without query parameters. Never point tests at production. With a local demo running, set CHROME_PATH to a Chromium executable and run `npm run smoke` in an isolated Linux test container. It launches Chromium without sandboxing, writes temporary screenshots under /tmp and creates a test patient and booking.

## Source map

- main.jsx includes React Router navigation, role screens, shared form controls, search, accessibility and Axios calls. style.css and vite.config.js provide responsive Tailwind styling and bundling.
- models.js defines User (including protected uploads, slots and review history), Visit (partial unique slot index), Code (TTL) and Site.
- server.js serves the bundle and REST endpoints under /api. Writes require X-Care set to 1 and authenticated requests use HTTP-only cookies. Razorpay webhooks instead use the provider signature.
- GET session, doctors, accounts, visits, file/:id/:fid, receipt/:id. POST register, login, logout, code, reset, profile, review/:id, patient/:id, site, slots, visits, visits/:id, order/:id, paid/:id, refund/:id and razorpay/webhook. Registration and profile use multipart form data. Other client writes use JSON.

## Before any public launch

This build is not certified for production or legal compliance. Configure NODE_ENV=production, DEMO=false, OTP=true, HTTPS, secure secret storage, restricted MongoDB access, encryption, backups and monitoring. Configure proxy trust and shared rate limiting for your infrastructure. Obtain independent security and accessibility reviews. Add malware scanning and isolated document storage, immutable audit logs, admin MFA, durable delivery retries, account recovery safeguards and explicit retention/deletion workflows. Review slot removal and verification changes racing with bookings under load. Set policy for stale pending visits, suspension and refunds. Test provider outages and reconciliation. Validate district and postal data against current official sources. Localize receipts and test fonts for Indian scripts.

Have Indian counsel and clinical operations review the privacy and terms drafts, children's data and guardian authorization, consent records, grievance processes, incident response, telemedicine requirements and applicable data protection rules before accepting patients. Reference starting points include [MeitY](https://www.meity.gov.in/) and the [NMC medical register](https://nmc.org.in/information-desk/indian-medical-register). Do not treat a missing register entry as proof of invalid credentials.

## Netlify

Connect main with the repository root as base. netlify.toml builds dist, rewrites API requests to the Express function, handles React routes and schedules reminders every ten minutes. Missing MONGO_URI or JWT_SECRET enables a read-only setup screen. For full operation add these variables to the Functions runtime in Netlify and redeploy.

- MONGO_URI must point to a reachable, dedicated hosted database. Configure Atlas network access for your deployment. Do not use localhost or a seeded demo database.
- JWT_SECRET must be a fresh private random value at least 32 characters long. Never prefix secrets with VITE_.
- Set ADMIN_EMAIL and ADMIN_PASSWORD for the first deployment to create an administrator. Remove the bootstrap password after provisioning. Configure mail, OTP and payment keys separately. Use synthetic test data.
- Check /api/session for JSON without setup=true, /api/doctors for an array and /login for a working direct page load. Run node check-netlify.mjs locally with MongoDB running to check the handler.
- Function payload limits can block large combined document uploads. Use direct uploads to private object storage before rollout. Replace in-memory rate limits with shared storage across function instances.
