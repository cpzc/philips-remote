<p align="center">
  <img src=".github/icon.png" width="128" height="128" alt="">
</p>

<h1 align="center">Philips Remote</h1>

<p align="center">
  An iPhone remote for Philips TVs running <a href="https://www.titanos.tv">Titan OS</a>.
</p>

<p align="center">
  <a href="#features">Features</a> ·
  <a href="#install-for-free">Install</a> ·
  <a href="#use">Use</a> ·
  <a href="#troubleshooting">Troubleshooting</a> ·
  <a href="#build-from-source">Build from source</a> ·
  <a href="../../issues">Report a bug</a>
</p>

<p align="center">
  <a href="../../releases/latest"><img src=".github/download.svg" width="220" height="52" alt="Download IPA"></a>
</p>

<p align="center">
  <a href="../../actions/workflows/build.yml"><img src="../../actions/workflows/build.yml/badge.svg" alt="build"></a>
  <a href="../../releases/latest"><img src="https://img.shields.io/badge/iOS-16.4%2B-black?logo=apple" alt="iOS 16.4+"></a>
  <a href="https://www.titanos.tv"><img src="https://img.shields.io/badge/TV-Titan%20OS-1E6EF4" alt="Titan OS"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green" alt="MIT license"></a>
</p>

<p align="center">
  <img src=".github/screenshots/remote.png" width="240" alt="Remote screen">
  &nbsp;&nbsp;
  <img src=".github/screenshots/keys.png" width="240" alt="Keys screen">
  &nbsp;&nbsp;
  <img src=".github/screenshots/tvs.png" width="240" alt="TVs screen">
</p>

## Features

- Remote with a swipe touchpad, OK, Back, Home, Options and the TV's settings menu
- Number, playback and colour keys, plus Source, Guide and Subtitles
- Opens any app in Titan OS's catalog, such as Disney+, Stremio, Netflix and YouTube, after a second pairing code (without it, Netflix, YouTube and Prime Video still open over [DIAL](https://en.wikipedia.org/wiki/Discovery_and_Launch))
- All Apps: recently opened apps, the TV's own categories, search and an A–Z index; pin any app to the Keys tab. The list is kept on the phone, so it opens at once
- HDMI 1–4 buttons that switch inputs through the TV's Sources menu
- Wake with iPhone also switches on the TV's own "Switch on with Wi-Fi" setting
- Type on the TV from the iPhone keyboard, including YouTube and Netflix search
- The iPhone's volume buttons change the TV volume
- Finds TVs on your Wi-Fi and pairs with the PIN shown on the TV

> [!NOTE]
> Built for [Titan OS](https://www.titanos.tv), the Linux-based platform on recent non-Android Philips TVs, and tested on a Philips 40PFS6000/12. The app talks to the TV over the Philips JointSpace API (v6) and Titan OS's own local connection (the one the Titan OS Mobile app uses), so other Titan OS models should work too, but each TV enables its own features and some buttons may do nothing on another model. Philips Android TVs are not supported.

## Install for free

The IPA on the [Releases](../../releases/latest) page is unsigned. iOS only installs signed apps, but you can sign it with your own Apple ID for free using [Sideloadly](https://sideloadly.io) or [AltStore](https://altstore.io).

> [!WARNING]
> With a free Apple ID, the app stops opening after 7 days and has to be signed again. A free Apple ID can also have only 3 sideloaded apps at a time.

Before you start, turn on [Developer Mode](https://developer.apple.com/documentation/xcode/enabling-developer-mode-on-a-device) on the iPhone (iOS 16 or later): Settings › Privacy & Security › Developer Mode. The iPhone restarts and asks you to confirm.

<details>
<summary><b>Sideloadly</b> (Windows or Mac, over USB)</summary>

1. On Windows, install [iTunes](https://www.apple.com/itunes/) and iCloud from Apple's website (not the Microsoft Store versions).
2. Download and open [Sideloadly](https://sideloadly.io).
3. Connect the iPhone with a cable and tap Trust on the iPhone if it asks.
4. Drag `PhilipsRemote-unsigned.ipa` into Sideloadly, enter your Apple ID and click Start.
5. On the iPhone, open Settings › General › VPN & Device Management, tap your Apple ID and tap Trust.

To renew it after 7 days, run Sideloadly again with the same IPA.

</details>

<details>
<summary><b>AltStore</b> (Windows or Mac, renews over Wi-Fi)</summary>

1. Install AltServer on your computer from [altstore.io](https://altstore.io). On Windows, install iTunes and iCloud from Apple's website first.
2. Connect the iPhone with a cable, then use AltServer to install AltStore on it with your Apple ID.
3. Trust your Apple ID on the iPhone under Settings › General › VPN & Device Management.
4. Open `PhilipsRemote-unsigned.ipa` on the iPhone (for example from Files) and share it to AltStore, or tap + in AltStore's My Apps tab and pick the IPA.

AltStore renews the app over Wi-Fi when AltServer is running on a computer on the same network.

</details>

## Use

1. Turn on the TV and connect the iPhone to the same Wi-Fi.
2. Open the app. It finds the TV on its own, or you can add it by IP address.
3. Pair: a PIN appears on the TV for 30 seconds. Type it in the app.

To switch the TV on from the iPhone, turn on "Switch on with Wi-Fi" in the TV's settings.

## Troubleshooting

<details>
<summary><b>The app doesn't find my TV</b></summary>

Check that the iPhone and the TV are on the same Wi-Fi network, and that the app is allowed to use the local network (Settings › Privacy & Security › Local Network). You can also tap + on the TVs screen and enter the TV's IP address, which the TV shows under its network settings.

</details>

<details>
<summary><b>The PIN expired before I could type it</b></summary>

The PIN is only valid for 30 seconds. Start pairing again and a new PIN appears on the TV.

</details>

<details>
<summary><b>A button does nothing</b></summary>

The TV accepts every key the app sends, even ones it doesn't support, so the app can't tell. Some keys only work on certain models or in certain apps. If a button never works on your TV, [open an issue](../../issues) with your TV's model number.

</details>

<details>
<summary><b>The app stopped opening after a week</b></summary>

Apps signed with a free Apple ID expire after 7 days. Sign and install the IPA again with Sideloadly, or let AltStore renew it.

</details>

## Build from source

Requires [Node.js](https://nodejs.org) 22.13 or newer. The app uses native modules, so it can't run in [Expo Go](https://expo.dev/go).

```sh
cd app
npm ci
npm run typecheck
npm run lint
```

The IPA is built by the [`ipa` workflow](.github/workflows/ipa.yml) in GitHub Actions on a macOS runner, so no Mac is needed. Start it from the [Actions tab](../../actions/workflows/ipa.yml).

| Path | What it is |
| --- | --- |
| `app/src/app/` | Screens (expo-router) |
| `app/src/tv/` | TV protocol: Digest auth, pairing, keys, DIAL, Titan OS apps and HDMI, app catalog, discovery, Wake-on-LAN |
| `app/src/ui/` | Shared UI components |
| `app/modules/tv-http/` | Native HTTPS client for the TV's self-signed certificate (private-LAN hosts only) |
| `app/modules/titan-mqtt/` | Native MQTT v5 over TLS client for Titan OS (trusts only the Titan OS root CA) |
| `app/modules/hardware-volume/` | Maps the iPhone volume buttons to TV volume |

---

<p align="center">
  Built with <a href="https://expo.dev">Expo</a> and <a href="https://reactnative.dev">React Native</a> · <a href="LICENSE">MIT license</a> · <a href="../../issues">Report a bug</a>
</p>

<p align="center">
  <sub>Not affiliated with Philips or TP Vision. Philips is a trademark of Koninklijke Philips N.V.</sub>
</p>
