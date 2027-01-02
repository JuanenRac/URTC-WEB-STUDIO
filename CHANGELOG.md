# Changelog

All notable changes to this project are documented here.

## [Unreleased]

- **A reading that stops arriving says so:** after 3 s without frames the value of a tool panel is dimmed and marked with the seconds of silence.
- **Usable on a narrow screen and with the keyboard:** below 640 px the menu is a bar at the bottom; the open tab is marked, tool cards answer to Enter and the space bar, field labels belong to their controls and the focus stays inside a confirmation.
- With a board connected the simulated firmware version is no longer shown next to the logo, and the CAN analyzer shows the speed of the bus in use.
- The cancelled update and the reasons a frame is refused are shown in the language of the page.
- Tests that could end green without checking now check; the copy of the shared CAN vectors is current.
- The local build check runs the tests with the coverage floor, as the CI does (`tools/build_test.py --e2e` adds the browser tests); the shared tools are current.
- - The shared code and texts copied from URTC-COMMON are up to date with its latest changes.

### Fixed

- **Tester panels are covered by the coverage floor again:** they have their own tests and are no longer left out of the measurement.
- The evidence CSV protects a cell that a spreadsheet would read as a formula.
- A command that could not be sent to the board now says so instead of leaving the earlier success message.
- The flashing steps say the signature was sent, not accepted, until the board answers; the help of the critical error names Clear error.
- The README states the current number of tests and the Node.js version needed; the security and support files say which versions get fixes.
- **An update whose final confirmation is lost is no longer taken as installed because the board answers:** the version the application states is compared with the one sent. Another version is reported as not installed, and when it cannot tell (that version was already there) the page says so.
- **A second start while an update or a readback is being prepared or running is refused,** so two transfers never mix their frames on the bus. A cancel pressed during the preparation counts.
- **Write of the optional functions of a board is only offered after Query has read that board:** it reads again before writing, names what it switches off and asks for confirmation. Before, it could switch every protection off without being asked.
- **Disconnecting forgets the versions, the sensor variant and the error counters of the board,** so nothing of one board is shown or used for the next.
- **Leaving the page or disconnecting during a transfer asks first,** and the screen is kept awake while it runs.
- **STOP ALL ends a repeated command also when the page is hidden,** like the switch-off of the page does.
- **Automatic speed search hears a board that is waiting in its bootloader.**
- **The simulated rack names the pre-heat limit** as the reason of its refusal.
- **The thermal view reads the sensor the head carries,** also the 16 by 12 one.
- **A part of the page that cannot be drawn takes down only itself:** the header and STOP ALL stay, and a failure of the whole page switches off what was running.
- **`build.bat` and `build.sh` end with an error when the install or the build fails,** instead of saying the build is complete.

### Changed

- **The documents say what the code does:** how the speed is found and chosen, what the Control tab can send, what the build scripts do and when GitHub Pages runs.
- **The README and the manifest state what has been tried with a real board:** connection and readings, tool control and firmware update. Later changes are covered by tests only.

### Tests

- **Transfers run against a model of the bootloaders** that rebuilds the image and refuses a wrong identifier, size, CRC, order, signature or version, in the unit tests and in the browser tests.
- **Browser tests** of STOP ALL, of an adapter that refuses a frame, of an update with its signature record, accepted and altered, and of a lost final status.

## [0.6.1] - STOP ALL reaches every head and port errors recover

### Fixed

- **The README states the current number of tests (1990).**

- **Unchecking the electromagnet is only taken as done when the adapter did not refuse the frame:** otherwise the box stays checked, and STOP ALL still switches it off.
- **The stop-all button says that it also releases the electromagnet**, and what the electromagnet holds falls.
- **A passing read error no longer leaves the port unusable:** the port is read again and the screen says data was lost; a port that is really gone is closed, so that connecting again works without reloading. The receive buffer is larger.
- **A second click on Connect Hardware does nothing while the first one is working:** it used to close the connection.
- **The simulated rack never holds back the order that switches a heater off**, as the firmware does.

- **The simulated rack switches a heater off whatever the sequence number of the order says:** an order of 0 that looked like a repeat or an old frame (a sender that restarted and counts again from the start) was acknowledged and dropped. It is applied now, the recorded sequence number stays,.

- **STOP ALL ends the repetition before it sends the off frame:** the laser, a heater or the drill are not switched on again by the next tick, the "Active" boxes are unchecked, and the same holds for the repeated custom frame. It also releases the electromagnet and aborts a PID autotune.

- **STOP ALL reaches every head without a selection:** with several heads it sends the safe stop of the multi-head extension, and a new search switches the selected head off before forgetting it.

- **A frame the USB-CAN adapter refuses is not taken as sent:** the refusal (0x07) is shown, an off frame is sent again, and the page says when it could not switch something off.

- **The pictures of the README are taken again:** they showed an earlier interface and version; they are the built Studio with a modelled board and made-up data.

- **README:** the number of tests is the current one (1975) in the badge, the project table and the testing section, in the eight languages.

## [0.6.0] - Strict hexadecimal bytes and no SPI transfer cut without a word

- **An SPI transfer of more than seven bytes is refused:** the passthrough of the expansion board sent the first seven bytes and dropped the rest without a word. Now nothing goes to the bus and the panel says "An SPI transfer carries at most 7 bytes. Nothing was sent.", in the eight languages (copied from the shared text catalog). Tests of the reader and of the message; not tried on a real board or adapter.
- **The replay of a recorded trace is tested at its edges:** a data field with an odd number of digits, an identifier that does not fit in eleven bits, a trace longer than the limit, lines out of time order, the player on the clock of the browser (pause, stop, second start, speed limit) and the times and name of an exported trace. 8 new tests; the README says 1955.

### Fixed

- **The bytes of the SPI passthrough are read strictly:** a byte typed as `G1` was read as 0 and sent to the bus without a word, and `1FF` was cut to 255. Now a byte must be one or two hexadecimal digits (no sign, space, `0x` or underscore); otherwise the panel shows "Every data byte must be 1 or 2 hexadecimal digits." and nothing is sent. The frames of the simulator log are read the same way and a frame that is not valid is not logged. The message already exists in the eight languages. Tests for the reader and for the bytes the panel sends; not tried on a real board or adapter.

### Changed

- **The test launchers carry the licence line:** `test.sh` and `test.bat` are taken again from the shared tools, with the same header as in the other family; `tools/devtools.lock.json` holds the new hashes.

- The README now starts with the name and e-mail of the author.

- **The copies of the table of versions are current:** taken again from the shared code after the latest releases.

- **The copies of the table of versions are current:** taken again from the shared code after the latest releases.

- **The README says what the signed downgrade order was tried against:** the sentence about the downgrade with a signed order now says it is tested against a simulator only, in the eight languages, so the nightly check of claims across the family accepts it.

## [0.5.9] - Source headers, profile path check and end-to-end selector guard

- **Every source file names its author and contact address:** the header of the source files, scripts and workflows carries `Copyright (C) 2026 JuanenRac (Electro Hobby 3D)` with the address (only that line changes; code of other makers, generated files and the copies of the shared code are left as they are), and `tools/ci_validate.py` runs the new `tools/_file_headers.py`, which fails when a file lacks it (`--fix` writes it). Tests in `tools/test_file_headers.py`.

- **The lock of the shared development tools lists the profile path check:** `tools/devtools.lock.json` carries the line of `tools/_profile_paths.py`, now one of the shared files, so the check of the shared tools finds an edited copy of it.

- **A versioned file can no longer name the home folder of a person:** `tools/ci_validate.py` runs the new `tools/_profile_paths.py` (the same check as URTC, URTC-COMMON and the other repositories of the family), which fails when a versioned text file holds a path such as `C:/Users/<name>/...` (with backslashes, or seen from WSL); placeholders such as `x` or `<workspace-root>` are fine. Tests in `tools/test_profile_paths.py`.

- **A selector the end-to-end checks look for can no longer vanish unnoticed:** `tools/e2e_selector_guard.py` reads the files of `e2e/` and checks, without a browser or the network, that every test id, every `accept` list of a file input and every `#id` they use is still in the source of the page; `tools/ci_validate.py` runs it (so it fails locally and in the CI baseline), and its unit tests run in the workflow.

- **The lock of the shared development tools follows URTC-DEVTOOLS 0.1.1:** `tools/devtools.lock.json` names the new version and no longer lists `dashboard-dispatch.yml`, which is not a shared file any more.

## [0.5.8] - No scheduled triggers and a site built into its own folder

- **The lock of the language files is current again:** `urtc_i18n.lock.json` names the catalog and the hash of each generated language file as they are now (shared code 0.3.6), so the check that no language file is edited by hand passes.

- **No workflow runs on a timer any more:** the scheduled triggers (and the notice sent to the central dashboard, where there was one) are removed, so GitHub Actions only works on the software of this repository when it changes or when a person starts it.

- **The end-to-end checks of the flasher find the file input again:** the input of the image now also accepts the signed downgrade order (`.downgrade`), and the checks and the screenshot script looked for the older list of extensions, so they waited for an input that was no longer there.

- **The update hook is tested end to end:** `useFlasher` (the main-board and expansion-slave transfers, the signing-key checks and their rotation, the downgrade order, page acknowledgements, final statuses, a lost confirmation, cancelling at every step, the readback and the version and error-counter queries) is exercised against a scripted bus, taking the coverage of the whole project back above its floors (statements 96, branches 93).

- **The site is built into `dist/site/`:** a build used to empty the whole of `dist/`, with the packaged releases kept there. Whoever serves the built page takes it from `dist/site/`; `npm run preview` and the workflows already do.

## [0.5.7] - Signed downgrade order, stricter hand-typed frames and sturdier saved data

- **Current copies of the shared code:** they are those of version 0.3.6 of the shared code.

- **A downgrade needs a signed order:** with the downgrade allowed, the page sends the order `<image>.bin.downgrade` (picked with the image, or published next to it) to a bootloader that asks for it, and does not start the update when there is none. A board with an earlier bootloader is authorised with the fixed message on `0x7FD`, as before; a board that does not say which it is gets both, and each ignores the other.

- **Current copies of the shared CAN identifiers and vectors:** they carry the signed downgrade order and the check of a thermal chunk.

- **A frame typed by hand is judged by the protocol specification:** the lists of identifiers to confirm or never send were written by hand and had fallen behind, so 15 identifiers that change the board (among them the multi-node and feature settings, the register write of the expansion board and two bootloader commands) went out without a question. They are now generated from the specification, with the same rule the gateway applies.
- **The 10 A figure of the TMC5160A expansion is labelled as a design aim:** the hardware panel (eight languages) and the tool profile of the crimping actuator no longer read as a measured rating.

- **A damaged evidence record no longer stops the evidence list:** a record whose kind, tool or subject was an object of a certain shape raised an error while the list, the filter or the CSV was built; it is now listed as not valid, with the value written as text. Test added.

- **A damaged saved signing key no longer turns signing off for good:** when the key kept in the browser was not valid JSON (or was the word null), the key loader gave up and every later record was saved without a signature; it now makes a new key and keeps it. The signing key, the signature check and the file download are tested for their failure paths. The coverage floors go to lines 97, functions 96 and branches 93 percent (measured 97.9, 96.4 and 93.4), and the CI log lists the coverage of each file.

## [0.5.6] - Current copies of the shared code, a confirmed development key image and texts that say which bootloader takes a key

- **The copy of the shared CAN identifiers and vectors is current again:** it takes the reply reason that tells a target refused by the longest pre-heat (the page does not send or read it). The language files take the text of that reason from the shared catalog, in the eight languages.

- **The heading of the GitHub Pages section no longer says the workflow is switched off:** the repository variable that turns it on is set, as the text under the heading already said. The eight languages follow.

- **An image of the public development key is confirmed again before it is flashed:** the question was asked only when the signature came from the manifest of an older build; with the signature record next to the image (what is published today) and for the expansion slave it was not asked.

- **README facts checked against the code:** which images carry the development key, what an older manifest holds, the frames of the slave update and the GitHub Pages deployment.

- **The texts about a signing key say which bootloader takes one:** the window that asks for a key, the subtitle and log lines of Flasher Studio, the reasons of a failed verification and the READMEs still described a shared-key HMAC as the way an image is signed. The current bootloaders install only an image with its signature record (`<image>.imgsig`); a key serves only a bench board with a bootloader of the earlier generation. No behaviour changes. Eight languages.

- **The test count of the README is the one of the suite:** the badge, the table and the text of the Testing section say 1862 tests, as the CI counts them (they said 1860).

## [0.5.5] - Honest STOP message, failed sends for malformed frames and refusal of unreadable published files

- **STOP of the Control tab no longer says that the off frame went out when it did not:** the message now follows the result of every off frame (the one of what was kept on and the one of the active tool), and says so when nothing was sent. The same holds when the tab, the focus or the time end a held setpoint. Texts in the eight languages.

- **A malformed CAN frame is a failed send:** an identifier, length or byte outside the limits showed the banner and returned as if the frame had left; it now fails, like a send without a connection.

- **The README files say that the official trust table of the bootloaders holds the release keys:** they still said it was empty.

- **The change log has one "Unreleased" heading:** a second, empty one was left between two releases; a test now allows only the first.

- **A published file that cannot be read stops the flash:** a `.sha256` of a GitHub release that holds no digest was ignored, and a manifest that was not a JSON object, held a `sha256` that was not a digest or (for a bundled image) was not valid JSON was taken as if there were none. The update is now refused before anything is sent, with a message that names the file, in the eight languages.

## [0.5.4] - Busy bus adapter, emergency stop master silence and version rule query

- **No frame of the serial adapter is thrown away on a busy bus or after a refused command:** a read larger than the limit of an unfinished line was discarded with every complete frame in it, and a frame that arrived behind the bell of a refused command was skipped. An identifier above 0x7FF is no longer taken as a frame.

- **A saved fault record whose samples are not objects is refused with a clear message.**

- **The pictures of the README are taken again, and without asking GitHub:** the picture run leaves the requests to GitHub unanswered, so the flasher page does not show what the newest release was on the day, and the five pictures show the current Studio.

- **The page can read how a main bootloader treats an image without a patch number (off by default):** with `version_rule_query` set to true in `controlConfig.json` the flasher asks a bootloader that is about to be updated and writes the rule to the log. With it false, the default, nothing is sent. The page changes nothing in the board and a bootloader without the feature answers nothing. Not tried on a board.

- **The tester panel of the optional functions reads and writes the silence of the master of the emergency stop:** a field for the milliseconds (empty or 0 for the default of 100 ms, otherwise 40 to 500) with a button that reads the silence in force and the stored one (queries 3 and 4 of `0x1AF`, answered with eight bytes) and a button that writes it with the eight-byte form of `0x1AE` after the usual confirmation. The head is asked for its stored state first and its switches of both bytes are carried over; a value outside the limits is refused before anything is sent, nothing is written while a firmware update runs or to a head that does not answer the new form, and a head that does not keep the value is reported. The texts are in the eight languages and the generated tables follow the current common library, with the lowest silence of 40 ms.

## [0.5.3] - Signed-image refusal, real-send switch, optional-function switches and shared texts

- **The stated test count is corrected:** the badge, the table and the testing section of the README in the eight languages give the number the suite has now.
- **The tester panel of the optional functions offers the switch that lets the end of an update of a slave board be accepted while a tool is active:** the box shows only for a head that says it has the bit, starts off, and turning it on asks in a window of its own (a danger confirmation that explains the pause of the safety checks) and writes the decision to the frame log. Unlike the host-only switch it does not need the communication watchdog. Tests cover the bit, the frame, the confirmation risk and the panel.
- **The copy of the common library moves to 0.2.9:** the generated tables and the lock follow the current URTC-COMMON; nothing changes in what the page does.
- **The README says that the Control tab has its sending switch and lists the three settings of the control configuration:** the line that said there is no switch is corrected (sending to a connected board is on by default and the check box turns it off), and the settings `real_send_enabled`, `require_release_signature` and `allow_unsigned_image` of `src/lib/controlConfig.json` are described. The generated language files are synchronised with the shared catalog, so the check boxes and the window for an image without a signature have their texts in the eight languages. The README and its seven translations are updated.

- **An image without a verified release signature is refused unless going on is allowed, and then a window asks first (the permission is off by default):** the new setting `allow_unsigned_image` in `src/lib/controlConfig.json` and a check box on the flasher page decide; with it off, an image of the bundle or of a GitHub release whose signature is missing or not verified is refused before anything is sent, and with it on a window names the file and its sha256 and asks for an explicit yes. The warning, the answer and the sha256 are written to the flasher log whichever the answer is. `require_release_signature` still refuses without asking. The texts are in the eight languages (they come with the next copy of the shared catalog; until then the page shows the English text); tested in `sendSettings.test.ts` and `dangerousActions.test.ts`.
- **The copy of URTC-COMMON brings the switch that lets an update of a slave board end while a tool is active (the switch stays off):** the generated protocol now names the extended feature bit `ALLOW_UPDATE_ACTIVE_ACTUATOR` (0x02) and its description. Nothing changes on the bus: the web studio never sets the bit.
- **The Control tab has its switch to send to the real board back (on by default), and a new setting refuses an image without a verified release signature (off by default):** `real_send_enabled` and `require_release_signature` in `src/lib/controlConfig.json` give the defaults and a check box on the Control tab and on the flasher page keeps the person's choice in the browser. With the sending switch off the tab only simulates, nothing reaches the bus and STOP still works; with the signature setting on, an image of the bundle or of a GitHub release whose signature is missing or not verified is refused before anything is sent. Texts in the eight languages; tests in `sendSettings.test.ts` and `toolCatalogRealSendSwitch.dom.test.tsx`.
- **The trace reader tells the plain feature query from the one with the format byte:** a frame of the feature answer identifier with one byte `02` is read as the extended query and no longer as the plain one that takes any length.
- **The optional functions panel has the second byte of the switch map, with the switch that makes the communication watchdog count only frames of the host side (off by default):** the query now asks for the six-byte answer (the single byte `02`); a head that answers with three bytes is written with the five-byte form as before and the new box is not shown, and a head that answers with six gets the six-byte form. The switch is kept off unless the communication watchdog is ticked, and its text is in the eight languages.
- **The refusal of an update because a tool is still active has its wording:** the flasher page names the verify-fail reason 8 in the eight languages instead of showing an unknown reason.
- **STOP ALL and disconnecting also switch off what the Control tab keeps on:** a single frame sent from the Control tab (a drill or a laser set once) is now registered with the global switch-off, so STOP ALL, the Disconnect button and closing the page send its off frame and wait for it before the port closes, and a held setpoint ends for good instead of being refreshed again after the switch-off. If the off frame cannot be sent, the tab still shows the tool as off. Tested with the session hook.
- **A check box for the head to follow the emergency stop of the stack sits with the other optional functions (off, as every switch):** the panel of optional functions has the `ESTOP_FOLLOW` function (bit 128 of the mask written with `0x1AE`; the mask now reaches `0xFF`), it is not ticked on opening and a head that was never written has it off. With it on, a head stops on the stop frame `0x001` and when the master of the stop falls silent; the two new reasons of an error, `ESTOP` and `ESTOP_SILENCE`, are named in the line of the clear-error button, and all three texts are in the eight languages. Tested with the frame builders and the language files; not tried on a board.
- **The texts follow the corrected shared catalog:** German writes "Heizungs-PID" and "Heizungsausgang" instead of "Heizer", Chinese writes the image as "镜像" and the expansion slave as "从机" in every text and in the Chinese README, and European Portuguese no longer addresses the user as "você" in three texts.

- **The deployment to GitHub Pages is retried when the service fails to create it:** the deploy step of the `pages` workflow makes up to three attempts, 30 s and 90 s apart, and only that step is retried (the build of the site is not); a third failure still fails the run.

## [0.5.2] - Clear-error button, real bus control, bus speed search without transmitting and thermal image recovery

- **The tests no longer depend on `Array.prototype.at`:** the last item of a list is taken by its index, so a newer compiler or a different target library cannot turn six test lines into type errors that hide the rest of the checks.
- **The Spanish, German, French and European Portuguese README were read sentence by sentence:** words left from English (retry/backoff, slot, watchdog, passthrough, sandbox, build, payload) are worded in the language of the page.
- **A button lifts the latched error of a head, and the three new switches are next to the other optional functions:** "Clear error" in the panel of optional functions sends the command `0x1B2` and shows what the head answered: that it lifted the error, or why it did not (the switch is off, there was no error, the error cannot be lifted by command, the tool is not below 50 C or its temperature is unknown, an actuator is not at zero), and, while the error stays, why it was latched. The panel gained the switches of the clear-error command, of the communication watchdog of the steppers and the electromagnet, and of the electromagnet release, which is written only together with the watchdog; all three are off on a head that was never written. The button asks first unless `clear_error_confirm` of `controlConfig.json` is `false`, and a command typed by hand with that identifier is confirmed like any command that works an actuator. The texts are in the eight languages; the logic is tested against the same decisions as the firmware and the tester.

- **The Spanish, German, French and European Portuguese README were read for register and wording:** the programs are called the same way in every language (tester, updater, Web Studio), calques, straight quotes and words of another language were corrected, and the Related Projects section follows the shared texts.

- **The Chinese texts say "flashing" with one word:** the texts of the program and the README use 刷写 for flashing a firmware image, over the bus or with a probe, instead of mixing it with 烧录 and 烧写; the texts come from the shared catalog.

- **The search for the speed of the bus no longer transmits, and the speed can be chosen by hand:** the automatic search used to open the channel in normal mode at each speed in turn and send the version question, which disturbs the heads that run at another speed. It now opens each speed in the listen-only mode of the adapter (`L`, which cannot transmit) and takes as the speed the first one at which a frame of a head (health, identity or version answer) is heard; only then the channel is opened in normal mode at that speed. When nothing is heard at any speed the channel is closed and the message asks for the speed to be chosen in the new "Bus speed" selector next to the Connect button (automatic, or one speed of the adapter table; the choice is kept in this browser only). A speed chosen by hand is opened in normal mode, the version is asked once, and the channel is closed if no head answers. A failed connection also sends the close command before the port is released. The logic is `src/lib/busDetect.ts`, tested with a fake adapter (no frame is transmitted while it searches, the order of the speeds, the close on failure and on a failed write); the texts are in the eight languages. Not tried against a real adapter and bus.

- **The thermal view checks the status of the head before it asks for the chunks, and shows the error in the language of the page:** `waitThermalReady` in `src/lib/thermalView.ts` reads the status frame (`0x251`: `0x02` ready, `0xFF` capture error, any other byte still capturing, another length is not a status), asks again after a lost answer, stops at once on a capture error and gives up after 50 asks with "did not become ready"; the panel shows each reason in the eight languages instead of a fixed English phrase. Tested with fake answers.

- **A lost digest chunk of a slave update is named:** when the main board answers the verify-fail query (0x219) with reason 7, the page says in its language, in the eight languages, that a digest block was lost on the bus and the image was not installed, instead of an unknown reason. The four chunks are sent in order as before and the main board counts them from the start frame. Tested with the list of reasons and the texts of every language; not tried on a bus with real boards.

- **A lost frame of the thermal image is asked for again:** the reading of the image asks for the chunks one by one and gave up the whole image at the first chunk that was not answered with its four frames; each chunk is now asked for up to three times, and the message says that three requests were made. The retry is a function of its own with tests (first answer, asking again, giving up, at least one attempt, an empty answer that is still an answer, and a failure that passes through).

- **Two tests that measured time no longer fail on a slow shared machine:** the one that parses a trace of the largest size has a time limit of a minute instead of five seconds, and the one that draws the rows of the bus monitor keeps a bound that only a render that became quadratic would break.

- **The page shows the bus speed that the heads declare:** heads of protocol version 2 state in their identity frame (`0x1BB`) the bit rate they were built for. The page keeps the last identity frames that go by, shows the declared speed under the header (or that the head declares nothing, as the heads of older firmware do) and adds the warning `rates_declared_differ`, first of all, when two heads declare different speeds; the warnings by symptoms stay as they were. The TypeScript reader `lib/healthInfo.ts` and the judgement in `lib/busHealth.ts` are held to the same vectors as the Python modules of the shared repository, whose generated tables, vectors and texts (three new ones in the eight languages) are refreshed. Tested with the shared vectors and virtual frames; not tried against a bus with real heads.

- **The Control tab always sends to the real bus when a board is connected, and says so:** the switch that was off by default is gone; with a board connected the tab shows a "Real bus" label in the eight languages and the button puts one confirmed frame on the bus (the drill and the laser still ask twice, STOP stays, the list of commands is closed). The simulator stays for the slider and for no board. **Compatibility note:** the saved choice of the old switch is no longer read.

- **A drill or a laser that is on asks again only for a change of power over a percentage:** `src/lib/controlConfig.json` holds `power_change_reconfirm_percent` (10 by default, from 0 to 500; anything else gives 10); a change within it, up or down, goes out without asking, a bigger one asks twice as for a first start. A new setpoint of the tool that is on no longer sends the off frame of the old one after it. Tested on the host with fake frames; nothing has run against a real board.

## [0.5.1] - The page recognises a bus that mixes speeds by its symptoms, works at 1 Mbit/s and its Control tab can send real frames behind a switch that is off by default

- **The data of the frames of a firmware update is tested over generated images and records with fixed seeds:** an image of any length is put together again from its frames of eight bytes, nothing is read past the end that is given, the signature and the record are cut in frames and joined, the start and the end of the update are written big-endian and read back, and a .imgsig file is read as written or refused with an error.

- **The page recognises a bus that mixes speeds by its symptoms:** a head at another speed cannot be heard, so the health frames (`0x1B8`) that really arrive are judged (`src/lib/busHealth.ts`, the TypeScript copy of the Python module of URTC-COMMON, held to the same cases) and a warning is shown when the heads that are heard report error counters or a bus-off, or when a head named as built for 500 kbit/s is on the bus; the thresholds are read from this browser (`urtc-web-studio-bus-health`). The four texts are in the eight languages.

- **The web studio works at 1 Mbit/s, the speed of the tool heads:** the search for the speed of a bus tries 1 Mbit/s first and 500 kbit/s second (`src/lib/busRate.ts`), the bus load is counted against the `BITRATE` of the shared specification, and the texts of the analyzer and of the no-response error say 1 Mbit/s in the eight languages. **Compatibility note:** every board and adapter of one bus must run at the same speed (the default is now 1 Mbit/s; early boards run at 500 kbit/s), the trunk should stay under about 25 m at 1 Mbit/s with short stubs and a 120 ohm termination at each end.

- **The Control tab can hold the soldering iron setpoint and can send the drill and the laser, always behind the same switch (off by default):** a held setpoint is refreshed every 100 ms for a bounded time (30 s by default, 5 to 120) and is cut, with the off frame, on STOP, when the time is up, when the window loses focus, when the tab is left, when the connection is lost, when the switch is turned off and when the page closes. The drill (speed as the byte of the firmware, clockwise) and the laser (power as the byte of the firmware, interlock set) are one confirmed frame each, with two confirmations (the second with an explicit text), limits checked and no refresh; STOP is always visible and sends the off frame of the tool. Tested without a board; nothing has been sent to a real one.

- **The shared document policy check is refreshed:** `tools/_doc_policy.py` and `tools/ci_validate.py` are the current copies, which also fail when a build script changes a version and when a script switches into a virtual environment instead of running its python directly.

- **The Control tab can send one real frame, behind a switch that is off by default:** "Allow sending real frames from this tab" (kept in this browser) shows a button, with a board connected, that sends the soldering iron setpoint; a value outside the limits of the tool is refused, the other tools say they have no single frame to send from this tab, and every frame asks for its own confirmation. With the switch off the tab only simulates and nothing reaches the bus. 18 tests; the texts are in the eight languages. Nothing has been sent to a real board.

- **The panels that take the shared tool context are memoized too:** the global controls, the expansion board, F-RAM, self-test, bus monitor and custom frame panels, the black box, optional functions, PID and thermal view panels, the panel drawn from a tool profile, the trace viewer and the profile summary are drawn again only when their own state or props change, never because a frame reached the page above them (the context they receive is one stable object). A test holds each of them to being memoized and checks that a page that draws again with the same context does not draw a panel again, and does when the context or a prop changes.

- **A long CAN recording is read in a web worker:** the trace viewer reads a recording shorter than 50,000 characters at once, as before, and sends a longer one (up to the 5 MB the viewer accepts) to a module worker (`src/lib/traceWorker.ts`, served from the page itself, which the content security policy already allows), so a file of 200,000 frames no longer freezes the page while it is read; until the answer arrives the previous reading stays on screen (dimmed), and an answer for a recording that is no longer the one chosen is ignored. A browser with no workers, or a worker that fails to start or dies, falls back to reading in the page. Tested with stand-ins for the worker (answers out of order, errors, a worker that dies, one that refuses the job, stale answers, going away) and with the worker module itself.

- **The panels without props are not drawn again by every frame:** the rack bench panel and the evidence history panel are memoized, so a frame reaching the bus monitor no longer draws them; the state that decides a send, a connection or a failure is not delayed by it (the hook already hands out stable wrappers of `connect`, `disconnect`, `sendFrame`, `request` and the rest, which read the latest state through a reference).

- **Flasher Studio reads the header inside the image before it sends a frame:** an image built with the header slot sealed states its board, version, length and CRC-32 inside the file; the page refuses an image for another board, a version that differs from the file name, a length or CRC-32 that does not match, a header nobody sealed and a stamped `.urimg` file, and logs the identity it read. The reading is `src/lib/imageHeader.ts`, held to the same vectors as the Python reference and the C header.

- **The "Image header" selector is the compatibility switch for an image without the header:** accept, accept with a warning (the default) or require a header; the choice is remembered in this browser only, and a header that is there is always checked. The texts are in the eight languages.

## [0.5.0] - The Spanish texts say "grabar" and "velocidad de bus": the calques "flashear", "flasheo" and "bitrate" are replaced in the window, the guide, the Spanish README and the shared sections, with the gender of the sentence... (and 4 more changes)

- **The Spanish texts say "grabar" and "velocidad de bus":** the calques "flashear", "flasheo" and "bitrate" are replaced in the window, the guide, the Spanish README and the shared sections, with the gender of the sentence corrected, so the README names what the window shows.

- **The manifest says which version of the shared contracts it needs:** `min_common` in `urtc.project.json` is the oldest version of URTC-COMMON among the copies this repository carries, the value the updater compares with what is installed (a warning only). `tools/min_common.py` of URTC-COMMON checks it and a new copy brings it up to date.

- **The Spanish, German, French and Italian READMEs show the Vite badge** that the English, Portuguese, Japanese and Chinese ones already had.

- **The copy of the CAN identifiers and vectors is refreshed:** the shared tables now list `0x1BC` (ask for the crash record) and `0x1BD` (the six frames of the record), the identifiers a firmware built with the crash capture answers; this program neither sends nor reads them.

- **The copy of the firmware file names is refreshed:** the table of the files that travel with an image now includes the signature record (`.imgsig`), and the tests check that it is listed, that no suffix is taken for an image, every board and kind, and the names that are refused. The vitest count is 1357.

## [0.4.9] - Both signing keys are shown while a rotation is in progress: before an update the page asks the bootloader which keys it trusts (0x7EA operation 05), writes both fingerprints and the minutes left in the flasher log, accepts an... (and 2 more changes)

- **Both signing keys are shown while a rotation is in progress:** before an update the page asks the bootloader which keys it trusts (`0x7EA` operation `05`), writes both fingerprints and the minutes left in the flasher log, accepts an image signed with either of them and warns when it uses the previous one; a revoked current key is said too. Ambiguous answers count as no data. Texts in the eight languages.

- **The copy of the CAN identifiers and of the conformance vectors is refreshed:** it now includes the key rotation status frames (operation `05` of `0x7EA` and its seven-byte answer on `0x7EB`). Nothing in this program sends or needs them yet.

- **The repository check compares the manifest with what can be computed:** `tools/ci_validate.py` now also runs the shared `tools/sync_manifests.py` offline, which compares the shipped version, the newest released heading of this changelog, the presence of tests and the claimed level of evidence with the manifest. It is part of the shared set of tools, so the copy is pinned by the lock.

## [0.4.8] - The Flasher page says when the bundled application is not the one of the newest release: from the list of the GitHub release that the page already reads (no extra request), compareBundledApplications finds the main or slave... (and 2 more changes)

- **The Flasher page says when the bundled application is not the one of the newest release:** from the list of the GitHub release that the page already reads (no extra request), `compareBundledApplications` finds the main or slave application whose bundled version is lower than the release (or higher: a test build) and the page shows one line for each, in the eight languages (`flasher.bundled_older`, `flasher.bundled_newer`). Versions are compared number by number.
- **The firmware step reads the official release and nothing else:** `npm run sync-firmware` takes GitHub's "latest" release of URTC (an official release exists now), and the fallback to a release named in a `firmware-release.json` file is gone together with its reader (`pinnedTag`) and its tests; a release is chosen with `--tag`, a local build with a folder argument. The bundled names in `src/lib/bundledFirmware.ts` are the four images of that release.
- **The key check before the transfer uses the key named by the signature record:** the first eight bytes of the `.imgsig` of the image are the fingerprint of the key that signed it, so they are compared with the one the bootloader publishes and win over the key of an older manifest; an image with a record and no key in its manifest is now compared too.

## [0.4.7] - An official release synchronizes without hmacsha256: an application image whose .imgsig record is valid in shape is accepted with a manifest that has no hmacsha256 (the images of the current generation of bootloaders are... (and 3 more changes)

- **An official release synchronizes without `hmac_sha256`:** an application image whose `.imgsig` record is valid in shape is accepted with a manifest that has no `hmac_sha256` (the images of the current generation of bootloaders are signed with the Ed25519 record and carry no HMAC); the HMAC is still required for a set of the earlier generation that has no record, a corrupt record is refused, and `--require-official` now also requires the record of each application image. The tests of the bundled set and of the sync check the record first and the HMAC only when there is no record; new tests for a set with the record and without the HMAC (accepted), without either (refused) and with a corrupt record (refused), and the list of bundled images follows the newest official release (main application 0.4.5, slave application 0.2.9, main bootloader 0.4.7, slave bootloader 0.3.1).
- **The list of bundled images follows the newest official release:** `src/lib/bundledFirmware.ts` names the images that the sync script downloaded from the release (main application 0.4.4, slave application 0.2.8, main bootloader 0.4.6, slave bootloader 0.3.0) instead of the ones of an older set.
- **The components that need a DOM are tested:** `jsdom` (version 26, which runs on the Node 20 of the CI) and Testing Library join the development dependencies, and `src/components/domComponents.test.tsx` renders the confirmation dialog (focus on Cancel, answers true only on Confirm, false on Cancel, Escape and a click outside) and the sidebar in a simulated page, and `GeneratedToolPanel.dom.test.tsx` drives the generated tool panels the way a person does (a reading that follows a frame, a button that sends the values of its controls, a value held to its range, a question to the board, the thermal picture pulled chunk by chunk, a repeated command that waits for the confirmation and sends the off frame when it ends).
- **The coverage floors follow what is measured:** statements and lines 96 %, functions 95 %, branches 92 % (measured: 96.2 % of statements, 97.4 % of lines, 96.4 % of functions, 92.9 % of branches). The generated protocol module is now tested as a whole: every builder is checked against its parser and the generic encoder (range, defined values, fixed bytes, two's complement, length rules), together with the version helpers and the multinode identifiers; the sidebar buttons, the section, field, keepalive checkbox and live graph of the tester screens and `safeInt` have tests too.

## [0.4.6] - The full build check compiles only on CI or when allowed: tools/buildtest.py prints BUILDTEST=SKIPPED (exit status 2) for the stacks that compile unless it runs on a CI runner or ALLOWLOCALBUILD=1 says so; the light check is... (and 9 more changes)

- **The full build check compiles only on CI or when allowed:** `tools/build_test.py` prints `BUILD_TEST=SKIPPED` (exit status 2) for the stacks that compile unless it runs on a CI runner or `ALLOW_LOCAL_BUILD=1` says so; the light check is not locked.

- **The "At a glance" section of the eight READMEs follows the data of the documentation hub** (the number of tests).
- **The checks of the built page no longer depend on the GitHub API:** the end-to-end checks answer the request for the newest firmware release themselves, because an unauthenticated runner is now and then answered 403 and the browser logs that as an error, which failed the check of the console. The copy of the shared identifiers follows the new frames of the bootloader (`0x7EE`, `0x7EF`).
- **The copy of the shared protocol and vectors is refreshed:** the identifiers file, the tool profiles and the conformance vectors follow the shared repository (the new `0x1BB` frame of the board and the digest register of the expansion slave).
- **The build check of the repository is one text for the whole family, with a light mode that CI runs:** `tools/build_test.py` is the same file in every repository of the family (taken from the shared set); what used to differ between its seven variants is data in an optional `tools/build_test.json`. `python tools/build_test.py --check` looks at the manifest, the stack and the files the full check needs and compiles the Python sources, builds and runs nothing, and the baseline step of the workflow now runs it.
- **The five last tool screens are drawn from the profile too:** the soldering iron (heater, wire feeder with the query of its position, reset), the 3D printer (nozzle and extruder in one frame, layer fan, hotend fan), the scan probe (impact counter and time of the last one), the flying probe (passive reading, ADS1115 configuration word, trigger and result) and the thermal inspection (capture, status, the picture pulled in chunks) have no screen of their own any more. The generic panel learns the answer to a request (`query`, with `auto` on connect), the picture in chunks (`image`), a hexadecimal field that disables its button while the word is invalid, event counters, a repeat interval of its own and the first argument held at 0 while the repeated command is off (a one-off extruder move never arms the heater); `lib/toolPanelView.ts` holds the decoding (signed or unsigned, 1, 2 or 4 bytes), the names of the statuses and the colours of the picture, and `GeneratedToolPanel.test.tsx` and `toolPanelView.test.ts` cover them. The two fan sections have their own titles in the eight languages.
- **The bundled images come with their signature records:** `scripts/sync-firmware.mjs` downloads `<image>.imgsig` (and its release signature) of each application image when the release has it, checks that it is a record (152 hexadecimal digits on one line), copies it to `public/firmware/` next to the image, and with the new option `--require-record` refuses a set that lacks one. Without the option a release published before the records (an older one) is still accepted. Tests for both paths.
- **The README files describe what the bootloaders check now:** the main-board bootloader verifies an Ed25519 record against a table of public keys and holds no secret, the expansion-slave bootloader checks a plain SHA-256 and installs only an image that the main board confirms; the HMAC of the manifest is described as what bootloaders of the earlier generation check. Eight languages.
- **The panels of the tools are drawn from their profile:** the controls, readings and commands of the drill, the AOI ring, the laser, the electromagnet, the spot and ultrasonic welders, the UV light, the hot air station, paste jetting, the vacuum pickup and every stepper move (the crimping actuator included) are no longer a screen written for each tool: `GeneratedToolPanel` draws them from the `panel` of the tool in the shared specification, with the same texts, ranges, confirmations and repeated commands as before. The frame builders a profile may name are listed in `src/lib/toolPanelView.ts` and a test holds the ranges to the limits of the studio. The soldering iron, the 3D printer, the scan probe, the flying probe and the thermal camera keep their own screens. 15 new tests; the copy of the shared tool table is refreshed.
- **The signature record goes to the board with the image:** the flasher reads `<image>.imgsig` (152 hexadecimal digits: the 76-byte Ed25519 record), picked together with a browsed image, downloaded from the GitHub release next to the image, or served from `/firmware/`, and sends it in 11 frames, `0x7EC` to the main-board bootloader and `0x21A` to the expansion slave (through the main board, which verifies it and confirms the image). The frames `0x212` to the slave carry the SHA-256 of the image computed in the page, because the slave bootloader holds no key any more; an image without a record is refused for the slave before any frame is sent, a file that is not a record is an error, and with a record the page no longer asks for a signing key (the HMAC chunks are only sent when the image has a published HMAC, for bootloaders of the earlier generation). Eight messages in the eight languages, tests of the frames and of the file reader, and the copy of URTC-COMMON refreshed. The bundled images and the sync script still need the `.imgsig` of each image from the release.

## [0.4.5] - The check of the signing key reads the fingerprint from 0x7ED, the trace viewer tells layers of the same length apart by their fixed bytes and the README shows screenshots of the studio

- **The screenshots of the README are listed in `docs/screenshots.json`:** each picture has a short name and a caption in the eight languages, the README section is written from that file, and `tools/capture_screenshots.py` takes the pictures again without opening a window on the desktop.
- **The signing key is checked before the transfer:** a bootloader that publishes the fingerprint of the signing key it accepts (its identifier travels on `0x7ED`, see below) is compared with the `signing_key_id` of the image manifest before anything is erased, and a difference is logged. A new option in the Flasher, off by default, refuses the update instead. A bootloader or a manifest without the fingerprint is never a mismatch. Tried against a simulated bus only; no bootloader publishes the fingerprint yet.
- **The key check reads the fingerprint where a bootloader can send it:** the check that compares the signing key a bootloader accepts with the key of the image read a `0x7FA` frame of eleven bytes, which cannot exist on a classic CAN frame (eight data bytes at most), so it never worked. It now reads the eight bytes of `0x7ED`, sent right after the answer to the version query; `0x7FA` is read only at its three bytes.
- **A bootloader without the fingerprint gives no data:** an older bootloader, one without a key, an application, a frame of the wrong length or several heads that answer with different keys give "unknown" (the log says that the key is not compared), never a difference and never an error; the option to refuse an update on a mismatch is unchanged.
- **The bus trace tells the operations of the addressing apart:** several layouts of one identifier and one length (the operations of `0x7EA`, the answers of `0x7EB`) are chosen by the fixed bytes they start with; `0x7FA` of any length other than three is marked as not fitting.
- **Copies of the shared specification refreshed:** the identifiers `0x7EA` to `0x7ED`, the conformance vectors and the new line of the log in the eight languages.

## [0.4.4] - The summary of each tool in the Tester Studio is written from its profile and the rows of the raw bus monitor are memoized and measured

- **The summary of the tool in the Tester Studio is written from its profile:** the panel above the controls of the active tool (hero metric and range, watchdog, pins, firmware capabilities) is generated from the tool profiles of the shared specification, with the wording of the Tool Catalog in the eight languages, and the choice between the plain stepper panel and the panel without a CAN handler now follows the kind each profile declares instead of a list kept by hand.
- **The rows of the raw bus monitor are memoized and measured:** a logged frame never changes, so a new frame draws one row instead of up to 500; drawing the 500 rows from scratch takes about 130 ms in a cold test run (100 rows: about 20 ms), which is why the list is not virtualized.

## [0.4.3] - The CI runs the static checks of the Python of the repository

- **The CI runs the static checks of the Python of the repository:** `ruff` (pinned) over the tools and the build scripts, with the same rules as the rest of the family (unused names, exception chaining, syntax), in the new `ruff.toml`. The type check of the page stays `tsc` (`npm run lint`).

## [0.4.2] - A list of trusted keys in the Evidence tab that can be saved to and read from a file, so the evidence says who signed it

- **The list of trusted keys can be saved as a file and added from a file:** "Save the list (JSON file)" writes `{ "format": "urtc-trusted-keys/1", "keys": { alias: public key } }`, and "Add keys from a file (JSON)" reads one back. The reading is strict and all or nothing: a file that is too big (64 KB), not JSON, of another format or with other fields, empty, with more than 200 keys, or with a single entry that is not an alias and a 64-digit public key is refused whole, with the reason and how many entries were wrong (never their values), and nothing is added; an accepted file adds its keys, and an imported alias replaces the same alias. Public keys only. The texts are in the eight languages (Portuguese of Portugal); unit tests hold every refusal and an end-to-end check saves, imports and refuses.

- **The Evidence tab keeps a list of trusted keys:** a box under "Trusted keys" takes one `alias=public key` per line (64 hexadecimal digits; an alias is 1 to 40 letters, digits, spaces or `._@-`, the same rules as the common code). Only public keys are kept, in this browser's storage and nowhere else (a line that is not a public key is left out, counted and never written; a browser that will not keep the list says so). With a list, a good signature shows as "signed by <alias>" when its key is listed and "valid signature, unknown key" when it is not (that only warns); a signature that fails, a record that fails its own check and a record that is not signed are never changed by the list. The texts are in the eight languages (Portuguese of Portugal); unit tests hold the reading of the list, the storage and the states, and an end-to-end check signs nothing but reads a record signed in Python.

## [0.4.1] - The table of the trace viewer is virtualized and reachable by keyboard, the viewer reads more formats (candump and JSONL) and the Evidence tab checks the optional signature of a record

- **The table of the trace viewer is virtualized:** only the rows in view (and a few more above and below) are drawn, each with a fixed height, so a selection of up to 200,000 frames scrolls without freezing the page; the old limit of 1,000 drawn rows is gone (the downloads always held the whole selection). The table takes the keyboard (arrow keys, Page Up, Page Down, Home, End), says its size and the position of every row to a screen reader, announces the chosen row, and its column headers are buttons that sort. A test holds the reading, filtering and sorting of 100,000 frames to a few seconds, and an end-to-end check in a real browser draws 30,000 frames and moves through them with the keyboard.
- **The trace viewer reads more formats:** the log of `candump -L` (and the screen format with `-ta`), JSON lines with the keys of its own JSON export, and that export itself as a document. A remote frame, a CAN FD frame, an extended identifier, a line without a time, a JSON line that is not a frame and a line of another format than the first frame are counted and listed with the reason, never hidden. `docs/TRACE_VIEWER.md` documents each format and its limits.
- **The Evidence tab accepts the optional signature of a record:** a record signed with `record_signing` (Ed25519 over its digest) is no longer listed as not valid because of the extra field; its digest is unchanged, the signature is checked in the page (WebCrypto) and the list says whether it matches, does not match or could not be checked in this browser. A record that fails its own check is never shown as validly signed.

## [0.4.0] - The trace viewer reads the reply of the rack on 0x261 with no setting and a CAN Traces tab joins the Tester Studio

- **The trace viewer reads the reply of the rack on `0x261` with no setting:** the specification fixes that identifier for it, so the box of identifiers of rack replies is no longer needed; it moves under **Advanced** as "Other identifiers of rack replies" (empty by default, for a trace recorded with a bench that used another identifier). The texts are in the eight languages (Portuguese of Portugal), the shared protocol copy and the conformance vectors carry the rack frames, and tests cover every reason, the malformed frames and the neighbouring identifiers.
- **A CAN Traces tab in the Tester Studio:** it opens a recorded trace (`.trc` or `.asc`, the formats the studio writes) and names every frame with the layouts of the common specification, including the multinode frames and the free tool mode (`0x1A2`, `0x1A3`); it marks refusals (a failed verification, an invalid free tool answer, the refusal of a rack reply on the identifier the person names) and faults, and the frames that are too short, duplicated, out of order or after a long silence (the limits are boxes of the page). The table filters by identifier, type, direction, node, result, mark, time range and text, sorts on every column, shows a timeline, and the selection is saved as CSV or JSON with the same bytes every time (a text cell a spreadsheet could read as a formula is quoted). The file is read in the page, nothing is uploaded, nothing in it is run, a file over 5 MB is not read and frames after the 200,000th are counted and left out; the page is in the eight languages. `docs/TRACE_VIEWER.md` describes it; 166 new unit tests (against the vectors of the specification) and two end-to-end checks hold it.

## [0.3.9] - A history of the evidence in the tester, the frames of the remaining panels and of the firmware update built by pure functions with tests, a rack bench that reads the answer of the rack and the names of Chinese and Japanese in their own language

- **The lights of Project status follow the evidence of the manifest:** the manifest says how far the repository has been shown to work (`evidence`: `host-test`, `simulator`, `bench` or `field`) and the validator fails when a light is above what that evidence and the maturity allow (`tools/status_lights.py`), so a green that never ran on real hardware cannot come back.
- **A history of the evidence in the tester:** the new Evidence tab reads the records (`urtc-evidence/1`) that the flasher, the tester and the updater write, from the files the person chooses (nothing is uploaded), checks each one with the same rules and the same digest as the common code (a test holds the digest to the value Python computes), and lists them newest first with filters for the kind, the outcome and a text, a summary, the problem of every record that is not valid and a CSV download; the page is in the eight languages.
- **The frames of the remaining panels and of the firmware update are built by pure functions with tests:** the status LED and ring (`statusLedCommand`), the SPI passthrough, the write of the optional functions, the nozzle and extruder frame of the 3D printer head, the weld pulse and the stepper moves live in `toolFrames.ts`, and the update frames (START_UPDATE, the four signature chunks, the image data frames and END_UPDATE) in the new `flashFrames.ts`; the panels and the update hook use them, a value that does not fit its field is brought to the nearest one that does, and 11 new tests hold the bytes.
- **The rack bench reads the answer of the rack:** the simulated rack answers every order with its reply frame (an acknowledgement, or a refusal with the reason), `rackSim.ts` writes and reads that frame (`encodeRackReply`, `parseRackReply`), the bench panel says the reason in the language of the page (eight languages), a command held back for coming too soon is now a refusal with its reason as in the firmware, and the shared scenarios check the reply of every step byte for byte.

- **The names of Chinese and Japanese in the language list are written in their own language** in Spanish, German, French, Italian and Portuguese (Portugal), like the other languages of the list.

## [0.3.8] - The frames of the tools in one place, the firmware file names from the spec and the universal README

- **The name of a firmware image is read with the shared rule:** the list of images of a release and the check of which image fits which board take the board, the kind and the sidecar names from `generated/firmwareNames.ts` (written from the same specification as the other programs) instead of a pattern of their own; a test covers the rule.
- **The commands of the tool panels are built by pure functions:** `src/lib/toolFrames.ts` makes the data bytes of the soldering iron, drill, inspection ring, laser, fan, UV lamp, electromagnet, hot air and paste jetting commands (and their stop frames), keeping every value inside its field instead of wrapping it around, and the panels call them instead of building the bytes inline; each one has a test with the expected bytes.
- **Related Projects lists the URTC family:** the section names the repositories of URTC by group, each with one short line about what it is for, and, in one short line each, the sister projects (independent ecosystems of the same author that share the base and the tools), in the eight languages. It no longer says that URTC is part of another ecosystem.
- **The README follows the universal layout in the eight languages:** the sections are in the fixed order with the fixed names, the Architecture and the Repository Structure are drawn from `docs/architecture.json` and `docs/structure.json`, the checks and confirmations moved to Security & Safety, the hardware and the frame validation to Interfaces, and the sections for role, testing and roadmap are new. The annotated tree of the source files is now `docs/SOURCE_MAP.md`.
- **The layout of the README is checked in the CI:** the validator runs `tools/universal_readme_check.py` and lists, as a warning, what differs from the universal layout of the README.
- **Project status is the second section of the README,** right after At a glance, in the eight languages.
- **The full CI runs every night:** a scheduled workflow runs the complete baseline again on the default branch and opens (or updates) one issue when it fails, so a change in a runner image, a toolchain or a pinned dependency is found the next day instead of with the next unrelated change. The workflow also starts when the firmware repository announces a new release of its images.
- **The names this app gives to CAN identifiers are listed and held by a test:** the 15 identifiers called by another name than the shared one (for example the printer ones with a `3DP` prefix) are in one table, `CAN_NAME_ALIASES`, and a test fails when a name is changed without being listed, points at an identifier that does not exist, or carries another value. The number of tests is current (577).

## [0.3.7] - Filter of the Raw Bus Monitor and the Studio works offline and can be installed

### Firmware and protocol

- **Filter of the Raw Bus Monitor:** the monitor can show only the IDs typed in a box (hex, separated by spaces or commas, `0x` allowed, nothing readable means all) and, with a check box, only the frames whose data changed since the last frame of the same ID; the rate and the load keep counting every frame. 2 texts in the eight languages, the rules in `src/lib/frameFilter.ts` (7 tests) and two end-to-end checks.
- **End-to-end checks in a real browser:** `npm run test:e2e` (Playwright, Chromium) builds the site, serves it on this machine and drives it: the tabs without an error, no violation of the content security policy, the eight languages and the remembered one, the manifest and its icon, the reload with the network switched off, the bundled firmware and `version.json` offline, the thermal counters history, the saved session, the filter of the bus monitor and a whole CAN-OTA update of the main board against a modelled bootloader (a good image, one the bootloader refuses at the end, an image that is not an application, a manifest of the other board). A board is modelled behind a fake `navigator.serial` (`e2e/support/fakeBoard.ts`: the version, the active tool, the thermal counters and the bootloader conversation); no hardware is needed. The CI installs the browser and runs them after the build and keeps the traces of a failed run.
- **Thermal counters over time:** the Black Box panel can read the lifetime thermal counters again every 10 s, 30 s, 1 min or 5 min (off until chosen); every reading goes into a history kept in the browser that draws the hours of the heater and the faults over time (with a mark where the count went up), shows how many faults were added, can be downloaded as CSV and cleared, and starts again when a counter goes down (another board). 10 texts in the eight languages and 10 tests (`src/lib/thermalHistory.test.ts`).
- **A saved session that can be checked:** the Raw Bus Monitor saves the frames as a `.log` and a `.json` record that names the log by its SHA-256 and its size, in the same format as the desktop Tester (`log_file`, `log_sha256`, `log_bytes` and the context, keys sorted, byte for byte what its `session_manifest` writes); **Check a saved session** takes a record and its log and says whether they belong together, or that the file is not a record. It shows that a log was not edited; it is not a signature. 9 texts in the eight languages and 7 tests, one of them against the bytes the Python code writes.
- **The lifetime thermal counters in the fault recorder panel:** a button asks the board for `0x1AA` and shows the thermal runaway faults it ever had, the hours its heater was on, the last fault by name and, when the F-RAM does not answer, that the numbers are RAM-only since the last boot; a board from before the counters is told so. The decoding is `src/lib/thermalStats.ts`, held by vitest to the frames the shared code builds; the texts are in the eight languages.
- **The whole version of the slave application:** the Connected Board panel shows `v0.2.4` where it showed `v0.?.4`, from the low byte of the minor number that the master now sends in a third byte of `0x222`; the hint of the field says where the number comes from, in the eight languages, and the vitest cases include the new vectors of the shared code.
- **A window for several tool heads on one bus:** the **Heads** button of the header opens a window (`NodePickerDialog`, rules in `src/lib/nodePicker.ts`, the same as the flasher and the tester carry in Python and held to the same vectors) that finds the heads, lists each with its address, tool and serial number and a state written in words (ready, selected, address conflict, fault latched, in its bootloader, lost), asks for a confirmation before it selects one and sends nothing to a head until it has confirmed; while several heads are on the bus `sendFrame` refuses a single-head frame until one is selected and confirmed (the frames of the extension itself pass). The multinode extension of the firmware is off by default: with it off, or with one head, nothing is found and everything is sent as before, and the window says whether the head reports the extension as on, off or saved for the next power-up. If the selected head is lost the window shows why and, by default, every head is put in its safe state (a checkbox, kept in the browser, switches that off after asking). Texts in the eight languages, a README section, tests in Vitest against a model of the bus (`src/lib/multinodeSim.ts`). Tried against that model only, not against boards.
- **The version of the slave application in Flasher Studio:** the "Connected Board" panel reads the version register of the slave application through the master (`0x221`, and the patch in its `0x222` companion) and shows `v0.?.5` (the minor number is not in the answer, so it shows as `?`; no patch for a slave application from before the field). Vitest runs the shared vectors.
- **Rack bench: minimum interval between commands:** the simulated rack holds back a command for a tool sent less than the configured interval after the previous one (20 ms by default, 0 = off), as the rack firmware does; a safe state and a retransmission are never held back. The option is in the rack bench, in the eight languages.
- **Black Box viewer:** the Black Box tab draws the measured temperature and the setpoint of the recorded seconds with a line where the error flag first shows, and opens a record saved earlier (the JSON or CSV the tab writes) with no board connected; a file that is not a record, has a value out of range, a fault code that does not exist or more than 67 samples is refused with the reason. 9 texts in the eight languages and 10 tests (every shared vector round-trips through JSON and CSV).
- **Replay of a recorded trace:** the CAN Bus Protocol Analyzer tab opens a `.trc` or `.asc` file (also the ones the Raw Bus Monitor exports) and plays its received frames into the log and the panels with no board, from 0.25x to 10x, paused, stopped or in a loop; a long silence of the recording is cut to two seconds. The frames carry a REPLAY badge, a line the recording tool itself transmitted is not played, a replayed frame never reaches the request / answer router (a recording cannot answer something the page just sent), it is left out of the board export, and the replay pauses by itself while a board is connected. A trace of more than 20 MB or with no received frame is refused with a message. The texts are in the eight languages (15 keys) and the parser and the player have 13 tests with a clock moved by hand.
- **The rack simulator speaks frame version 2:** the temperature of the pre-heat command is two bytes, big-endian, like every other multi-byte value of the family, and `rackSim.ts` carries version 2, so a version 1 frame is refused as an unsupported version. The copy of the rack vectors from URTC-COMMON (frames, command checks, CAN data and link scenarios) was written again for the new layout and the tests pass against it.

### Programs and windows

- **The Studio works offline and can be installed:** the build writes a service worker (`sw.js`, from `scripts/sw.template.js`) and the page has a web app manifest. After the first visit over https or on localhost the browser keeps the page, every script, style and font and the firmware bundled with its signatures; the header says **Works offline**, and with the network gone the Studio reloads from the copy and says **Offline** (also the tabs that are loaded when first opened). The page and the firmware manifest are asked from the network first, everything else from the copy first; `version.json` and `sw.js` are never answered from the copy, so a newer Studio is still noticed. A new worker waits for the open tabs to close before it takes over (a flash or a bench session is never swapped under the person) and then removes the copies of earlier versions. Where the browser offers it an **Install** button installs the Studio as an application. The content security policy gains `worker-src 'self'` (page and `public/_headers`), and `public/_headers` sends `no-cache` for the worker and the manifest and `no-store` for `version.json`. 6 texts in the eight languages; the rules are tested in `src/lib/pwa.test.ts`, the build in `src/lib/serviceWorkerBuild.ts` and the worker itself, run against a model of the caches and the network, in `src/lib/serviceWorker.test.ts`.
- **GitHub Pages is switched off until the owner turns it on, and can only publish an official release:** both jobs of `pages.yml` run only when the repository variable `URTC_PAGES_ENABLED` is `true`; the firmware step is `sync-firmware --require-official`, which takes the newest official release only (no pre-release, no fallback tag, no local folder), refuses any file without a valid release signature and any application image not built with a production key, so the published page cannot carry development-key images (the bench notice is no longer set for it). `tests` cover the new option and the gate; `docs/BUILD_AND_RUN.md` and the eight READMEs say how to turn it on.
- **Notice of a newer version:** the build writes `version.json` (name and version of package.json) next to the page, and the built page compares it with its own version once when it opens, over the same origin only, with no cache and a five second limit. When a higher version is being served it says so with a Reload button; nothing reloads by itself (a reload in the middle of a flash would be harmful), an equal or older version, a missing file, a file of another application or no network say nothing, and a page opened from disk does not ask. 2 texts in the eight languages and 7 tests.

### Tests, builds and checks

- **The language files are generated** from the catalog of texts of URTC-COMMON (`tools/i18n_generate.py sync`), with a lock (`urtc_i18n.lock.json`) and a test of this program (`src/locales/generated.test.ts`) that fails when a generated file is edited by hand; a text the glossary names is a reference to it. The eight files keep the order of the English one; no text changes.
- **Texts the other programs also say follow the shared glossary of URTC-COMMON:** 7 strings changed to say what the flasher and the tester say - Italian `Pulisci` for Clear and `Ciclo di lavoro (%)`, Chinese `通电` for Energize, `Falló la actualización` / `Falhou a atualização`, and the heater PID in Japanese. The glossary names each shared phrase once in the eight languages and the nightly comparison checks the programs against it.
- The tests run with a coverage floor (`npm run test:coverage`, used by the CI): 26 percent of the lines and statements, 27 of the functions and 85 of the branches, about eight points under what is measured today (34, 35 and 93; the screens are not exercised by the unit tests).

### Documentation

- **The README files carry sections written once in URTC-COMMON:** "Compatibility", in the eight languages, between marker comments before the license heading (`tools/readme_sections.py` of URTC-COMMON writes and checks them; the rest of each README is hand-written as before).

## [0.3.6] - Heater PID panel in the web studio

- **Heater PID panel (in the Optional Functions tab):** reads the state of the heater PID of the firmware (`0x1B9` / `0x1BA`: the gains in force, the state and the output of the last cycle), stores gains from 0 to 600 and starts or aborts the relay autotune, with its texts in the eight languages (15 new keys). Storing gains and starting the autotune ask for a confirmation, aborting does not; a gain that is not a number from 0 to 600 is refused before anything is sent, and `0x1B9` typed by hand in the custom frame panel now asks for a confirmation because the autotune heats. 6 new tests.

## [0.3.5] - Black box, optional functions, rack bench and thermal view tabs

- **Black Box tab**: reads the fault recorder (`0x1A8` / `0x1A9`), checks it and downloads it as CSV or JSON; it reads it by itself once for each error the board reports when the option is on (on by default, switchable in the tab).
- **Optional Functions tab**: queries and writes the optional firmware functions (`0x1AE` / `0x1AF`) after a confirmation.
- **Rack Bench tab**: a simulation of the tool rack in the page, with the identity of each head (type and serial number), and the download of the status as JSON.
- **Thermal View tab**: the thermal inspection image in false colour, read from the board or, marked as simulated, from a synthetic image.
- The tool catalog is generated from the shared tool profiles of URTC-COMMON instead of being typed in the app; the shared vectors of the fault recorder, the rack and the false colour are reproduced by new tests.
- The README lists URTC-GATEWAY, the new gateway in front of the CAN bus, among the related projects.

## [0.3.4] - Signed firmware checked in the browser, a final content policy and the shared dashboard notice

- `tools/ci_validate.py` fails when a versioned file has the name of a Windows path (a colon, the character a file system uses to store one, or a first folder named like a drive or a user profile): a path handed to WSL without translation once put build output inside a repository. The same check (`tools/_tracked_names.py`) is in every URTC repository.
- **The firmware images are no longer kept in git.** `public/firmware/` is created by `npm run sync-firmware` from the assets of the URTC releases (newest official release; while there is none, the release named in `firmware-release.json`, today the bench pre-release), verifying every digest and release signature first; the CI and the Pages build run it before the tests. A test covers the fallback to the named release (never for a tag that was asked for, never for another failure).
- **The content security policy is final**: the fonts (JetBrains Mono and Plus Jakarta Sans, Latin subset) are packaged with the app instead of loaded from Google Fonts, so `style-src` and `font-src` name only the page itself; only the style attributes that React writes are allowed inline (`style-src-attr`), and the page names no host other than the GitHub ones that serve the releases. `public/_headers` carries the same policy for hosts that can send headers, with `Permissions-Policy: serial=(self)` and every other powerful feature switched off; GitHub Pages cannot send headers, so there only the policy inside the page applies. Tests keep `_headers`, `vite.config.ts` and `index.html` in agreement. The built page was loaded in a Chromium browser (Edge, headless): it renders and reports no policy violation, and a control page with inline style and script does report them.
- The `build-test` scripts use the interpreter named by `URTC_PYTHON` (which URTC-UPDATER sets to its own) and, without it, the first `python3` or `py -3` found.
- The dashboard notice is sent only after the CI of the push finished green (`workflow_run`).
- The banner follows the animated style of the ecosystem banners, with the name, the kind and the technologies of the project.
- The rows of the CAN log are drawn once (`React.memo`): the log keeps 100 frames and a batch of new ones no longer redraws the others.
- **The page verifies the release signature in the browser** (`src/lib/releaseSignature.ts`, Ed25519 through Web Crypto, against the pinned key of the releases) before it sends the bundled image or an image of a GitHub release to a board: a signature that is not valid stops the update before any frame is sent; an image without a signature (or a browser without Ed25519) is only noted in the log, because the board still verifies its own signature. The release listing now carries each image's `.sig` asset. Messages in eight languages; tests sign with a generated key, refuse a changed name, changed bytes, another key and malformed text, check that the pinned key is the one of `scripts/sync-firmware.mjs`, and verify the real bundled images.
- The manifest declares how far the project has been shown to work (`evidence`: simulator) and `tools/ci_validate.py` checks the value.

## [0.3.3] - Follow URTC-COMMON 0.0.5 and the 0.3.8 firmware

- The 0.3.8 firmware images are bundled, and the generated identifiers and the shared vectors follow URTC-COMMON 0.0.5.

## [0.3.2] - An explicit bump command: building never changes the version

- Building no longer changes the version: build.sh and build.bat only compile, and raising the version is the explicit `python bump.py` step. A test fails if a build script runs a bump.
- Every licence statement and source header says GPL-3.0-or-later.

## [0.3.1] - GitHub Pages deployment as a bench tool

- New workflow .github/workflows/pages.yml builds the static site (type check, tests, build) and deploys it with actions/upload-pages-artifact and actions/deploy-pages; it skips the deployment, without failing, until Pages is enabled for the repository.
- The build takes its base path from URTC_BASE_PATH and the bundled firmware is fetched relative to the base, so the site works under /URTC-WEB-STUDIO/.
- The page published on GitHub Pages shows a notice, in eight languages, that it is a bench tool and that firmware images are signed with the public development key.
- The generated protocol module is synchronised with URTC-COMMON 0.0.3 (it adds the designed multinode frames; the app does not use them).
- README in eight languages and docs/BUILD_AND_RUN.md explain how the repository owner enables Pages.

## [0.3.0] - Release signatures and shared protocol constants

- scripts/sync-firmware.mjs checks the release signature (<file>.sig, Ed25519, public key pinned in the script) of every file it takes from a release or a local folder: a wrong signature is always refused, a missing one only with --allow-unsigned (a bench pre-release or a local build). Signatures that are there are copied with the files.
- src/lib/canIds.ts takes its identifiers and magic payloads from the generated module (src/lib/generated/urtcCanIds.ts, a copy of URTC-COMMON kept honest by a lock file); new tests fail when a copy is edited by hand or falls behind, and the shared conformance vectors are refreshed.
- The build and run scripts read URTC_CI as their non-interactive switch.
- The configuration field of the ADS1115 in the flying probe panel takes 1 to 4 hexadecimal digits (0x prefix allowed); anything else marks the field and disables Send instead of sending the configuration 0x0000.
- The reason the bootloader gives for a failed verification is worded in the language of the page (the eight languages) instead of in English only, for the main board and for the expansion slave; the unused English status table was removed.
- The bootloader identifiers, the magic payloads, the hardware ids and the page size of src/lib/flasher.ts are taken from the generated module like the rest of the identifiers.
- A STOP ALL button in the header (shown while connected) switches off every actuator the page keeps alive; closing the page and disconnecting already did the same. It is a software command, not an emergency stop.
- Flashing an image whose manifest says it is signed with the public development key asks for confirmation first, in the eight languages; declining leaves the board untouched.
- The critical error banner of Tester Studio names the reason of the thermal runaway guard when the board reports one (three reasons, eight languages).
- Tabs that are not on screen at start (analyzer, flasher, thermal, specs, tester) are loaded the first time they are opened, which makes the first download smaller.
- The built page declares a content security policy (scripts only from the page, connections only to itself and to GitHub); the development and preview servers listen on localhost only, since Web Serial needs https or localhost anyway. A test keeps the policy and the GitHub host the app reads from in agreement. It has not been tried in a real browser.
- The CI workflow builds the static site and no longer carries steps for stacks this repository does not have.
- .gitattributes normalizes text like the other repositories and keeps firmware images (.bin, .elf) binary and Intel HEX files byte for byte.
- LICENSE holds the full text of the GNU General Public License v3.0; the copyright notice and the license of the documentation moved to a new NOTICE file. The license is GPL-3.0-or-later everywhere: LICENSE.md, source headers, script banners, About texts and READMEs (eight languages). package.json declares the license.
- The critical error banner says, in the eight languages, that the error stays until the board is reset and that there is no reset command over CAN.

## [0.2.9] - Claims aligned with what has been tested

- Maturity is functional: nothing here has been verified on real hardware yet.
- The README (all eight languages) says that the Web Serial path has never been run against a USB-CAN adapter or a real board, describes the HMAC-SHA256 check as a shared-key check (the published images use the public development key), and no longer headlines the simulator separation and confirmations as safety.
- The build section is called Static Build instead of Production Build.

## [0.2.8] - Firmware from the GitHub release, and the firmware patch number over CAN

- **Firmware list and download follow the new distribution:** the URTC binaries are no longer files in git but assets of the GitHub release of each version, so Flasher Studio now lists the application images of the selected board from the releases API of JuanenRac/URTC (the newest release), each with its .sha256 and .manifest.json. A downloaded image must match the digest in its .sha256 file and the one GitHub lists, and the existing checks stay: stack pointer and reset handler, manifest target, a strict hmac_sha256, and the version from the manifest first and then from the file name.
- **The browser limit is handled openly:** api.github.com allows cross-origin reads, but the files themselves are served from a host that sends no CORS headers. The download goes through the asset endpoint of the API (Accept: application/octet-stream) and then browser_download_url; when the browser blocks both, the log says why, a manifest that cannot be downloaded stops the flash instead of asking for a key, and the anonymous API limit has its own message. A browsed .bin can now be picked together with its .manifest.json to use the published signature.
- **npm run sync-firmware takes its files from the release or from a folder:** with no argument it downloads the newest release, with --tag a given one, and with a folder argument it uses a local build. The sha256 against the manifest and the .sha256 file and the signature fields are checked in a temporary folder before public/firmware is touched; the optional .hex and .elf files are copied when present. The bundled firmware keeps working as before.
- **The patch number is read from the board:** the new frame 0x7E9 (side, patch, flags) is waited for at most 300 ms after 0x7F9 and 0x7FA, and the expansion slave is read with 0x217 and the extended 0x218 (application patch, bootloader minor and patch). A board that predates the patch keeps working with major.minor.
- **major.minor.patch is shown and compared:** the installed firmware, the slave and the selected image are shown with their patch, the log tells whether the image is older, equal or newer than what the board reported, and the patch takes part in the comparison only when both sides carry one.
- **The patch goes into END_UPDATE only where it is accepted:** 0x80 or the patch in the high byte of the minor field of 0x7F4 and 0x214, only towards a bootloader that announced it (flag of 0x7E9, asked once the bootloader is listening; a 5-byte 0x218 for the slave) and for a patch of 0 to 127; otherwise the legacy minor is sent unchanged. The simulator answers 0x7E9 with an unknown patch, and 0x7E9 cannot be sent from the frame injectors.
- **Documentation:** the integration contract describes where the images come from, the CORS reality and the patch rules; the READMEs in all eight languages describe the release listing, the sync modes, the new library files and the pt.json locale, and list the browser download limit under not covered yet.
- Every new text exists in all 8 languages. Tests: 158 (before 116), covering the release listing and download with fakes, the digests, the sync script, the patch frame, the minor field, the comparison rules and the version queries of both boards with and without the patch.

## [0.2.7] - Each reply belongs to its request, actuators switch off when left, the simulator is apart from the real bus and dangerous actions ask first

- **A reply is always the answer to its own request:** every query now forgets the frames kept for the answering identifier, registers its waiter before sending and accepts only a frame that arrived after the send. Self-tests, the F-RAM query, the version query, the thermal reading and the flashing steps can no longer pass or fail on an old frame.
- **Actuators are switched off when they are left behind:** unchecking Active, replacing the panel, changing tab, disconnecting or closing the page sends the tool's off command, instead of letting the firmware watchdog cut it and latch a critical error.
- **The simulator is kept apart from the real bus:** the Control, OLED and Thermal IR tabs transmit nothing and say so; their frames are marked SIM and no simulated answer is produced while a board is connected. With a board connected, only plain queries of the predefined messages are sent (with their real payload); the writes to the board configuration are no longer sent as a demonstration, and the demonstration payloads that did not match the firmware (bootloader trigger length, LED and ring bytes, SPI passthrough) are corrected.
- **Tester Studio follows the board, not the sandbox:** its tool panel and fault banner come from what the board itself reported, no panel is shown before it has answered, an invalid tool number is shown as such, and detecting the hardware shows what answered even if only one of the two replies came.
- **Dangerous actions ask for confirmation first:** laser, drill, UV curing, welding, heaters, motion, paste jetting, programming the free tool or the serial number, erasing the F-RAM and hand-typed frames that write to the board memory, enter the bootloader or move an actuator. Identifiers that only the board transmits cannot be sent from the frame injectors. A serial number outside 0 to 255 is refused instead of wrapped.
- **Less work per frame:** received frames are applied a few times per second instead of once each, the context handed to the tool panels is stable so they no longer resubscribe on every frame, and the bus load is computed from the real length of the frames.
- **The heater temperature goes to the right tool** (the hot air station or the soldering iron, according to what the board reported) instead of always the paste dispenser.
- **Trace files open in the usual CAN tools:** the exported files have the PCAN and Vector headers and times relative to the first frame, and downloads are no longer cut short by releasing the file too early. The debug bundle holds only what really crossed the bus.
- **Simulator data follows the firmware:** the drill and the UV lamp have the 250 ms watchdog, the drill shows its real pins, all seven expansion variants are offered, and the analyzer shows the real bus speed of 500 kbit/s in all eight languages.
- **Smaller fixes:** the expansion slave hardware identifier is no longer shown in green as if it were the main board, the jumper log shows the tool after the change, the port-gone path removes its listener, the framing message no longer talks about a preview pane, and the thermal reading shows its error.
- **Install and files:** the build scripts install with npm ci and the second lockfile is gone, the unused per-device state module (announced before but never connected) and the hosting-platform metadata file are removed, and .env.example no longer names a variable nothing reads.
- **Documentation:** the integration contract describes the real transport, requests, manifests and safety rules, the build notes say when the version is incremented, and the READMEs in all eight languages no longer claim full parity or a masked identifier, describe the simulator and the confirmations and list what is not covered yet.
- Every new text exists in all 8 languages. Tests: 116 (before 68), covering request/answer matching, switching off, the simulator rules, confirmations, batching, trace files, board status and the simulator data.

## [0.2.6] - Only real application images are flashed, the manifest is checked, and the panels respect the firmware limits

- **Only application images of the chosen board are offered and flashed:** the GitHub list no longer shows Intel HEX files, bootloaders or the other board image, and before anything is sent the file is checked (initial stack pointer in RAM, reset handler inside the application slot of the board), so a bootloader or a text file is refused with a clear message instead of reaching the board.
- **The manifest is checked like the desktop Flasher does:** a malformed hmac_sha256 is an error instead of being ignored, and a manifest whose component or hardware id belongs to the other board is refused.
- **No invented version:** an image without a version in its manifest or its file name is refused, instead of declaring version 1.1 to the bootloader (which made later legitimate updates look like a rollback).
- **Erasing the F-RAM happens before the board enters the bootloader**, where the running application can still do it (it was sent to the bootloader, which does not know the command).
- **A frame typed by hand is validated, not repaired:** an identifier outside 0-7FF, an invalid byte or more than 8 bytes is refused with a message instead of being masked, dropped or cut.
- **A reply is never taken from an old frame:** a frame that arrived more than one second before a request waits for it is discarded, so a self-test or a query no longer passes with a stale answer.
- **Sending without a connection fails** with a message instead of silently doing nothing (a keepalive or a button could believe the command had left).
- **Tester limits follow the firmware:** heater setpoints stop at 445 C (also in the simulator), move steps are 1 to 4294967295 and no longer wrap into another count, the motion panels have a Stop button, the AOI strobe period is in milliseconds (1 to 500) and the paste jetting pulse is at least 1 ms.
- **The drill is kept alive:** the command is resent while Active is checked, because the board stops the drill 250 ms after the last command.
- **The 3D printer nozzle Off and a one-off extruder move no longer re-arm the heater:** they send a temperature of 0 unless the heater is switched on.
- The five translations that lacked the signing texts (German, French, Italian, Japanese, Chinese) are complete, every new text exists in all 8 languages, and a test keeps the 8 files identical in keys and placeholders.
- The favicon is served in the production build, and the README asks for Node.js 20 LTS or newer.
- Tests: 68 (before 41): image and manifest checks against the real bundled firmware, hand-typed frames, stale frames, limits and language parity.

## [0.2.5] - The update of any image size works and a readback of any size is complete

- **An update of an image whose size is not a whole number of pages now completes:** the last, partial page is acknowledged by the bootloader only when the end of the update arrives, so it is no longer waited for before sending it (the official image of 73476 bytes could never be installed).
- **The start of an update waits for the bootloader to finish erasing:** the first status after the start (erasing) is no longer taken for a refusal; only the status that says it is receiving starts the transfer.
- **The last frame of the image keeps its real length** instead of being padded with zeros, which made the board count bytes that are not in the image.
- **A readback of an image whose size is not a multiple of 8 is complete:** the last frame has fewer than 8 bytes and used to make the backup fail.
- **Portuguese (Portugal) is a language of the interface**, with the same 508 texts as the others, and the README exists in Portuguese too.
- Tests: 41 (before 37): the rules for the last page and for the length of a readback frame.

## [0.2.4] - Bundled firmware 0.3.3, READMEs updated

- `public/firmware` re-synced with URTC's current build (main 0.3.3 / boot
  0.3.8, slave 0.1.9 / boot 0.2.2) via `npm run sync-firmware`.
- READMEs in all 7 languages: the "OTA signing key" section now describes
  the published-signature model (no key in the app), the manifest bullet says
  a sha256 mismatch blocks the flash, and the repository tree lists the new
  files (`firmwareSignature.ts`, `quickState.ts`, `bundledFirmware.ts`,
  `scripts/sync-firmware.mjs`).

## [0.2.3] - No signing key in the app, published signatures, real firmware

- **The HMAC signing keys are gone from `src/lib/flasher.ts`.** The URTC
  build now signs each application image and publishes `hmac_sha256` in
  `<bin>.manifest.json`; `lib/firmwareSignature.ts` (new) sends that
  published signature. An image with no published signature (a self-built
  file picked from disk) can only be flashed with a key typed in for that one
  flash - kept in memory, never stored. See URTC `docs/FIRMWARE_SIGNING.TXT`.
- **A manifest sha256 mismatch now blocks the flash** instead of only
  warning.
- **`public/firmware` holds the real URTC build** (main 0.3.2 / boot 0.3.7,
  slave 0.1.8 / boot 0.2.1) with its `.sha256`/`.manifest.json` sidecars,
  replacing stale binaries under old names (`URTC_V1.1_F303CC.bin`,
  `URTC_SLAVE_APP.bin`...). `npm run sync-firmware` (`scripts/sync-firmware.mjs`,
  new) re-copies them from URTC, verifying each sha256, and regenerates
  `lib/bundledFirmware.ts`; a test checks the bundle against its manifests.
- **`0x111` decoding** (`lib/quickState.ts`, new): firmware 0.3.2's thermal
  runaway code and reset cause are shown in the error message; 4-byte
  answers from older firmware still work.

## [0.2.2] - Device state model

- Added, as a library only, a per-device state model (offline, connecting, online, error) in which a configuration change stays pending until the device confirms it. It was never connected to the screens and has been removed.

## [0.2.1] - Unsupported-browser banner shown before connecting

- Firefox/Safari visitors used to get no in-app indication that Web Serial
  isn't available until they clicked Connect and hit a plain `alert()` from
  `useSerialCanBus.ts`. A visible banner (feature-detected via `'serial' in
  navigator`, the same real check `connect()` already used) now appears at
  the top of the app before any connection attempt, guiding the user to
  Chrome or Edge. New `app.browser_unsupported_banner` key across all 7
  languages.

## [0.2.0] - First automated test suite (Vitest) for SLCAN parsing

- Added the project's first automated test suite (Vitest): `src/lib/slcan.ts`'s
  `parseSlcanLine()` was extracted, unchanged, from `useSerialCanBus.ts`'s own
  frame-parsing logic so it can be driven directly by 16 real test cases.
  Writing them surfaced and fixed a real bug: the parsing regex was
  case-insensitive on the leading frame-type letter, so a real 29-bit
  extended-frame line (`T...`) was silently misread as a standard 11-bit
  `t` frame with a garbage ID and payload instead of being rejected. `npm
  test` is now wired into this project's own CI step (`npm test --if-present`).
- Hardened the Web Serial SLCAN path in both directions: malformed received
  identifiers, non-hex payloads, truncated payloads and impossible DLC values
  (`9`-`F`) are discarded before they can create `NaN` bytes or reach CAN
  control panels. Outbound commands now reject invalid identifiers, payload
  sizes and byte values before writing or logging them. Optional adapter
  timestamps remain accepted after a valid received payload.

## [0.1.9] - Chinese and Japanese added to the language switcher

- New `src/locales/zh.json` (Simplified Chinese) and `src/locales/ja.json`
  (Japanese) - full translation of all 503 keys, matching the coverage of
  the existing en/es/de/fr/it files. Wired into `src/i18n.ts`'s own
  `resources` map and `SUPPORTED_LANGUAGES` list, and into the language
  `<select>` in `Header.tsx`. New `language_zh`/`language_ja` keys added to
  all 5 existing locale files. Verified with a real `npm run build` (clean,
  0 errors) and a real key-parity check (503/503 keys present in both new
  files, zero gaps or extras against `en.json`).
- New `README_zho.md` / `README_jpn.md` documentation translations, plus
  the 5 existing README files' language selectors updated to link them.

## [0.1.8] - Jumper Sync on connect + Oled Reset timer overlap fix

- **Jumper Sync** - a new `useEffect` queries the real active tool over CAN
  (`0x110`) as soon as the app connects to a board, instead of assuming
  Tool ID 0 by default until the user manually changes it.
- **Oled Reset overlap** - the splash animation's `setTimeout` id is now
  saved and cleared with `clearTimeout` before starting a new one, so
  triggering "Replay Splash" again while the previous animation is still
  running no longer lets a stale timer cut the new one off partway
  through.

## Earlier history

### [0.1.x] - Automatic version bump on every build

- Added `scripts/bump-version.mjs`: a dependency-free Node script that reads
  `package.json`'s `version`, applies a base-10 carry increment (patch +1;
  past 9 it resets to 0 and minor +1; past 9 there too it resets and major
  +1 - e.g. `0.1.9` -> `0.2.0`, never `0.1.10`), and rewrites the file.
- Wired it in as the `prebuild` npm script, so it runs automatically before
  every real `npm run build` - no manual step, and it does not fire on
  `npm run dev`/`lint`/`preview`.
- Documented the scheme in `README.md` and its four translations.
- Checked for a natural place to surface this build version in the UI
  (`Header.tsx`, `App.tsx`, `TesterStudio.tsx`, `FlasherStudio.tsx`, and a
  search for any footer/About section): none exists. The only
  version-shaped UI already in the app is unrelated - the header's
  "FW v0.0/v0.1" pill is a sandbox toggle for the *simulated* tool catalog,
  and Flasher/Tester Studio's version panels show the *real connected
  board's* firmware, queried live over CAN. No new UI was invented to avoid
  conflating those with the web app's own build number.

### [0.1.0] and earlier - Project history (summarized)

- **First real session on this project.** Read the full
  source and the sibling Python tools (`URTC-FLASHER`, `URTC-TESTER`) to
  scope feature parity. Found and disclosed a real security issue (the
  OTA HMAC signing key hardcoded in the shipped JS bundle - the same
  convention the desktop tools use, but worse exposure for a web app,
  documented explicitly in the README). Fixed a real bug that would have
  double-sent every CAN-OTA frame against real hardware. Corrected stale
  local firmware filenames. Removed unused `@google/genai` and
  `tesseract.js` dependencies.
- **Full read-only review, then fixes.** Reviewed the whole
  codebase and confirmed ten findings (an oversized 8209-line `.gitignore`
  that silently failed to ignore new files, three more orphaned
  dependencies, a known `nanoid` CVE, unvalidated raw CAN frame injection,
  a watchdog `useEffect` that thrashed on every CAN frame, an unbounded
  serial receive buffer, a stale scaffold capability flag, an unclear
  distinction between the real and simulated thermal camera views, a
  hex-formatting bug, and a `waitForFrame` race condition). Fixed all of
  them same-day except the one requiring physical USB-CAN hardware
  (deferred, documented). Also restructured `README.md` to match the rest
  of the ecosystem (banner, License section, Repository Structure,
  Related Projects, Author).
- **Documentation and code consistency sweep.** Added
  `dev.bat`/`dev.sh`/`build.bat`/`build.sh`. Fixed a stale Repository
  Structure tree and an outdated Related Projects block. Removed
  historical/dated narration from source comments. Added full README
  translations (`README_spa.md`, `README_ita.md`, `README_fra.md`,
  `README_deu.md`). Did a line-by-line review of every `.ts`/`.tsx` file
  and fixed four real bugs in `useSerialCanBus.ts`: a serial port that
  could get stuck open after a failed connection handshake, a guaranteed
  `TypeError` on physical disconnect during an active read, a silent
  write failure that logged a CAN frame as sent when it never reached the
  port, and (documented, not fixed) fire-and-forget sends with no visible
  UI warning on failure.
- **Backlog review, two passes.** First pass: implemented
  SLCAN bitrate auto-detection (matching the desktop tools' algorithm
  exactly) and a native folder picker (File System Access API) for
  firmware readback, with a `<a download>` fallback. Re-confirmed several
  other backlog items still couldn't be done (no physical hardware, `bun`
  not installed, SWD/JTAG is a structural browser limitation). Second
  pass, same day: implemented the visible UI warning for failed
  fire-for-forget CAN sends (a red banner below the header, reusing the
  app's existing error-pill styling) rather than leaving communication
  failures silent.

---
