# Pixel Buddy Final Ready

Manifest V3 Chrome Extension.

## Fixed in stable v1.5
- Clicking the buddy opens the function panel.
- Action buttons no longer show a false "Something went wrong" message.
- Buddy walks slowly by default.
- Fire animation triggers when walking resumes after stopping.
- Summary, Focus, Fire Power, Save Note, Break, Settings, and Hide actions work independently.
- Uses Shadow DOM to reduce website CSS conflicts.
- Local Chrome storage only.

## Install
1. Open chrome://extensions
2. Enable Developer Mode
3. Click Load unpacked
4. Select the extracted folder that directly contains manifest.json

## Chrome limitation
The extension cannot run on chrome:// pages, Chrome Web Store pages, or browser-owned pages.


## Stable v1.5 update
- Settings button now opens through the background service worker.
- Added View Notes button directly in the buddy panel.
- If settings cannot open on a restricted page, the panel shows manual steps instead of failing silently.


## Smart Summary v1.6
- Extracts readable article/main content.
- Removes navigation, cookie, login, advertisement, and repeated text.
- Scores important sentences locally.
- Produces Overview, Main sections, Key points, and reading time.
- No API key required.
