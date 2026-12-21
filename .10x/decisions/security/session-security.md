# Security — session-security

Newest session wins (no lockout). Server expiry 30 min is the backstop when the client is closed. Client sign-out calls the API so the session row is deleted, not just forgotten.
