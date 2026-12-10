# 🚀 Go RoBo — Google Play Store Publishing Guide

This repository is now fully configured and ready to be packaged as an official native Android app (`.aab` / `.apk`) for the **Google Play Store** using Google's official **Trusted Web Activity (TWA)** architecture.

---

## 📦 What Has Been Configured

1. **Web App Manifest (`public/manifest.json`)**:
   - App Name: `Go RoBo — Robotics & DIY Electronics`
   - Short Name: `Go RoBo`
   - Theme Color: `#059669` (Go RoBo Emerald)
   - Background Color: `#0A0D14` (Deep Dark Theme)
   - Display: `standalone` (removes browser URL bar)
   - App Shortcuts: Direct 1-tap shortcuts for **Projects Studio**, **Live Tracking**, and **Cart**.

2. **Android & Play Store Icons (`public/icons/`)**:
   - `icon-192x192.png`: Standard Android home screen icon.
   - `icon-512x512.png`: High-resolution device icon.
   - `maskable-icon-192x192.png`: Android Adaptive Icon (with safe-zone margins).
   - `maskable-icon-512x512.png`: High-res Android Adaptive Icon.
   - `playstore-icon-512x512.png`: Official Google Play Console Store Listing icon (512×512, 32-bit PNG).

3. **Digital Asset Links (`public/.well-known/assetlinks.json`)**:
   - Enables full-screen native execution without browser chrome.

4. **Bubblewrap TWA Manifest (`twa-manifest.json`)**:
   - Pre-configured package identifier: `com.gorobo.app`
   - Pre-configured splash screen, status bar, and navigation colors.

---

## 🛠️ Step 1: Generate the `.aab` (Android App Bundle)

You have two easy ways to generate the final Play Store package:

### Method A: 1-Click Online Build (Fastest — No Android Studio or Java Needed)

1. Deploy your latest website to your live domain (e.g. on Vercel: `https://your-domain.vercel.app` or `https://gorobo.in`).
2. Go to [PWABuilder.com](https://www.pwabuilder.com/).
3. Enter your website URL and click **Start**.
4. PWABuilder will automatically validate your manifest and score it 100%.
5. Click **Package for Stores** → **Android**.
6. Select **Generate Package**:
   - Package ID: `com.gorobo.app`
   - App Name: `Go RoBo`
   - Signing: Choose *“Generate a new signing key”* (download the key and save it securely).
7. Download the `.zip` file — inside is your signed **`app-release-bundle.aab`** ready for Google Play!

---

### Method B: Build Locally via Google Bubblewrap CLI

If you have Java JDK and Android SDK installed locally:

```bash
# 1. Install Bubblewrap CLI
npm install -g @bubblewrap/cli

# 2. Create (or copy) the signing keystore referenced by twa-manifest.json
#    Keep android.keystore and its passwords backed up securely outside git!
keytool -genkeypair -v -keystore ./android.keystore -alias gorobo \
  -keyalg RSA -keysize 2048 -validity 10000

# 3. Build the Android package from the pre-configured twa-manifest.json
bubblewrap build
```

This will produce `app-release-signed.aab` in your project folder.

---

## 🔑 Step 2: Link Domain Ownership (`assetlinks.json`)

Google Play requires your domain to verify that the app belongs to you:

1. When you generate your signing key (or when Google Play signs your app with *Play App Signing*), copy the **SHA-256 fingerprint** (looks like `14:6D:E9:...`).
2. Open [`public/.well-known/assetlinks.json`](file:///d:/GO-robo-services/GoRobo/public/.well-known/assetlinks.json).
3. Paste your SHA-256 fingerprint into `sha256_cert_fingerprints`:
   ```json
   [
     {
       "relation": ["delegate_permission/common.handle_all_urls"],
       "target": {
         "namespace": "android_app",
         "package_name": "com.gorobo.app",
         "sha256_cert_fingerprints": [
           "YOUR_ACTUAL_SHA256_FINGERPRINT_HERE"
         ]
       }
     }
   ]
   ```
4. Deploy to your server so that `https://your-domain.com/.well-known/assetlinks.json` is publicly reachable.

---

## 🏪 Step 3: Publish to Google Play Console

1. **Sign in to Google Play Console:**
   - Go to [play.google.com/console](https://play.google.com/console).
   - If you don't have an account, register for a Google Play Developer account ($25 USD one-time fee).

2. **Create New App:**
   - App name: **Go RoBo — Robotics & DIY Electronics**
   - Default language: **English (India)**
   - App or game: **App**
   - Free or paid: **Free**

3. **Store Listing Assets:**
   - **App icon:** Upload [`public/icons/playstore-icon-512x512.png`](file:///d:/GO-robo-services/GoRobo/public/icons/playstore-icon-512x512.png).
   - **Feature graphic:** 1024 × 500 px image highlighting Go RoBo's "Delivered in Minutes" electronics store.
   - **Screenshots:** Capture 2–4 phone screenshots from your browser (e.g. Home Storefront, Projects Studio BOM, Cart Checkout).
   - **Short description:**
     > *Robotics parts, microcontrollers, sensors, motors & drone DIY kits delivered in minutes.*
   - **Full description:**
     > *Go RoBo is India's premier robotics and DIY electronics component platform. Browse 6,900+ verified components including ESP32, Arduino, Raspberry Pi, BLDC motors, FPV drone frames, and sensor modules. Features interactive 3D Projects Studio with automated Bill of Materials (BOM), real-time live GPS order tracking, and express doorstep dispatch across Chennai and India.*

4. **App Content & Policies:**
   - Target audience: 13+ / All ages.
   - Content rating: Complete the quick questionnaire (General).
   - Privacy Policy URL: Provide your policy link.

5. **Upload the Bundle:**
   - Navigate to **Production** (or **Internal Testing** to test on your phone first).
   - Click **Create new release**.
   - Upload your **`app-release-bundle.aab`**.
   - Enter release notes: *“Initial launch of Go RoBo Robotics & DIY Electronics app.”*
   - Click **Review and rollout**.

Google typically approves new developer apps within **1 to 3 business days**, after which Go RoBo will be live for download worldwide on Google Play!

