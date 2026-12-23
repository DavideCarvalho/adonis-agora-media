---
"@adonis-agora/media": patch
---

Deleting a record in the console publishes `agora:media:delete`, as `library.delete` already did. Without it, whatever follows deletions never heard of these, such as an agent that forgets what it learned from a deleted file.
