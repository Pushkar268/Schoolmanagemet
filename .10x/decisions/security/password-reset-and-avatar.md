# Security — password-reset-and-avatar

Reset link single-use, one hour, revokes all sessions, no account enumeration. Production never logs the link. Photo: type and size validated server-side (data:image/png|jpeg|webp only), rendered via img src so no script execution.
