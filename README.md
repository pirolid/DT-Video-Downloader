# DT Video Downloader

A Chrome extension for Windows 11 to save authorized YouTube videos (up to 4K) or extract audio (MP3 320 kbps, MP3 192 kbps, WAV) directly to your Windows Downloads folder.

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

The popup checks for new versions automatically. When an update is available, click **Auto Install Update** to download, verify, and install it, or download the latest installer from the link above.

## Notes

- Use **Update Helper Test** in the popup to check your setup, or **Download log** to save the last 20 attempts.
- Setup writes logs to `%LOCALAPPDATA%\VideoDownloader\installer.log` and `setup.log`.
