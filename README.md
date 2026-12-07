<p align="center">
  <img src=".github/icon.png" width="128" height="128" alt="">
</p>

# philips-remote

iPhone remote for Philips TVs running Titan OS, built with Expo and React Native.

Titan OS is the Linux-based smart TV platform on recent non-Android Philips sets. These TVs report `os_type: "Linux"` and take control commands over the Philips JointSpace API (v6), which is what this app uses. Philips Android TVs are not the target: their behavior differs, for example in which requests need pairing.

The app pairs with the TV over HTTPS (port 1926, HTTP Digest auth), then sends remote keys, swipe-touchpad navigation and typed text, and opens streaming apps over DIAL. The iPhone's volume buttons control the TV volume. It was built and tested on a Philips 40PFS6000/12 (Titan OS, JointSpace API 6.1). Other Titan OS models should work the same way if they report the same API, but each TV enables its own set of features, so some buttons may do nothing on another model.

## Download

The [Releases](../../releases) page has an unsigned IPA, `PhilipsRemote-unsigned.ipa`. It is a Release build with the JavaScript bundled in, so it runs on its own without a computer or dev server. iOS only installs signed apps, so sign it first with a sideloading tool or signing service, using a certificate and provisioning profile that cover your iPhone.

## Repository layout

| Path | What it is |
| --- | --- |
| `app/src/app/` | Screens (expo-router) |
| `app/src/tv/` | TV protocol: Digest auth, pairing, keys, DIAL, discovery, Wake-on-LAN |
| `app/src/ui/` | Shared UI components |
| `app/modules/tv-http/` | Native HTTPS client that accepts the TV's self-signed certificate, on private-LAN hosts only |
| `app/modules/hardware-volume/` | Maps the iPhone volume buttons to TV volume |
| `.github/workflows/` | `build.yml` checks types and lint on every push; `ipa.yml` builds the IPA |

## Requirements

- Node.js 22.13 or newer, npm
- GitHub Actions to build the IPA (no Mac needed)
- An iPhone on the same LAN as the TV
- On the TV: to wake it over the network, turn on "Switch on with Wi-Fi"

## Build

The app uses native modules, so it can't run in Expo Go. Check the code first:

```sh
cd app
npm ci
npm run typecheck
npm run lint
```

### Unsigned IPA

The `ipa` workflow builds `PhilipsRemote-unsigned.ipa` on a macOS runner: it runs `expo prebuild`, builds the Release app with `xcodebuild` and code signing turned off, and zips it into an IPA. Start it from the Actions tab, or from the command line:

```sh
gh workflow run ipa.yml
```

The IPA is attached to the run as an artifact. To also publish it on a GitHub Release, give a tag:

```sh
gh workflow run ipa.yml -f tag=v1.1.0
```

### Signed IPA on EAS

To build an IPA that is already signed, put an ad hoc certificate and provisioning profile in `app/credentials/ios/` and create `app/credentials.json` from `app/credentials.json.example` with the certificate's password. These files stay out of git. The profile's bundle ID must match `ios.bundleIdentifier` in `app/app.json`, and the iPhone must be listed in the profile. Then build on EAS:

```sh
cd app
eas build -p ios --profile standalone
```

EAS gives a download link for the `.ipa` and an install page to open on the iPhone.

## Use

1. Open the app. It finds Philips TVs on the LAN over Bonjour (`_philipstv_s_rpc._tcp`), or you can add one by IP.
2. Pair: a PIN appears on the TV for 30 seconds; type it in the app.
3. Use the Remote, Keys and Type screens. The app keeps the pairing keys in the iOS keychain.

## License

MIT, see [LICENSE](LICENSE).
