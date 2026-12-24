# PCOS Tracker

A private period, ovulation, pain and PCOS symptom tracker. It is a web app she installs on her Android phone from Chrome. Everything is encrypted on the phone before it is saved or uploaded to Google Drive.

There is no server of your own to run. The app is a folder of static files. Google Cloud (Firebase Hosting) serves the files and Google Drive holds the encrypted data.

## What it does

- Period, flow heaviness, clots, colour, products used, "soaked through" and "felt faint" warnings, bleeding between periods
- Predicted next period as a range, estimated ovulation window, and confirmed ovulation from a positive LH test or temperature rise (mucus and other signs are kept as notes)
- Pain episodes (as many per day as needed): 0 to 10, side, area, what it feels like, what makes it worse, nausea and other extras, notes
- A prompt to consider urgent care for severe one-sided pain with nausea, or sudden sharp or twisting pain
- Her own list of symptoms, each rated 0 to 10 or yes or no. The list starts empty and is edited in Settings
- Pain by cycle day, from period start or from ovulation, for the last 3 or 6 cycles, with side, trigger and peak-day summaries
- Medication and supplement history, hospital and A&E visits with notes, diagnoses and tests, allergies, care team
- An emergency summary screen and a full printable report (30 days, 3 months or 12 months) that saves as a PDF
- Works with no signal. Entries queue on the phone and sync when she is back online
- 6-digit PIN with lockouts, optional fingerprint, view-only mode for the second phone

## What is new in version 2

- **Calendar like other period apps.** One long scroll of months with round days. Period days are solid red, the expected period is dotted red, the estimated fertile window is teal, the likely ovulation day is a dotted teal circle, and a confirmed ovulation day (from a positive LH test or a temperature rise) is a solid teal circle. Tap **Key** for the legend and **Today** to jump back.
- **Period in one go.** Tap the first day of a period and choose **Start period here**. The app fills in her usual number of days (from her last six periods, 5 if there is no history), heavy at the start and lighter towards the end. Days that have not happened yet are shown as plans. Tap any day in the block and choose **Period ended on this day** to shorten it, or tap the next day and choose **Period continued to this day** to lengthen it. On the last day the Today screen asks if the period has finished. Every day can still be changed or logged by hand.
- **Intercourse log,** marked protected or unprotected. It is not shown on the calendar. It stays out of the doctor report and the CSV unless it is switched on in Settings, under Doctor reports.
- Settings shows the version number at the bottom, so you can check which version a phone is running.

## Setup (about 30 minutes)

You need a Windows, Mac or Linux computer for this part, once.

### 1. Create the Google Cloud project

Sign in to <https://console.cloud.google.com> with the **shared** Google account.

1. Create a new project, for example `pcos-tracker`.
2. Go to **APIs and Services > Library**, search for **Google Drive API** and enable it.
3. Go to the **OAuth consent screen** (now called **Google Auth Platform**).
   - User type: **External**
   - App name: `PCOS Tracker`. Support email: the shared account.
   - Add the scope `https://www.googleapis.com/auth/drive`
   - Add **test users**: the shared account and both personal accounts
4. Leave it in **Testing** while you try it. If Google asks you to sign in again every week, switch the publishing status to **In production**. It stays private to you. Google will show an "unverified app" warning when you sign in, which is expected for your own app. Choose Advanced, then continue.

Google changes the names of these screens from time to time. If a label differs, look for the same step.

### 2. Create the sign-in client ID

1. **APIs and Services > Credentials > Create credentials > OAuth client ID**
2. Application type: **Web application**
3. Under **Authorised JavaScript origins**, add the address the app will be served from (step 3). You can add it after hosting, and also add `http://localhost:8080` if you want to test on the computer.
4. Copy the client ID, which ends in `.apps.googleusercontent.com`.
5. Open `config.js` in this folder and paste it between the quotes:

```js
export const CLIENT_ID = '1234-abcd.apps.googleusercontent.com';
```

The client ID is not a secret.

### 3. Host the app (Firebase Hosting, or GitHub Pages)

GitHub Pages also works and is simpler: create a public repository, upload the files in this folder to its top level (keep the `icons` folder as a folder), then Settings, Pages, deploy from the `main` branch. Add `https://YOURNAME.github.io` as an authorised JavaScript origin in step 2. The steps below are for Firebase.


Use a **separate** Google Cloud project for this app. If you already have another app on the same Google account, do not put this one in the same project. A separate project cannot affect the other app, and it is free.

**3a. Add Firebase to the project (in the browser).** Go to <https://console.firebase.google.com> signed in with the shared account. Choose **Add project**, then **select your existing Google Cloud project** (the one from step 1) from the list. Accept the defaults and turn Google Analytics off, since it is not needed. Note the **Project ID**. It is shown under the project name and is not always the same as the name.

**3b. Install Node.js.** Download the LTS version from <https://nodejs.org> and install it. Node has no window of its own. It only adds commands that you type into a terminal, so nothing visible happens when you open it. After installing, close any terminal that was already open.

**3c. Unzip the app and open a terminal inside its folder.** Unzip `PCOS-Tracker-app.zip` first. Open the `pcos-tracker` folder so you can see `index.html` in it.

- Windows: click the address bar at the top of the File Explorer window, type `cmd` and press Enter. A black Command Prompt window opens already inside that folder.
- Mac: right-click the folder and choose **New Terminal at Folder**. If that is missing, open Terminal, type `cd ` (with a space), drag the folder onto the window and press Enter.

Check Node works by typing this and pressing Enter. It should print a version number:

```
node --version
```

**3d. Install the Firebase tool and sign in.** Type each command and press Enter:

```
npm install -g firebase-tools
firebase login
```

`firebase login` opens a browser. Sign in with the shared Google account and choose Allow. If PowerShell says "running scripts is disabled", close it and use Command Prompt (`cmd`) as above. On a Mac, if the install says "permission denied", put `sudo ` in front of the command.

**3e. Deploy.** Replace `YOUR-PROJECT-ID` with the Project ID from 3a:

```
firebase deploy --only hosting --project YOUR-PROJECT-ID
```

There is no need to run `firebase init`. The folder already contains `firebase.json`. When it finishes it prints a **Hosting URL**, for example `https://pcos-tracker-12345.web.app`. If it says no hosting site exists, open Build, then Hosting in the Firebase console, choose **Get started**, and run the deploy again.

**3f. Tell the sign-in client about the address.** Go back to step 2.3 and add that exact address as an authorised JavaScript origin.

To update the app later, change the files and run the deploy command again.

Any HTTPS static host also works (Cloud Run with a small web server, Netlify, GitHub Pages). It must be HTTPS, because encryption and offline mode need it.

### 4. First use on her phone

1. Open the address in Chrome on her Android phone. Menu, then **Add to Home screen**.
2. Choose **Set up on her phone**.
3. Create a passphrase of at least 12 characters (four unrelated words works well). **Write down the recovery code** that appears and keep it somewhere safe. It is the only way back in if the passphrase is lost.
4. Choose a 6-digit PIN. Turn on the fingerprint if offered.
5. Sign in with Google (use the shared account). This creates a folder called **PCOS Tracker** in that account's Drive, containing one encrypted file.

### 5. Connect your phone (view only)

1. In Google Drive on the shared account, share the **PCOS Tracker** folder with your own Google account as **Editor**. Editor is needed so your phone can sync the changes you make after entering the PIN. The app keeps your phone view-only until you do.
2. Open the same address on your phone and choose **Connect a second phone**.
3. Sign in with your own Google account, enter the passphrase, and choose your own 6-digit PIN.

On your phone everything is visible. To change anything, tap **Unlock editing** and enter your PIN. Editing locks again after 5 minutes.

## Using it in an emergency

- **Reports tab** shows the emergency summary: allergies, current medication, recent pain, recent hospital visits and care team. It is saved on the phone and works with no signal. The "last updated" time is shown so staff can see how current it is.
- **Share** sends a plain-text summary through any app on the phone.
- **Print or PDF** opens the full report. Choose Print, then **Save as PDF**, then share the PDF.

## Security: what it does and does not protect

What is protected:

- The data is encrypted with AES-256-GCM before it is stored on the phone or uploaded. Google, and anyone who gets into the Drive account, sees only scrambled data.
- The encryption key is protected by the passphrase and, separately, by the recovery code. Neither is ever stored or sent anywhere.
- The PIN is stored only as a salted hash and gets longer lockouts after wrong attempts (1 minute, 5 minutes, 30 minutes, then 2 hours).
- Nothing is sent to analytics or third parties. The only outside services used are Google sign-in and Google Drive.

What to know:

- The PIN and fingerprint are a screen lock inside the app. The strong protection is the encrypted data plus the phone's own screen lock. Keep the Android screen lock on.
- Once the phone has been set up, the unlocked data key lives in the browser storage on that phone, so the app can open without the passphrase. Someone who takes the phone **and** can unlock Android itself could in theory reach it. Use a strong phone screen lock.
- A web app cannot hide itself from Android's recent-apps preview. The app locks after a minute away, but the preview image may show the last screen. A native app is needed to block that.
- To let your two Google accounts find the same file, the app asks Google for access to Drive. It only reads and writes its own files, because that is all the code does, but Google's permission screen describes it as full Drive access. Use the shared account for the project and folder, and review the code if you want certainty.
- If the passphrase **and** the recovery code are both lost, the data cannot be recovered. A weekly encrypted backup copy is saved to the same Drive folder, and Settings has CSV and backup-file downloads. The backup file is readable by anyone who has it.
- "Forgot PIN?" on the lock screen lets her set a new PIN with the passphrase or recovery code. Nothing is deleted.

## Limits to be aware of

- The predictions are simple estimates. With fewer than 3 logged cycles the app uses the typical range from Settings (28 to 35 days). After that it uses the shortest and longest of the last 6 cycles. A positive LH test or logged ovulation sign narrows the next-period estimate. These are not medical advice and they are not contraception.
- The pain prompts are reminders, not a diagnosis. In an emergency, do not wait for the app.
- When two phones edit the same entry while offline, the most recent edit wins. Separate entries never clash.
- Fertile window and ovulation days are estimates. With PCOS, ovulation can be late, irregular or absent, so they are not a safe way to avoid pregnancy. Only a positive LH test or a temperature rise confirms ovulation on the calendar.
- Both phones can see intercourse entries. The view-only phone can read everything, like all other entries.
- Not built yet: daily reminder notifications, importing history from Flow, a heat-map view, changing the passphrase.

## Files

| File | Purpose |
| --- | --- |
| `index.html`, `styles.css` | Page and look |
| `app.js` | Screens, buttons, setup and lock flow |
| `ui-core.js`, `ui-main.js`, `ui-forms.js`, `ui-misc.js` | Screen layouts |
| `logic.js` | Cycle prediction, pain statistics, merging, CSV |
| `vault.js` | Encryption, PIN hashing |
| `store.js`, `drive.js`, `auth.js` | Local storage, Google Drive sync, lock and fingerprint |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offline mode and the home-screen icon |
| `config.js` | Your Google client ID |
| `tests/` | Automated tests for the logic and encryption (`npm test`, needs Node 20+) |

## Trying it on a computer first

```
python3 -m http.server 8080
```

Open <http://localhost:8080>. Without a client ID it runs with data on that browser only.
