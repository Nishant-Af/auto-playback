<div align="center">

<img src="icons/autoplay-128.png" alt="Auto Playback logo" width="110" height="110">

# Auto Playback

**Pause a YouTube video when you leave. Continue it when you come back.**

Auto Playback is a Chrome extension for YouTube. When you switch away from a video, it pauses eligible playback. When you return, it continues only if Auto Playback paused that video.

![Release](https://img.shields.io/badge/release-v1.0.0-7c3aed?style=flat-square)
[![License](https://img.shields.io/badge/license-MIT-ff5a36?style=flat-square)](LICENSE)
[![Manifest](https://img.shields.io/badge/manifest-v3-22c55e?style=flat-square)](manifest.json)
[![JavaScript](https://img.shields.io/badge/vanilla-JavaScript-f7df1e?style=flat-square)](content.js)
[![Privacy](https://img.shields.io/badge/data-100%25_local-3b82f6?style=flat-square)](#privacy)

[Folder structure](#folder-structure) · [Installation and setup](#installation-and-setup) · [Key features](#key-features) · [Use Auto Playback](#use-auto-playback) · [Permissions and limits](#permissions-and-limits) · [Privacy](#privacy) · [License](#license)

</div>

---

## Folder structure

```text
Youtube Playback/             # Main project folder
├── icons/                    # Icons used by the extension
│   ├── autoplay.svg          # Original icon artwork
│   ├── autoplay-16.png       # Small Chrome icon
│   ├── autoplay-32.png       # Popup and toolbar icon
│   ├── autoplay-48.png       # Extension icon
│   └── autoplay-128.png      # Large extension icon
├── content.js                # Pauses and resumes YouTube videos
├── player-bridge.js          # Gets video details from YouTube
├── popup.css                 # Styles the extension popup
├── popup.html                # Popup layout
├── popup.js                  # Handles popup buttons and settings
├── manifest.json             # Tells Chrome how to load the extension
├── README.md                 # Project information and setup steps
└── LICENSE                   # Project usage terms
```

<div align="center">
  <img src="icons/screenshot-1280x800.png" alt="Auto Playback screenshot" width="800">
</div>

## Key features

| Done | Feature | What it does |
|:---:|---|---|
| ✅ | Pause when you leave | Pauses an eligible video when you switch tabs or apps. |
| ✅ | Resume when you return | Resumes only a video that Auto Playback paused. |
| ✅ | Respect your pause | Does not resume a video that you paused yourself. |
| ✅ | Leave music playing | Skips videos marked as Music and channels ending in “- Topic”. |
| ✅ | Picture-in-Picture support | Leaves videos playing in Picture-in-Picture mode. |
| ✅ | Choose channels | Lets you mark a channel to keep its videos playing in the background. You can remove this choice later. |
| ✅ | Simple on/off switch | Turn automatic pausing and resuming on or off from the extension popup. |
| ✅ | Keep settings on your device | Saves your switch setting and chosen channels in Chrome. |

## Installation and setup

1. Clone the repository and move into its folder. Replace the placeholders with the repository URL and folder name:

   ```sh
   git clone https://github.com/Nishant-Af/auto-playback.git
   cd auto-playback
   ```

   📦 **Don't want to use Git?** [⬇️ Click here to download Auto Playback v1.0.0](https://github.com/Nishant-Af/auto-playback/releases/download/v1.0.0/auto-playback-store-1.0.0.zip)

   🗂️ Unzip the downloaded file, then follow the steps below and choose the unzipped folder.

2. Open Chrome and enter `chrome://extensions` in the address bar.
3. Turn on **Developer mode** using the switch near the top-right of the page.
4. Select **Load unpacked**.
5. Choose the project folder that contains `manifest.json`, then select **Open**.
6. If YouTube was already open, refresh its tabs.
7. To make Auto Playback easy to reach, open Chrome’s Extensions menu and pin it.

Auto Playback requires Chrome 111 or newer.

## Use Auto Playback

- Play a YouTube video, then switch to another tab or app. Eligible videos pause.
- Return to the video. It resumes if Auto Playback paused it.
- Select the Auto Playback icon to turn the feature off or on.
- To keep a channel playing, open one of its videos and select **Always play this channel** in the popup.
- To undo that choice, select **Remove this channel**.

<!-- ## Test results

The following checks were reported as passed in real Chrome:

| Check | Result |
|---|---|
| Switching tabs pauses the video; returning resumes it | ✅ Passed |
| Switching to another app with Alt+Tab pauses the video; returning resumes it | ✅ Passed |
| Minimizing Chrome pauses the video | ✅ Passed |
| A video paused manually stays paused | ✅ Passed |
| Music keeps playing when you leave | ✅ Passed |
| A saved channel is remembered after restarting Chrome | ✅ Passed |
| YouTube Shorts pause and resume | ✅ Passed |
| Picture-in-Picture keeps playing | ✅ Passed |
| `- Topic` channel detection, saved-channel removal, SPA navigation, multiple tabs, live streams, ads, miniplayer, settings changes, and error handling | Not tested |

All other scenarios are not tested. -->

## Permissions and limits

Auto Playback needs permission to:

- **Save settings in Chrome:** remembers whether the extension is on and which channels you chose.
- **Work on YouTube:** detects when you leave a video and controls its playback.

It works on `www.youtube.com`; it does not work on `music.youtube.com`.

Some things depend on Chrome and YouTube:

- Switching tabs and apps may behave differently on different computers.
- YouTube may change how video information is shared, so music detection may not work for every video.
- Chrome may sometimes prevent a video from resuming automatically.
- YouTube ads, live streams, and other player features may not behave the same as regular videos.

## Privacy

Auto Playback saves only its on/off setting and the channel names and IDs you choose to save. This information stays in Chrome on your device. The extension does not collect viewing history or send information to a server.

## License

This project is available under the MIT license. See [LICENSE](LICENSE).