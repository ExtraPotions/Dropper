# Using Dropper for Twitch

[Back to the README](../README.md)

## Install and open

1. Install a userscript manager such as [Violentmonkey](https://violentmonkey.github.io/get-it/) or [Tampermonkey](https://www.tampermonkey.net/).
2. [Install Dropper for Twitch](https://github.com/ExtraPotions/Dropper/releases/latest/download/dropper.user.js) and confirm in your userscript manager.
3. Sign in to Twitch or Kick, refresh, and press Dropper's card to open the menu, or press Alt+G.

The script appears as **Dropper for Twitch** in your userscript manager.

## The card

The card shows the current reward, how much of it Twitch or Kick has credited, and the stream you watch. The drop in its icon fills up with the reward.

- **Where it is:** on a channel page the card takes the place of the chat's title bar. Everywhere else it is on the right edge of the window, where you can move it up or down. The menu opens from the card, wherever it is.
- **Hide the chat:** the chat button on the card hides the chat. While the chat is hidden, the card is one line beside the site's own button, and that button brings the chat back.
- **One line:** turn off **Look → Drop Details** for a card with only the reward, the stream and the percentage. In a low window the card is one line by itself, so the chat keeps its room.
- **Pause and Resume** on Twitch follow what you want to watch. **Skip** asks you to press it again. If the card says **Tap Play on Twitch**, press Play on the player or **Resume** on the card to continue on that channel.

When one of the site's own menus opens over the card, the card steps back until that menu is closed.

## Campaigns

- **Order:** **Campaigns → Campaign Order** decides which game comes first. With **My Priority** you choose the place of each game in the list. The first game with a watch reward keeps its place during stream searches and temporary cooldowns. Once its rewards are finished or ineligible, Dropper moves to the next game.
- **Ignore** takes a game out until its campaigns end. Ignored games stand folded below the others, where you can bring them back.
- **Drops Inventory** and **Claim History** show what you earned and what waits for you. Finished watch-Drop campaigns leave the list.
- **Reward campaigns:** a Twitch reward campaign for a game, such as a launch celebration, appears under that game's category. A reward that repeats daily shows each day as its own step. A quest that counts on one channel only, such as a creator's quest in an event, is listed while that channel streams the game; it goes ahead of a reward that still finishes afterwards, except in **My Priority**, where your order decides.

## Settings

- **Settings → Enable Dropper** turns Dropper off and on. While it is off, progress and the menu stay and your settings are kept.
- **Settings → Switching** starts at **Follow Campaign Order** in the first eligible tab. **Keep an Earning Stream** stays as long as the stream earns, **Stay on This Stream** never switches. Manual stream holds and pauses are respected; additional browsing tabs stay where you open them.
- **Settings → Stream Lock** keeps this tab on the stream you are watching.
- **Settings → Channels** holds the channels Dropper never leaves, the ones it never opens, and the streamers you skipped.
- **Settings → Playback** holds what happens when a page or your browser starts again, and content warnings you accepted.

## Kick

The menu on Kick has the same drawers, with Kick's own campaigns. Game order, ignores and claim history belong to the signed-in Kick viewer.

From Kick Home, Browse, Following, a category or the campaigns page, Dropper can find a channel Kick says counts for your selected game. A channel you open yourself stays selected. **Next Stream** in **Campaigns** lets you choose to move. An earned reward keeps the campaigns page open for you.

The card shows the reward the current stream counts toward. **Earning** follows an increase in Kick's credited minutes. **Stalled** follows six observed minutes of advancing playback with flat credit. A daily case can earn on any live stream.

When **Settings → Claim Completed Drops** is on, Dropper requests earned watch-time Drops and cases for the signed-in account. **Claim History** shows confirmation after Kick reports the reward claimed. An unconfirmed request stays there for review. **Claim on Kick** opens your inventory.

## The menu

Each section is a drawer: opening one closes the others, and the menu reopens on the one you used last. **Look** holds the themes and the menu's size; away from the chat you can also pull the menu wider at its left edge. **Look → Site Theme** colors Twitch in the same charcoal, Light, Dark or like your device; Twitch's purchase, live and status colors keep their meaning. **System** holds the status, recent activity, update notifications, diagnostics and Reset. Donations are available from the heart in the menu.

## Several devices

**System → Sync** keeps the order of your games, ignored games, finished claims and the two channel lists the same on your devices, through [a small service on a computer of your own](https://github.com/ExtraPotions/exp-core/tree/main/sync#readme). It is off until you enter that service's address. Without one, **Sync File** does the same by hand: **Export** on one device, **Merge** on the other.

With the service, one device earns at a time: the one you used last. The others pause and go on when you use them, or when that one has been gone for two minutes. **Earning** under **Sync** shows which one it is, by the name you give it in **Device**.

## Help

[Report a problem](https://github.com/ExtraPotions/Dropper/issues).
