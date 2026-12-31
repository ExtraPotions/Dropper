# Your Data

[Back to the README](../README.md)

Dropper has no server, no statistics and no ads. It talks to Twitch, Kick and GitHub, and once you have set up Sync, to a computer of your own.

## Your sign-in

Dropper asks Twitch or Kick for your progress, campaigns and inventory, and collects earned rewards, with the sign-in your browser already has there. It sends Twitch's only to Twitch and Kick's only to Kick, never stores either, and never puts them in a report. Twitch also gets the numbers it gave your browser and your visit, as with every request of its own page.

## What it keeps

**In your userscript manager**, where neither Twitch nor Kick can read it:

- your settings, and the kinds of content warnings you accepted if you asked Dropper to remember them;
- for each of your accounts there: the channels you protect or exclude, the order of your games and the ones you ignore, campaigns you finished, your last 100 claims, and how often Dropper opened your inventory for a reward waiting there (up to 500 rewards) and when it last did;
- names of games and of Twitch's own requests;
- the menu's size, width, place and last open section, the installed version, the notices already shown and the last update check;
- with Sync, its address, the device's name and number, and for each account a copy of what was last synced.

**In the browser storage of the site itself**, which the site can read:

- for each open Twitch tab, its page and what Dropper does there, so that your tabs agree on which one is in charge;
- until you close the tab: the page it shows, campaigns and progress, recent activity, inventory visits, viewing choices, your Twitch account's number, and a short-lived pass Twitch gives your browser, with the number Twitch gave that browser.

Older versions kept everything but the settings in Twitch's and Kick's storage. It stays there for a week after this version first opened that site, with what is added meanwhile, and on Twitch for as long as a tab with an older version is open, because such a tab still needs it. Then Dropper moves it to your userscript manager and deletes it there. Twitch and Kick can see the card on their page, so they can find out that Dropper is installed.

**System → Reset All Settings** deletes all of it, for Twitch and Kick, and ends Sync on this device. What an older version left in the storage of the other site is out of use at once, and deleted when you next open that site. Only how often you reset it and when you last did stays, so that a tab you opened before can't bring old settings back. Such a tab starts afresh when you reload it.

## What leaves your browser

- **Twitch and Kick:** the requests above. They see them as coming from you.
- **Update check:** Dropper asks GitHub for its newest version: by itself at most every 12 hours and after an update, and when you switch the check on. It sends no cookies and nothing about you or your settings. GitHub sees your internet address and browser, as every website does. Turn it off in **System → Update Notifications**.
- **Installing and updating:** your userscript manager gets Dropper and its icon from GitHub.

## Sync, if you set it up

Sync is off until you enter the address of [your own sync service](https://github.com/ExtraPotions/exp-core/tree/main/sync#readme) under **System → Sync**. Dropper then sends to that address, and nowhere else:

- for the account that is signed in, with its Twitch name or Kick number: the order of your games and the ones you ignore, finished claims, and on Twitch the channels you protect or exclude. It sends them when you open the site or come back to it, and when you change something. Other settings stay on each device;
- every 30 seconds, while Dropper is switched on, that this device is there and whether you use it, so that only one of your devices earns at a time;
- the name you gave the device, or its kind, such as iPad;
- the report that **Diagnostics → Copy** copies: at most every five minutes, also from the background, when playback pauses, and when you press **Copy**.

The service keeps one merged copy, the last report of each device, and for 90 days what was removed. Every device gets the whole copy, with all accounts that use this service. Your sign-in is never in it. It asks for no password, so let only your own devices reach it. Clear the address to stop. What is on the service and on your other devices stays there, also after a Reset on this one.

## What you can share

These hand you text or a file. It reaches nobody until you paste or send it, so read it first. Issues on GitHub are public.

- **Report a Problem** opens GitHub with only the product and its version, and copies a short report: version, status, your browser and userscript manager, the site, the window size, changed settings (the channels in them only counted), the last errors, and the last actions, which can name a channel, a game or a reward.
- **Diagnostics → Copy** copies a longer one. It adds your account name, the channel and game you watch, campaigns, progress and claims, your other open Twitch tabs with their pages, your language and display preferences, how the page is built (counts and loading times), and up to 100 messages and errors from its console.
- **Sync File → Export** saves a file with the order of your games, ignored games, finished claims and the two channel lists of the account that is signed in.

From messages and errors, both reports take out links, paths, email addresses and what looks like sign-in data. The site writes its own messages, though, so no filter catches everything.
