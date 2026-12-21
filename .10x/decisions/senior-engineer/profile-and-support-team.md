# Senior engineer — profile-and-support-team

- Guard: `isSupport && school.status === 'active'` adds `support`; super admin keeps priority.
- `hasPassword`: credential account exists for the user (`account.providerId = 'credential'`).
- Support removal: set flag false then `session.deleteMany({ where: { userId } })`.
- Web password form calls `authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: true })`.
