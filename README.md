<p align="center">
  <img src="public/icons/icon-128.png" alt="HellaFast Icon">
</p>

<h1 align="center">HellaFast</h1>

[![GitHub release](https://img.shields.io/github/v/release/infpdev/hellafast?style=for-the-badge)](https://github.com/infpdev/HellaFast/releases)
[![GitHub downloads](https://img.shields.io/github/downloads/infpdev/hellafast/total?style=for-the-badge)](https://github.com/infpdev/HellaFast/releases)

## Why HellaFast?

Downloading a FitGirl Repack is less of a download and more of a pilgrimage. You click a link, the host asks you to click another link, that link leads to a page that wants you to click a button that reveals a button that kicks off a virus scan, or maybe it's verifying file integrity, or checking whether the moon is in the right phase.. Whatever it claims to be doing, it's definitely not doing it. You sit there watching the percentage climb with the solemnity of a launch sequence, and by the time the actual file starts downloading, you've aged a full fiscal quarter.

HellaFast was built because your mouse has a finite number of clicks in it, and spending them on file-host bureaucracy is a tragedy.

Whether you want to line up a dozen archive parts in JDownloader and walk away, or just open a link and let the browser handle the rest while you finally make that coffee you've been meaning to make for three hours, HellaFast has your back.

Less clicking, more playing. The file host was supposed to deliver a file, not an obstacle course.

<br>
<p align="center"><b>Video Tutorial</b></p>

<p align="center">
  <a href="https://vimeo.com/1255055710?share=copy&fl=sv&fe=ci">
    <img src="https://i.vimeocdn.com/video/2237050173-9315e285ad468aeb0c8ce401ebbd621259af15879db03d6c067aebae58712e7d-d_1280x720?region=us" width="90%" style="max-width: 1000px;" alt="HellaFast Full Tutorial">
  </a>
</p>

## Contents
- [Why HellaFast?](#why-hellafast)
- [Contents](#contents)
- [Features](#features)
- [Requirements](#requirements)
- [What HellaFast Is (and Isn't)](#what-hellafast-is-and-isnt)
- [Disclaimer](#disclaimer)
- [Getting Started](#getting-started)
- [Detailed Usage](#detailed-usage)
  - [Link Extraction (FuckingFast only)](#link-extraction-fuckingfast-only)
  - [Automatic Download (All three supported hosts)](#automatic-download-all-three-supported-hosts)
  - [Settings](#settings)
  - [Feature comparison](#feature-comparison)
- [Architecture](#architecture)
- [Build from Source](#build-from-source)
- [Feedback](#feedback)
- [Support the project ᓚᘏᗢ](#support-the-project-ᓚᘏᗢ)

## Features

- **Link Extraction** — Extracts direct download URLs from **FuckingFast** links, ready to be copied and pasted to an external download manager.
- **Automatic Download** — Automatically initiates a browser download when a supported link is opened, handling the host-specific steps for you.
- **Multi-host support** — Works with **FuckingFast**, **FileKeeper**, and **DataNodes**.
- **External download manager friendly** — Extracted links work with **JDownloader**, **IDM**, **FDM**, and similar tools.
- **Hands-off workflow** — The original hosting tab is closed automatically after the download successfully starts.
- **Extension-based** — Runs entirely in the browser, no external applications required to function.

## Requirements

- **A Chromium-based browser** (Chrome, Edge, Brave, etc.) or **Firefox**
- **FitGirl Repacks** — the intended source for supported links
- **Internet connection** (obviously)
- **An external download manager** (optional, recommended for Link Extraction)
- 53280564 cats (not required, but highly recommended)

> [!NOTE]
> Link Extraction is currently supported **only for FuckingFast** links. Automatic Download supports all three hosts: FuckingFast, FileKeeper, and DataNodes.

## What HellaFast Is (and Isn't)

<details>
<summary>Is HellaFast a download manager?</summary>

No. HellaFast is a browser extension that extracts direct links or initiates browser downloads. For managing large multi-part downloads, queueing, and resuming, use a dedicated download manager such as JDownloader, IDM, or FDM.

</details>

<details>
<summary>Does it bypass CAPTCHAs or Turnstile challenges?</summary>

No. HellaFast waits for the actual Turnstile response where applicable (e.g., DataNodes) and proceeds only after the host's own verification completes. It does not solve or bypass challenges.

</details>

<details>
<summary>Does it modify the file hosts' pages?</summary>

HellaFast interacts with the host pages through their normal download endpoints and responses. On DataNodes, the original page response is modified to prevent its navigation-based download from competing with the extension-managed download. It does not alter the files themselves.

</details>

<details>
<summary>How does it work, then?</summary>

HellaFast runs as a browser extension. It reads the host pages, triggers the host's own download endpoints, captures the resulting direct URLs, and hands them to the browser's download manager via a background service worker.

</details>

<details>
<summary>Is it safe to use?</summary>

HellaFast automates the normal download flow of the supported hosts. It does not inject scripts into unrelated pages, collect personal data, or send information externally. As with any automation tool, use it responsibly and in accordance with the hosts' terms of service.

</details>

## Disclaimer

**HellaFast** is an independent hobby project initially created for personal use. It is intended for convenience and experimentation, not to circumvent the hosts' intended mechanics or to encourage piracy. Please use it responsibly and in accordance with the applicable terms of service. Use at your own discretion.

## Getting Started

> 🔍 VirusTotal scan (for transparency only.): https://infpdev.netlify.app/?vt=hellafast

<p align="center">
  <img src="public/HellaFast.png" width="50%" style="max-width: 1000px;" alt="HellaFast UI">
</p>

1. Download the extension from the [latest release](https://github.com/infpdev/HellaFast/releases/latest/download/HellaFast.zip).
2. Install it in your browser: ([Tutorial](https://vimeo.com/1255055710?fl=pl&fe=sh#t=28s))
   - **Chromium:** open `chrome://extensions`, enable Developer mode, and load the unpacked folder containing `manifest.json`.
   - **Firefox:** open `about:debugging#/runtime/this-firefox`, click "Load Temporary Add-on", and select `manifest.json` from the `dist/` folder.
3. Pin the HellaFast icon to your toolbar for quick access.
4. Open a FitGirl Repacks page and choose your workflow:
   - **Link Extraction** — extract FuckingFast links for an external download manager.
   - **Automatic Download** — enable it and open any supported host link.

## Detailed Usage

> [!NOTE]
> Link Extraction and Automatic Download are separate features. Link Extraction is for **FuckingFast only**. Automatic Download works with **all three** supported hosts.

### Link Extraction (FuckingFast only)

Extracts direct download URLs from FuckingFast links so they can be pasted into an external download manager.

**Usage:**
- Open a FitGirl Repacks page containing FuckingFast links.
- Open the HellaFast extension and click on "**Show Files**".
- Select the desired files and click "**Extract Links**".
  - Optionally, you can enable "**10x speed**" next to the "**Extract Links**" button to extract links 10x faster.
- HellaFast processes the selected FuckingFast links and retrieves their direct download URLs.
- Copy the extracted links and paste them into your download manager, or download as txt file to import into the download manager.

**Recommended download managers:**
- **JDownloader (JD)** — excellent for queueing and multi-part archives
- **Internet Download Manager (IDM)** — fast and reliable
- **Free Download Manager (FDM)** — free and decent UI

> [!NOTE]
> Link Extraction does **not** currently support FileKeeper or DataNodes, since their direct download URLs are not supported by JDownloader and Free Download Manager. For those hosts, use **Automatic Download** instead.

### Automatic Download (All three supported hosts)

Automatically initiates a browser download when a supported file-hosting link is opened, without requiring you to manually navigate through the host's download steps.

**Usage:**
- Enable **Automatic Download** in HellaFast.
- Open a **FuckingFast**, **FileKeeper**, or **DataNodes** link from a FitGirl Repacks page.
- HellaFast starts the download.
- The original hosting tab is closed after the download successfully starts.

> [!IMPORTANT]
> DataNodes pages require the user to complete the Cloudflare challenge before HellaFast can initiate the download. So you might need to manually complete the challenge before the download starts.

> [!WARNING]
> Due to a known issue, some hosts may occasionally return an unexpected response. If a download doesn't start, simply try again or fall back to manual downloading.

### Settings

- **Enable / disable Automatic Download** — Toggles the automatic download functionality. Disable if you don't want HellaFast to automatically start downloads when opening supported links.
- **10x speed** — Extracts FuckingFast links in batches of 10 for faster processing. Disable if the extraction process is failing or if you want to extract links one at a time.

### Feature comparison

| Feature            | FuckingFast | FileKeeper | DataNodes |
| ------------------ | ----------- | ---------- | --------- |
| Link Extraction    | Yes         | No         | No        |
| Automatic Download | Yes         | Yes        | Yes       |

## Architecture

```text
hellafast/
│
├── src/
│   ├── assets/
│   │   ├── fonts/
│   │
│   ├── components/
│   │   ├── button.tsx
│   │   ├── tooltip.tsx
│   │   └── update-check.tsx
│   │
│   ├── content/
│   │   ├── datanodes/
│   │   │   └── freemium.ts         # DataNodes automatic download logic
│   │   ├── filekeeper/
│   │   │   └── trigger.ts          # FileKeeper automatic download logic
│   │   ├── fuckingfast/
│   │   │   └── interceptor.ts      # FuckingFast extraction + auto-download logic
│   │   ├── bridge.ts               # Content-script bridge between page and extension
│   │   └── fitgirl.ts              # FitGirl page handling / link discovery
│   │
│   ├── entryPoints/
│   │   ├── render/
│   │   ├── background.ts           # Background service worker (download handling)
│   │   ├── main.css
│   │   └── popup.tsx               # Extension popup UI
│   │
│   ├── lib/
│   │   ├── logger.ts
│   │   ├── messaging.ts
│   │   ├── types.ts
│   │   └── utils.ts
│   │
│   │
│   └── vite-env.d.ts
│
├── manifest.config.ts              # Extension manifest
└── README.md                       # This file
```

## Build from Source

Want to contribute or run HellaFast from source? Follow these steps:


1. Install the following prerequisites if you haven't already:
   - [Node.js](https://nodejs.org/) (for the build script)
   - [Git](https://git-scm.com/) (for cloning the repository)

2. Clone the repository:

   ```bash
   git clone https://github.com/infpdev/hellafast.git
   cd hellafast
   ```



2. Install dependencies and run as a development server:

   ```bash
   npm install
   npm run dev
   ```

3. Load the extension:
   - **Chromium:** open `chrome://extensions`, enable Developer mode, and load the `dist/` folder.
   - **Firefox:** open `about:debugging#/runtime/this-firefox`, click "Load Temporary Add-on", and select `manifest.json` from the `dist/` folder.

## Feedback

Found a bug or have an idea for a feature? Feel free to open an issue:

- [Report a bug](https://github.com/infpdev/hellafast/issues/new?template=bug_report.md)
- [Request a feature](https://github.com/infpdev/hellafast/issues/new?template=feature_request.md)

## Support the project ᓚᘏᗢ

while this project does not require funding, if you find it useful, consider feeding my car (or a stray car) some tuna.

i'll make sure to pet the car for you, and also post a picture of the car with your tag below it :]

[![buy my car a tuna](https://img.shields.io/badge/buy%20my%20car%20a%20tuna-%F0%9F%90%9F-pink?style=for-the-badge)](https://github.com/sponsors/infpdev)

here's a car for reading this far C:

```text
          ⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⢀⣤⡀⠀⠀⠀⠀⠀⠀⠀⠀⠀
          ⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⢀⠏⡸⠈⢢⡀⠀⠀⠀⠀⠀⠀⠀
          ⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⡸⠀⡇⠀⠀⠱⡄⠀⠀⠀⠀⠀⠀
          ⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⢰⠃⢰⣀⠀⠀⠀⢃⠀⠀⠀⠀⠀⠀
          ⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⢀⡰⠃⠀⠘⠙⠦⣀⠀⢸⡀⠀⠀⠀⠀⠀
          ⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⢀⣠⠖⠉⠀⠀⠀⠀⠀⠀⠀⠁⠀⢇⠀⠀⠀⠀⠀
          ⠀⠀⢀⣀⣀⣤⠤⠤⠤⠒⠒⠋⠀⠀⠀⠀⠀⠀⠀⠀⣀⣀⠀⠀⠘⣦⡴⠋⠀⠀
          ⢸⡉⠁⢀⣀⣀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⣿⣿⡇⠀⠀⠋⣣⡤⠔⠂
          ⠈⠳⣄⠀⠀⠈⠉⣶⠂⠀⠀⣀⣀⡀⠀⠀⠀⠀⠀⠀⠉⠛⠁⠀⠀⠉⠀⠆⠀⠀
          ⠀⠀⠈⢦⡀⠀⠀⠸⠄⠀⠀⣿⣿⣿⠀⠀⠐⠒⠀⠀⠀⠀⠀⠀⠀⠀⣸⠀⠀⠀
          ⠀⠀⠀⠀⠈⠓⠢⠤⡄⠀⠀⠈⠛⠁⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⣰⠃⠀⠀⠀
          ⠀⠀⠀⠀⠀⢠⠤⠖⣻⠍⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⢀⠜⠁⠀⠀⠀⠀
          ⢀⡤⠤⠤⣀⠀⠠⠎⠉⢧⣀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠈⠹⡀⠀⠀⠀⠀⠀
          ⢎⠀⠀⠀⠀⠱⡄⠀⠀⠀⠈⠉⠉⠏⠁⠀⠀⠀⠀⠀⠀⠀⠀⠀⡇⠀⠀⠀⠀⠀
          ⠈⠳⡄⠀⠀⠀⢸⡀⠀⠀⠀⠀⡼⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⢰⠀⠀⠀⠀⠀
          ⠀⠀⢹⠀⠀⠀⠈⡇⠀⠀⠀⡼⠁⠀⠀⠀⠀⠀⠀⠀⠀⠀⢰⡀⠈⡇⠀⠀⠀⠀
          ⠀⠀⠀⡇⠀⠀⢰⡇⠀⠀⡼⠁⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⢰⠧⠀⢸⡀⠀⠀⠀
          ⠀⠀⠀⢷⠀⠀⢸⡇⠀⣰⠁⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⢠⠃⠀⠀⠇⠀⠀⠀
          ⠀⠀⠀⠘⡄⠀⠘⡇⢰⠇⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠁⠀⠀⠀⢸⠀⠀⠀
          ⠀⠀⠀⠀⠳⡄⠀⠘⢺⡀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⢸⠀⠀⠀
          ⠀⠀⠀⠀⠀⠈⠒⠦⠌⣇⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⢠⠀⠀⠀
          ⠀⠀⠀⠀⠀⠀⠀⠀⠀⠸⡄⠀⠀⢀⠀⠀⠀⢀⠀⠀⠀⠀⠀⠀⠀⠀⢸⠀⠀⠀
          ⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠙⣄⠀⠘⣄⠀⠀⢸⠀⠀⠀⢸⠀⠀⠀⠀⣸⠀⠀⠀
          ⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠛⠦⣜⣆⠀⢸⡀⠀⠀⡼⠀⠀⣀⡴⠃⠀⠀⠀
          ⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠈⠉⠁⠉⠉⠉⠉⠉⠉⠁⠀⠀⠀⠀⠀
```