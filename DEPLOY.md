# Putting CarBank online

This guide puts the CarBank backend on the server that already runs
`livekit.feendesk.com` and `s3.feendesk.com`, then builds the app for a phone.

The address used throughout is `carbank-api.feendesk.com`. To use a different
one, change it in `backend/deploy/nginx-carbank-api.conf` and
`mobile/eas.json`, and in the commands below.

## Part 1: The backend

You need a login to the server that can use `sudo`.

### 1. Point the address at the server

Where the `feendesk.com` domain is managed, add a DNS record:

| Type | Name | Value |
|---|---|---|
| A | `carbank-api` | `149.102.155.247` (the server behind the call and storage addresses) |

If the domain is managed in Cloudflare, set the record to **DNS only** (grey cloud).

### 2. Install Docker, if it is missing

On the server, run `docker compose version`. If that prints a version, skip
this step. Otherwise follow <https://docs.docker.com/engine/install/ubuntu/>.

### 3. Copy the backend to the server

From the CarBank folder on your computer (Git Bash), replacing `USER`:

```bash
ssh USER@149.102.155.247 "mkdir -p ~/carbank"
tar -C backend --exclude=node_modules --exclude=dist --exclude=.env -czf - . | ssh USER@149.102.155.247 "tar -xzf - -C ~/carbank"
scp backend/.env USER@149.102.155.247:~/carbank/.env
```

`.env` holds the passwords and keys. Only copy it with `scp` as above; never
email it, paste it in a chat or commit it.

### 4. Start it

On the server:

```bash
cd ~/carbank
chmod 600 .env
sudo docker compose up -d --build
curl http://127.0.0.1:4100/health
```

The last command should print `{"status":"ok", ...}`. If not, run
`sudo docker compose logs --tail 50` to see why. If it says port 4100 is in use,
pick another number and change it in `docker-compose.yml` and
`deploy/nginx-carbank-api.conf`.

### 5. Make it public over https

```bash
sudo cp deploy/nginx-carbank-api.conf /etc/nginx/sites-available/carbank-api
sudo ln -s /etc/nginx/sites-available/carbank-api /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d carbank-api.feendesk.com
```

If `nginx -t` reports a problem, stop: the reload is skipped, so your other
sites keep running. If `certbot` is missing, install it with
`sudo apt install certbot python3-certbot-nginx`.

Open <https://carbank-api.feendesk.com/health> on your phone. Seeing
`"status":"ok"` means the backend is online.

### 6. Create your admin dashboard login

```bash
sudo docker compose exec api node dist/scripts/createOwner.js you@example.com "Your Name"
```

This prints a temporary password. Open
<https://carbank-api.feendesk.com/admin>, sign in with it, scan the code with an
authenticator app such as Google Authenticator, and choose your own password.
Add other staff from the dashboard. If you lose your phone, run the same command
again to get back in.

Keep `JWT_SECRET` in `.env` the same from then on. Changing it signs every app
user out, and every staff member would need a sign-in reset.

### Updating it later

If `backend/prisma/schema.prisma` changed, update the database first by running
`npx prisma db push` in `backend/` on your computer. If it warns about losing
data, stop and check before accepting. Then repeat the `tar` command in step 3,
and on the server:

```bash
cd ~/carbank && sudo docker compose up -d --build
```

## Part 2: The app on an Android phone

### 1. Accounts

1. Create a free account at <https://expo.dev>.
2. At <https://console.firebase.google.com>, create a project named CarBank and
   add an Android app with the package name `com.carbank.app`.
3. Download `google-services.json` and save it as `mobile/google-services.json`.
4. In `mobile/app.json`, add this line inside `"android"`, above `"package"`:

   ```json
   "googleServicesFile": "./google-services.json",
   ```

### 2. Connect the project to Expo

On your computer, in the `mobile` folder:

```bash
npx eas-cli@latest login
npx eas-cli@latest init
```

`init` adds a project ID to `app.json`. Call alerts do not work without it.

### 3. Let Expo send call alerts

1. In Firebase, go to **Project settings > Service accounts** and choose
   **Generate new private key**. Keep that file private and outside the CarBank
   folder.
2. Run `npx eas-cli@latest credentials`, choose **Android**, then the
   **preview** profile, then **Google Service Account**, and upload the file as
   the key for **Push Notifications (FCM V1)**.

### 4. Build and install

```bash
npx eas-cli@latest build --platform android --profile preview
```

When it finishes, open the link on the phone to install CarBank.

### 5. Test

Use two phones, or one phone and the web version.

- [ ] Sign in and see the cars
- [ ] Record and upload both videos for a car
- [ ] Make a video call, with picture and sound both ways
- [ ] Switch between the front and back camera
- [ ] With a car listed, allow call alerts when asked
- [ ] Close the app on the seller's phone, lock it, and call: it should ring
- [ ] Tap the alert and answer
- [ ] Hang up before it is answered: the alert should change to "Missed video call"

## Part 3: Google sign-in, Google Analytics and Microsoft Clarity

Each one stays off until its ID is filled in.

### Microsoft Clarity (phones)

The project ID is already in `mobile/eas.json`, so recording starts with the
next phone build. It does not run in Expo Go, on the website or during
`expo start`. Recording pauses on the sign-in, inbox, profile, payment and call
screens. The first recordings can take two hours to appear.

### Google Analytics (website)

1. At <https://analytics.google.com>, create a property named CarBank with a
   **Web** data stream, and copy its **Measurement ID** (`G-...`).
2. In that stream, open **Enhanced measurement > Page views > Advanced** and
   turn off **Page changes based on browser history events**. The app reports
   its own pages; leaving this on counts them twice and includes payment links.
3. Put the ID in `mobile/.env` as `EXPO_PUBLIC_GA_ID`, and restart the app.

### Google sign-in

1. At <https://console.cloud.google.com/auth/clients>, set up the consent screen
   if asked, then create a client of type **Web application**. Under
   **Authorized JavaScript origins** add `http://localhost`,
   `http://localhost:8081` and the website's address.
2. Put its client ID in `mobile/.env` as `EXPO_PUBLIC_GOOGLE_CLIENT_ID`, in
   `mobile/eas.json` next to the Clarity ID, and in `backend/.env` as
   `GOOGLE_CLIENT_ID`. Restart both.
3. For Android, create a second client of type **Android** with the package name
   `com.carbank.app` and the SHA-1 shown by `npx eas-cli@latest credentials`.
   Its ID is not needed anywhere. An app installed from Google Play is signed
   again by Google, so add another with the SHA-1 from the Play Console.
4. On the consent screen, choose **Publish app**, or only test users can sign in.

5. For iPhone, create a third client of type **iOS** with the bundle ID
   `com.carbank.app`. Put its ID in `mobile/eas.json` as
   `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` and in `backend/.env` as
   `GOOGLE_IOS_CLIENT_ID`. The iPhone app hides the Google button without it.

### Sign in with Apple (iPhone)

There is no ID to fill in, but iPhone builds need a paid Apple Developer
account. The first `eas build --platform ios` turns the feature on for
`com.carbank.app` when you sign in to that account. Android does not show this
button. Not yet tested on a real iPhone.

### Before publishing

- [ ] Publish a privacy policy that mentions Google Analytics and Clarity
- [ ] Declare both in the Play Store's **Data safety** form

## Before taking real money

- [ ] Replace the Paystack and Flutterwave **test** keys in the server's `.env`
      with live ones
- [ ] In the Paystack dashboard, set the webhook to
      `https://carbank-api.feendesk.com/api/billing/paystack-webhook`
- [ ] In the Flutterwave dashboard, set the webhook to
      `https://carbank-api.feendesk.com/api/billing/flutterwave-webhook` and
      choose a long random secret hash. Put the same value in `.env` as
      `FLW_WEBHOOK_SECRET`
- [ ] Restart with `sudo docker compose up -d --force-recreate`
- [ ] Make one small real payment with each provider and check the car goes live

## Security checklist

- [ ] Database: allow connections only from the backend server and your own
      computer, and require encryption
- [ ] Storage: give CarBank its own key that can only use its own bucket
- [ ] Remove any demo accounts created by the seed script
- [ ] Set up daily database backups
