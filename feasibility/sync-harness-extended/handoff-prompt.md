# Claude Desktop handoff

**Before sending:** attach `<repository>\feasibility\sync-harness-extended\index.html`. In Claude Desktop's Code tab you can leave it unattached; the prompt names the path.

Copy everything below the line. The hash belongs to the file as prepared: if the file changes, recompute it (`Get-FileHash <path> -Algorithm SHA256`).

---

Create one new **private** Artifact from a test page I have already written.

**Source:** `<repository>\feasibility\sync-harness-extended\index.html` (or the attached `index.html`).
Expected size: 60,482 bytes. Expected SHA-256: `dde84e361ab50a3c1e6f53fe0eb98bdfd9bf5722d576dac5235700c86c5a9fd2`.
Check both before publishing. If you cannot get the file, or either differs, stop and tell me. Do not write a replacement.

**Rules**

1. Publish the file exactly as it is, from disk if you can, so that its contents are not retyped. Do not rewrite, restyle, shorten, reformat, add to or "improve" it, including adding scripts or meta tags. Leave the source file unchanged. If something must change for it to publish or run, stop and tell me what and why.
2. Create a **new** Artifact titled "Extended Storage Sync Test Harness". Do not edit, republish, delete, re-declare or change the sharing of any existing Artifact, including "Storage Sync Test Harness" and any AI Flashcards prototype.
3. Keep it **private, owner only**. Do not share it or publish it publicly, and do not ask me to. If my iPhone, on the same account, cannot open it unless it is public, stop and report that.
4. Declare exactly these capabilities, with no access rules: `db` and `user`.
5. Runtime contract: the page was written for **0.2.111**. Use it. If it is not available, or the current contract differs and you cannot select 0.2.111, stop before publishing and tell me.
6. Do not write, read, change or delete any database record yourself. Do not open the page to press its buttons. Do not run any test or report one as passed.
7. Do not commit, push or change anything in the repository.

**Then report**

- The Artifact's link and version.
- That it is private.
- The declared capabilities and runtime contract, read back from the Artifact.
- Verification of the source: read the published page back and say whether it is byte-for-byte the file, or exactly what differs.
- How to open it on my iPhone while signed in to the same account.
