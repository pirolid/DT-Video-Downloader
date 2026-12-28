# DT Video Downloader

A Chrome extension for Windows 11 to save authorized YouTube videos (up to 4K) or extract audio (MP3 320 kbps, MP3 192 kbps, WAV) directly to your Windows Downloads folder.

<img width="397" height="402" alt="image" src="https://github.com/user-attachments/assets/81f5d5a7-e1fc-44fe-a40d-89f94b43aeb9" />


## Download

- Download page: <a href="https://dennis-tech.com/software/videodownloader/" target="_blank" rel="noopener noreferrer">https://dennis-tech.com/software/videodownloader/</a>
- GitHub Releases: <a href="https://github.com/pirolid/DT-Video-Downloader/releases" target="_blank" rel="noopener noreferrer">https://github.com/pirolid/DT-Video-Downloader/releases</a>

## Requirements

- Windows 11
- Google Chrome
- Windows Package Manager (`winget`)

## Install

1. Download and run `DT-Video-Downloader-<version>-setup.exe`. Setup automatically installs the required tools (`Node.js`, `yt-dlp`, `FFmpeg`, `Deno`) via WinGet and places the extension in your `Downloads\VideoDownloader` folder.
2. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select `Downloads\VideoDownloader`.
3. Open a YouTube video or Short, click the **DT Video Downloader** icon, choose a video quality or audio format, and click **Save to Downloads**.

> Only download videos or audio you have permission to save.

## Updating

**Auto Install Update** requires the local Windows helper. Install it once by running the DT Video Downloader setup from the download page above.

When a new version is available, **Auto Install Update** appears below the version in the popup. Click it to install the update and reload the extension.

If the helper is unavailable, accept the installer download prompt and run the downloaded setup file. **Manual Update** also downloads the setup file.

## Notes

- Use **Update Helper Test** in the popup to check your setup, or **Download log** to save the last 20 attempts.
- Setup writes logs to `%LOCALAPPDATA%\VideoDownloader\installer.log` and `setup.log`.
