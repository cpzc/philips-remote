<p align="center">
  <img src=".github/icon.png" width="128" height="128" alt="">
</p>

<h1 align="center">Philips Remote</h1>

<p align="center">
  An iPhone remote for Philips TVs running Titan OS.
</p>

<p align="center">
  <a href="../../releases/latest"><img src="https://img.shields.io/badge/Download-IPA-1E6EF4?style=for-the-badge&logo=apple&logoColor=white" alt="Download IPA"></a>
</p>

<p align="center">
  <a href="../../actions/workflows/build.yml"><img src="../../actions/workflows/build.yml/badge.svg" alt="build"></a>
  <img src="https://img.shields.io/badge/iOS-16.4%2B-black?logo=apple" alt="iOS 16.4+">
  <img src="https://img.shields.io/badge/TV-Titan%20OS-1E6EF4" alt="Titan OS">
  <img src="https://img.shields.io/badge/license-MIT-green" alt="MIT license">
</p>

<p align="center">
  <img src=".github/screenshots/remote.png" width="260" alt="Remote screen">
  &nbsp;&nbsp;
  <img src=".github/screenshots/keys.png" width="260" alt="Keys screen">
</p>

## Features

- Remote with a swipe touchpad, OK, Back, Home, Options and the TV's settings menu
- Number, playback and colour keys, plus Source, Guide and Subtitles
- Opens Netflix, YouTube and Prime Video on the TV
- Type on the TV from the iPhone keyboard
- The iPhone's volume buttons change the TV volume
- Finds TVs on your Wi-Fi and pairs with the PIN shown on the TV

> [!NOTE]
> Built for Titan OS, the Linux-based platform on recent non-Android Philips TVs, and tested on a Philips 40PFS6000/12. The app talks to the TV over the Philips JointSpace API (v6), so other Titan OS models should work too, but each TV enables its own features and some buttons may do nothing on another model. Philips Android TVs are not supported.

## Install for free

The IPA on the [Releases](../../releases/latest) page is unsigned. iOS only installs signed apps, but you can sign it with your own Apple ID for free using Sideloadly or AltStore.

> [!WARNING]
> With a free Apple ID, the app stops opening after 7 days and has to be signed again. A free Apple ID can also have only 3 sideloaded apps at a time.

Before you start, turn on Developer Mode on the iPhone (iOS 16 or later): Settings › Privacy & Security › Developer Mode. The iPhone restarts and asks you to confirm.

<details>
<summary><b>Sideloadly</b> (Windows or Mac, over USB)</summary>

1. On Windows, install iTunes and iCloud from Apple's website (not the Microsoft Store versions).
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

<details>
<summary><b>Build from source</b></summary>

Requires Node.js 22.13 or newer. The app uses native modules, so it can't run in Expo Go.

```sh
cd app
npm ci
npm run typecheck
npm run lint
```

The IPA is built by the `ipa` workflow in GitHub Actions on a macOS runner, so no Mac is needed. Start it from the Actions tab.

| Path | What it is |
| --- | --- |
| `app/src/app/` | Screens (expo-router) |
| `app/src/tv/` | TV protocol: Digest auth, pairing, keys, DIAL, discovery, Wake-on-LAN |
| `app/src/ui/` | Shared UI components |
| `app/modules/tv-http/` | Native HTTPS client for the TV's self-signed certificate (private-LAN hosts only) |
| `app/modules/hardware-volume/` | Maps the iPhone volume buttons to TV volume |

</details>

---

<p align="center">
  Built with <a href="https://expo.dev">Expo</a> and <a href="https://reactnative.dev">React Native</a> · <a href="LICENSE">MIT license</a>
</p>
