# Support capabilities — design

**Date:** 2026-12-21 · **Feature:** `support-capabilities` · ADR-010

Ask: "edit the support users access like read, write, update, etc." and "also an option to add users". Everything else (forced password change and so on) the user will take up.

- Read everything: always, for every support user.
- Ticks per person, set by the super admin when adding and changeable any time: **Add and edit records**, **Delete records**, **Add users to schools**. Create and update share one tick because each area has one `*.manage` permission.
- Support users with **Add users** see a Users button on each school in their console (same panel as the super admin).
- Every change audited. Seed: support1 read only, support2 edit + users.
