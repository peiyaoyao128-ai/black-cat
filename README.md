# Black Cat Companion

A lightweight SillyTavern extension that adds a small black-cat companion button in the lower-right corner.

## Features

- Fixed corner cat button for better mobile stability
- Tap to open a simple interaction card
- Feed / Pet / Play / Sleep / Status / Rename
- Saves state with `extensionSettings`
- "让它入戏" injects a cat-status prompt into the chat input

## Install

In SillyTavern, use **Install Extension** and paste your Git repository URL.

This extension follows the standard UI extension layout with:

- `manifest.json`
- `index.js`
- `style.css`

## Notes

This version intentionally avoids draggable floating pets and Shadow DOM overlays to improve compatibility on mobile browsers and WebViews.
