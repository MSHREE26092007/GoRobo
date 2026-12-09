import fs from "fs";
import path from "path";
import sharp from "sharp";

const ROOT = "android";
const APP = path.join(ROOT, "app");
const RES = path.join(APP, "src", "main", "res");
const ICON_SRC = "public/icons/icon-512x512.png";

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

async function createAndroidProject() {
  console.log("🚀 Creating Native Android Studio / Gradle Project for Go RoBo...");

  // 1. Root structure
  ensureDir(ROOT);
  ensureDir(APP);
  ensureDir(path.join(APP, "src", "main", "res"));
  ensureDir(path.join(APP, "src", "main", "res", "values"));

  // 2. root settings.gradle
  fs.writeFileSync(
    path.join(ROOT, "settings.gradle"),
    `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "GoRoBo"
include ':app'
`
  );

  // 3. root build.gradle
  fs.writeFileSync(
    path.join(ROOT, "build.gradle"),
    `plugins {
    id 'com.android.application' version '8.2.2' apply false
}
`
  );

  // 4. gradle.properties
  fs.writeFileSync(
    path.join(ROOT, "gradle.properties"),
    `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
android.nonTransitiveRClass=true
`
  );

  // 5. app/build.gradle
  fs.writeFileSync(
    path.join(APP, "build.gradle"),
    `plugins {
    id 'com.android.application'
}

android {
    namespace 'com.gorobo.app'
    compileSdk 34

    defaultConfig {
        applicationId "com.gorobo.app"
        minSdk 21
        targetSdk 34
        versionCode 1
        versionName "1.0.0"

        testInstrumentationRunner "androidx.test.runner.AndroidJUnitRunner"
        
        manifestPlaceholders = [
            hostName: "gorobo.in",
            defaultUrl: "https://gorobo.in",
            launcherName: "Go RoBo",
            assetStatements: '[{"relation": ["delegate_permission/common.handle_all_urls"], "target": {"namespace": "android_app", "package_name": "com.gorobo.app", "sha256_cert_fingerprints": ["00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00"]}}]'
        ]
    }

    buildTypes {
        release {
            minifyEnabled true
            shrinkResources true
            proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'
        }
    }
    compileOptions {
        sourceCompatibility JavaVersion.VERSION_17
        targetCompatibility JavaVersion.VERSION_17
    }
}

dependencies {
    implementation 'androidx.browser:browser:1.8.0'
    implementation 'com.google.android.material:material:1.11.0'
    implementation 'com.google.androidbrowserhelper:androidbrowserhelper:2.5.0'
}
`
  );

  // 6. AndroidManifest.xml
  fs.writeFileSync(
    path.join(APP, "src", "main", "AndroidManifest.xml"),
    `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="com.gorobo.app">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />

    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:label="@string/app_name"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:supportsRtl="true"
        android:theme="@style/Theme.GoRoBo">

        <meta-data
            android:name="asset_statements"
            android:value="\${assetStatements}" />

        <activity
            android:name="com.google.androidbrowserhelper.trusted.LauncherActivity"
            android:exported="true"
            android:label="@string/app_name"
            android:theme="@style/Theme.GoRoBo">

            <meta-data
                android:name="android.support.customtabs.trusted.DEFAULT_URL"
                android:value="\${defaultUrl}" />

            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>

            <intent-filter android:autoVerify="true">
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data
                    android:scheme="https"
                    android:host="\${hostName}" />
            </intent-filter>
        </activity>

    </application>
</manifest>
`
  );

  // 7. strings.xml
  fs.writeFileSync(
    path.join(RES, "values", "strings.xml"),
    `<resources>
    <string name="app_name">Go RoBo</string>
</resources>
`
  );

  // 8. colors.xml
  fs.writeFileSync(
    path.join(RES, "values", "colors.xml"),
    `<resources>
    <color name="colorPrimary">#059669</color>
    <color name="colorPrimaryDark">#047857</color>
    <color name="colorAccent">#10B981</color>
    <color name="backgroundColor">#0A0D14</color>
</resources>
`
  );

  // 9. styles.xml
  fs.writeFileSync(
    path.join(RES, "values", "styles.xml"),
    `<resources>
    <style name="Theme.GoRoBo" parent="Theme.MaterialComponents.DayNight.NoActionBar">
        <item name="colorPrimary">@color/colorPrimary</item>
        <item name="colorPrimaryDark">@color/colorPrimaryDark</item>
        <item name="colorAccent">@color/colorAccent</item>
        <item name="android:statusBarColor">@color/backgroundColor</item>
        <item name="android:navigationBarColor">@color/backgroundColor</item>
        <item name="android:windowBackground">@color/backgroundColor</item>
    </style>
</resources>
`
  );

  // 10. Generate Android Mipmap Icons (hdpi, mdpi, xhdpi, xxhdpi, xxxhdpi)
  const ICON_SIZES = [
    { dir: "mipmap-mdpi", size: 48 },
    { dir: "mipmap-hdpi", size: 72 },
    { dir: "mipmap-xhdpi", size: 96 },
    { dir: "mipmap-xxhdpi", size: 144 },
    { dir: "mipmap-xxxhdpi", size: 192 },
  ];

  for (const item of ICON_SIZES) {
    const targetDir = path.join(RES, item.dir);
    ensureDir(targetDir);

    // Square Launcher icon
    await sharp(ICON_SRC)
      .resize(item.size, item.size, { fit: "contain", background: { r: 10, g: 13, b: 20, alpha: 1 } })
      .png()
      .toFile(path.join(targetDir, "ic_launcher.png"));

    // Round Launcher icon
    const radius = Math.floor(item.size / 2);
    const circleSvg = Buffer.from(
      `<svg width="${item.size}" height="${item.size}"><circle cx="${radius}" cy="${radius}" r="${radius}" fill="#0A0D14"/></svg>`
    );
    const innerSize = Math.floor(item.size * 0.8);
    const resizedInner = await sharp(ICON_SRC).resize(innerSize, innerSize, { fit: "contain" }).toBuffer();

    await sharp(circleSvg)
      .composite([{ input: resizedInner, gravity: "center" }])
      .png()
      .toFile(path.join(targetDir, "ic_launcher_round.png"));
  }

  console.log("✅ Native Android Studio Project generated at: /android");
}

createAndroidProject().catch(console.error);

