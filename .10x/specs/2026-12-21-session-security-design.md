# Session security — design

**Date:** 2026-12-21 · ADR-011

Ask: sign out when the system is locked; no multiple sign-ins for any user; idle timeout 2 minutes by default.

- New sign-in ends all other sessions of that person (every role).
- Web and mobile: signed out after 2 minutes without activity; 30 seconds after the screen is locked or the app is out of sight / in the background.
- API: sessions end after 30 minutes without a request.
- Sign-in screens say why the person was signed out.
