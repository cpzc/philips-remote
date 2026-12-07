# philips-remote app

The Expo / React Native app. See the [root README](../README.md) for what it does, how to build it and how to use it.

- `src/app/`: screens (expo-router)
- `src/tv/`: TV protocol (Digest auth, pairing, keys, DIAL, discovery, Wake-on-LAN)
- `src/ui/`: shared UI components
- `modules/tv-http`: native HTTPS client that accepts the TV's self-signed certificate on private-LAN hosts only
- `modules/hardware-volume`: maps the iPhone volume buttons to TV volume

```sh
npm ci
npm run typecheck
npm run lint
```
