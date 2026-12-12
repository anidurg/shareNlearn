# Share & Learn internal iPhone test

Record the iPhone model, iOS and WhatsApp versions, network, time, and TestFlight build. Use only generated or non-sensitive files and invited test accounts. Never include passwords, tokens or private messages in reports.

## Account and setup

- [ ] Install Share & Learn 1.0 (16) from TestFlight. Confirm the app shows the iOS test environment. Stop if it offers production data.
- [ ] After Google is enabled, force-quit and reopen the app. Tap Continue with Google. Cancel once and confirm the app remains signed out. Repeat using an invited Google test account. Confirm return to Share & Learn and the expected account and circles.
- [ ] Force-quit and reopen. Verify session restoration, then sign out and confirm that protected items are no longer visible. Sign in with the test account again. Verify that an uninvited account cannot access the private circle.
- [ ] Use a private test circle where your account is a member. The automated test owner has **iPhone import checks → WhatsApp imports** and the **Shared files** category. Other testers need membership or an equivalent private circle with audio, video and PDF fields.

## WhatsApp import

Repeat the entire flow for each row below. Start with small, valid files. Use actual MP3 and M4A attachments, since a WhatsApp voice note may use a different format.

1. In WhatsApp open or select one attachment. Use Share, or Forward then the iOS share icon. Select Share & Learn under More if necessary. Do not save to Files first.
2. Confirm the extension acknowledges the import. Tap Done, open Share & Learn and sign in if needed. Expect Add details automatically for one new file, or choose Add details from the list for several. Preview it. Tap Not now and verify you can reopen it from Shared files inbox. Repeat with the app already running.
3. Enter a unique title and a Kannada note such as ಕನ್ನಡ. Choose the private circle and folder, then tap Upload file and pick a compatible category. Confirm the correct attachment is present before saving.
4. Save once. Check the folder and recent shares for one post. Confirm the pending inbox entry clears. Relaunch and open the saved attachment from the post. Verify the title and Kannada text survive.

| File | Inbox preview | Saved and reopened | Playback or viewing checks |
| --- | --- | --- | --- |
| MP3 | ☐ | ☐ | Play, pause, seek, check duration and sound |
| M4A | ☐ | ☐ | Play, seek and resume after locking and unlocking |
| MP4 | ☐ | ☐ | Check picture, sound, sync, rotation and seeking |
| PDF | ☐ | ☐ | Check page count, zoom, scroll and Kannada glyphs |

## Retries and privacy

- [ ] Share identical bytes twice before saving. Expect one pending item. Cancel details and confirm no post appears. Retry from the inbox.
- [ ] Interrupt connectivity during upload. Restore connectivity, retry, and check for one saved post and a playable file. Report duplicate posts separately from duplicate stored files.
- [ ] Confirm a second authorized member can open the saved attachment. Confirm an unrelated test account cannot find the private circle, read the post or open its protected file URL.
- [ ] Switch accounts with an unsaved import present. Record whether the pending file is visible to another account on the same phone. The local inbox is device-scoped. Use a dedicated test phone.
- [ ] Try an unsupported file, two files together, a locked PDF and an oversized file. Expect no silent post or crash. The extension accepts one file up to 50 MB. Individual categories and upload types may have lower limits.
- [ ] Check that importing existing files works without granting microphone or full photo library access. Verify an existing Kannada item still renders and its translation controls remain available where configured.

For any failure, record the step, expected and actual result, format, file size, timestamp and sanitized screenshot. Report whether the issue occurred in WhatsApp, the extension, the inbox, upload or saved playback.
