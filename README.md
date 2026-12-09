<p align="center">
  <img src="./docs/HedonBanner.png" alt="Hedon" width="100%" />
</p>

<p align="center">
  <b>Connect Bluetooth sex toys to your VRChat avatar using VRChat's OSC.</b>
</p>

> **Hedon was called VibeCheck** until 0.9.0. Your settings move across by
> themselves the first time Hedon starts. Avatars that use the app's own
> parameters (`/avatar/parameters/vibecheck/...`) need them renamed to
> `/avatar/parameters/hedon/...`.

<p align="center">
  <a href="https://github.com/SutekhVRC/Hedon/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/SutekhVRC/Hedon?style=for-the-badge&color=pink&label=release" /></a>
  <a href="https://github.com/SutekhVRC/Hedon/releases/latest"><img alt="Total downloads" src="https://img.shields.io/github/downloads/SutekhVRC/Hedon/total?style=for-the-badge&color=pink" /></a>
  <a href="./LICENSE"><img alt="License" src="https://img.shields.io/github/license/SutekhVRC/Hedon?style=for-the-badge&color=pink" /></a>
</p>

<p align="center">
  <a href="https://github.com/SutekhVRC/Hedon/releases/latest"><b>Download</b></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/SutekhVRC/Hedon/wiki"><b>Wiki</b></a>
  &nbsp;·&nbsp;
  <a href="https://discord.gg/C8ACSGSyfq"><b>Discord</b></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/SutekhVRC/Hedon/issues"><b>Report a bug</b></a>
</p>

<p align="center">
  <img src="./docs/images/app-0.8.20.gif" alt="Turning Hedon on, finding a toy, setting up its input, and changing the theme" width="820" />
</p>

<p align="center">
  <b>Avatar gets touched</b> &nbsp;→&nbsp; <b>VRChat sends it over OSC</b> &nbsp;→&nbsp; <b>Hedon</b> &nbsp;→&nbsp; <b>your toy reacts</b>
</p>

---

## Why Hedon

- **Nothing in between, so lower latency.** [Buttplug.io](https://buttplug.io/) is built in: Hedon talks to your toys over Bluetooth itself, so every command goes straight to the toy instead of through another app, and there's nothing extra to start. Works with [hundreds of toys](https://iostindex.com/?filter0ButtplugSupport=4).
- **Intiface Central works too.** Prefer it, or no Bluetooth on your PC? Connect through [Intiface Central](https://github.com/SutekhVRC/Hedon/wiki/Intiface-Central) on your computer or phone instead.
- **SPS and TPS built in.** SPS 3, older SPS (even mixed) and TPS, with depth, touch and frot. Or drive toys from any avatar parameter you like.
- **Easy to set up.** It finds VRChat by itself (alongside your other OSC apps), a checklist walks you through your first toy, and it suggests your avatar's own parameters as you type, warning you if one doesn't exist. A Test button and live diagnostics show what's happening without guesswork.
- **Safe by design.** A panic stop that is always one press away (button, **Ctrl + Alt + P**, tray or avatar menu) and a master intensity for every toy.
- **Windows and Linux,** with in-app updates on both.

## Getting started

1. **Get a toy** that [Buttplug.io supports](https://iostindex.com/?filter0ButtplugSupport=4) and [connect it](https://github.com/SutekhVRC/Hedon/wiki/Connecting-Toys).
2. **Install Hedon** from the [latest release](https://github.com/SutekhVRC/Hedon/releases/latest): the installer on Windows, or the AppImage, `.deb` or `.rpm` on Linux.
3. **Set up your avatar** with SPS, TPS or your own contacts: [Avatar Setup](https://github.com/SutekhVRC/Hedon/wiki/Avatar-Setup).
4. **Turn Hedon on and look for toys.** The [App Setup](https://github.com/SutekhVRC/Hedon/wiki/Hedon-App-Setup) guide walks you through the rest.

## Features

<p align="center">
  <img src="./docs/images/app-0.8.20.png" alt="A connected toy's settings in Hedon" width="720" />
</p>

- **Per-motor tuning:** output range, idle speed, flip input, and Smooth, Rate and Constant modes. Rate follows how fast you stroke.
- **Input filters** choose which sockets or plugs drive each toy.
- **In-game control** with the [OSC API](https://github.com/SutekhVRC/Hedon/wiki/Advanced-Features): turn Hedon on or off, panic stop, and switch toys by anatomy from your avatar menu.
- **Battery levels** sent back to VRChat for your avatar to show.
- **Live diagnostics:** see every parameter VRChat sends and what each toy makes of it, without a separate OSC tool.
- **Themes,** a tray menu with live status, scanning again when a toy drops, and desktop notifications.

<p align="center">
  <img src="./docs/images/themes-0.8.20.png" alt="Hedon's themes" width="520" />
</p>

## Documentation

All guides live on the [wiki](https://github.com/SutekhVRC/Hedon/wiki):

| Guide | What it covers |
|---|---|
| [App Setup](https://github.com/SutekhVRC/Hedon/wiki/Hedon-App-Setup) | A tour of the app and first-time setup |
| [Connecting Toys](https://github.com/SutekhVRC/Hedon/wiki/Connecting-Toys) | Bluetooth requirements, finding toys and common Bluetooth issues |
| [Intiface Central](https://github.com/SutekhVRC/Hedon/wiki/Intiface-Central) | Using Intiface Central (desktop or phone) instead of this computer's Bluetooth |
| [Avatar Setup](https://github.com/SutekhVRC/Hedon/wiki/Avatar-Setup) | OSC, custom setups, SPS and TPS |
| [Toy Options](https://github.com/SutekhVRC/Hedon/wiki/Toy-Options-List) | Every per-toy and per-motor setting |
| [Settings](https://github.com/SutekhVRC/Hedon/wiki/Hedon-Settings) | Every app setting |
| [OSC API](https://github.com/SutekhVRC/Hedon/wiki/Advanced-Features) | Parameters to control Hedon from inside VRChat |
| [Panic Stop](https://github.com/SutekhVRC/Hedon/wiki/Panic-Stop) | Stopping every toy at once |
| [Themes](https://github.com/SutekhVRC/Hedon/wiki/Themes) | The app's themes |
| [Diagnostics](https://github.com/SutekhVRC/Hedon/wiki/Diagnostics) | Checking what VRChat sends and what your toys make of it |
| [FAQ](https://github.com/SutekhVRC/Hedon/wiki/FAQ) | App, connection and avatar configuration issues |

## Community

<p align="center">
  <a href="https://discord.gg/C8ACSGSyfq">
    <img alt="Join the Hedon Discord" src="https://img.shields.io/badge/Discord-Join%20the%20community-5865F2?style=for-the-badge&logo=discord&logoColor=white" height="40" />
  </a>
  &nbsp;
  <a href="https://vrc.group/VIBE.9503">
    <img alt="Hedon VRChat group" src="https://img.shields.io/badge/VRChat-Hedon%20group-1C1C1C?style=for-the-badge&logo=vrchat&logoColor=white" height="40" />
  </a>
</p>

<p align="center">
  Get help, share avatar setups, suggest features and hang out.
</p>

Found a bug or have an idea? [Open an issue](https://github.com/SutekhVRC/Hedon/issues) or tell us on [Discord](https://discord.gg/C8ACSGSyfq).

## Contributing

Hedon is a [Tauri](https://tauri.app/) app with a Rust backend and a React frontend. [CONTRIBUTING.md](./CONTRIBUTING.md) covers building from source, the code layout and testing without VRChat.

## License

Hedon is licensed under the [Apache License 2.0](./LICENSE).
