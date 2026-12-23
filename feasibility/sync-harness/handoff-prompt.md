# Claude Desktop handoff

**Before sending:** attach `<repository>\feasibility\sync-harness\index.html` to the message. In Claude Desktop's Code tab you can leave it unattached; the prompt names the path.

Copy everything below the line.

---

Create one new **private** Artifact from a test page I have already written.

**Source:** the attached `index.html`. If it is not attached and you can read my files, it is `<repository>\feasibility\sync-harness\index.html`. If you can get neither, stop and tell me; do not write a replacement.

**Rules**

1. Publish the file exactly as it is. Do not rewrite, restyle, shorten, reformat or "improve" it. If something in it has to change for it to publish or run, stop and tell me what and why.
2. Create a **new** Artifact titled "Storage Sync Test Harness". Do not edit, republish, delete or change the sharing of any existing Artifact, including any AI Flashcards prototype.
3. Keep it **private**. Do not share or publish it publicly, and do not ask me to. If it cannot be opened on my iPhone with the same account unless it is public, stop and report that.
4. Declare exactly these capabilities, with no access rules: `db` and `user`.
5. Use synthetic data only. Do not write any database records yourself; the page's buttons do that when I press them. Do not add or read other data.
6. Do not run the tests for me or report any of them as passed.

**Then report**

- The Artifact's link.
- That it is private.
- The capabilities declared and the runtime contract version used. The page was written against 0.2.111; tell me if yours differs.
- Whether what you published is byte-for-byte the file, or what differs.
- How to open it on my iPhone while signed in to the same account.
