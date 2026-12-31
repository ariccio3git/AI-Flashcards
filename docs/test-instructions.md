# Testing the feasibility prototype

**History, not instructions to follow.** The prototype was at `claude.ai/artifact/RoQkN852vqq5AzdoVevJwU` and was [deleted on 2026-12-30](validation.md#artifact-cleanup-227). Its code stays in `prototype/`. The public beta is a different application, and this page does not describe it. The text below is unchanged, to show how the [reported results](validation.md#manual-acceptance-user-reported) were made; tests listed as remaining there stay open.

Owner, anonymous and Free-account duplication tests were reported on 2026-12-21. What remains is listed under [Remaining validation](validation.md#remaining-validation).

Record each result in [validation.md](validation.md#coverage-by-persona) as Pass, Fail or Not Tested. "Fail" with the page's message is a useful answer: these tests exist to find out what does not work.

## Before external testing (owner)

A new artifact is private, and other personas cannot open it until you change that. This prototype was public when last checked (2026-12-21).

1. Run the owner test below first.
2. On claude.ai on the web or Claude Desktop, open the page, choose **Share**, then **Anyone with the link**. This makes the prototype public to anyone who has the link.
3. If that option is missing or greyed out, record it: it is itself a major result.
4. When testing is finished, set sharing back to **Only you**. Do **not** delete or unpublish it: that erases its stored data.

The page contains no personal data. A public page may show your name if the artifact is on your Claude profile.

## Every tester, every persona

1. Note what the **What works for you** table shows.
2. Press **Show built-in sample**, flip a card, press Next.
3. Enter a topic and press **Generate 3 cards**. If Claude asks for permission, allow it.
4. With cards showing, press **Save to Claude storage** and **Save in this browser** (skip a disabled button).
5. Reload the whole browser tab. Press each **Load** button and check the same cards return.
6. Press **Download file** (if enabled) and **Copy deck**, then paste somewhere to confirm.
7. Press **Copy test report** and send it back with your notes. It has feature results and browser type, no account details.

## Personas

| Persona | Setup | Also record | Tests |
|---|---|---|---|
| Owner | Signed in to your Pro account, desktop browser. Can run before sharing | Whether the permission prompt appeared; how long generation took | T-01, T-02, T-07 |
| Signed-out visitor | Private/incognito window, not signed in to Claude | Whether the page opens at all; any sign-in prompt | T-03, T-06, T-07 |
| Claude Free user | A different person or account on the Free plan, signed in | Any upgrade or permission message | T-04, T-06, T-10 |
| Paid Claude user | A different paid account (not yours), signed in | Same | T-05, T-10 |
| Smartphone user | Open the link in the phone browser; then, if installed, in the Claude app | Phone, OS, browser or app; anything cut off or hard to tap | T-08 |

Do not test from your own account in another browser and count it as a visitor: you are still the owner.

## Own-copy test (T-10, signed-in Free and paid)

1. Look for **Make your own** or a copy option on the shared page. Record whether one exists and its exact label.
2. If it exists, make the copy, open it, and repeat steps 3 to 5 in the copy.
3. Record whether generation and saving work in the copy, and whether any of the owner's saved cards appear there (they should not).

A copy may stay in that person's account; they can delete it afterwards.
