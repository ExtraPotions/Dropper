# Your Data

[Back to the README](../README.md)

Dropper has no server, no statistics and no ads. It talks to Twitch, Kick and GitHub, and to nobody else.

## Your sign-in

Dropper asks Twitch or Kick for your progress, campaigns and inventory, and collects earned rewards, with the sign-in your browser already has there. It sends Twitch's only to Twitch and Kick's only to Kick, never stores either, and never puts them in a report. Twitch also gets the numbers it gave your browser and your visit, as with every request of its own page.

## What it keeps

- **In your userscript manager:** your settings with the channels you protect or exclude, the kinds of content warnings you accepted if you asked Dropper to remember them, the installed version, the notices already shown, and the last update check.
- **In Twitch's or Kick's own browser storage, under your account:** the order of your games and the ones you ignore, campaigns you finished, your last 100 claims, how often Dropper opened your inventory for a reward waiting there (up to 500 rewards) and when it last did, and for each open Twitch tab its page and what Dropper does there.
- **Beside it, for everyone who uses this browser:** the menu's size and last open section, the installed version, names of games and of Twitch's own requests, and the last update check.
- **Until you close the tab:** the page it shows, campaigns and progress, recent activity, inventory visits, viewing choices, your Twitch account's number, and a short-lived pass Twitch gives your browser, with the number Twitch gave that browser.

Twitch and Kick can read what is in their own storage, so they can find out that Dropper is installed.

**System → Reset All Settings** on Twitch deletes your settings and everything Dropper keeps for Twitch, except for the menu's size and last open section. Close your other Twitch tabs first: each has its own copy and saves parts of it again. On Kick it only sets the look back and forgets recent activity; your other settings, the order of your games, the ones you ignore and your claims stay. What is left in a site's own storage goes when you clear that site's data in your browser.

## What leaves your browser

- **Twitch and Kick:** the requests above. They see them as coming from you.
- **Update check:** Dropper asks GitHub for its newest version at most every 12 hours and after an update. It sends no cookies and nothing about you or your settings. GitHub sees your internet address and browser, as every website does.
- **Installing and updating:** your userscript manager gets Dropper and its icon from GitHub.

## What you can share

These copy text to your clipboard. It reaches nobody until you paste it somewhere, so read it first. Issues on GitHub are public.

- **Report a Problem** opens GitHub with only the product and its version, and copies a short report: versions, status, other ExtraPotions products on the page, your browser and userscript manager, the site, the window size, changed settings (the channels in them only counted), the last errors, and the last actions, which can name a channel, a game or a reward.
- **Diagnostics → Copy** copies a longer one. It adds your account name, the channel and game you watch, campaigns, progress and claims, your other open Twitch tabs with their pages, your language and display preferences, how the page is built (counts, loading times, names and colors of its elements), and up to 100 messages and errors from its console.

From messages and errors, both reports take out links, paths, email addresses and what looks like sign-in data. The site writes its own messages, though, so no filter catches everything.
