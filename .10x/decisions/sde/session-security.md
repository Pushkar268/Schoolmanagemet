# SDE — session-security

Built: SESSION_POLICY in types; Better Auth hook + expiresIn/updateAge; web components/auto-sign-out.tsx + login notice; mobile lib/use-auto-sign-out.ts + sign-in notice. Verified in a real browser (Playwright): idle and away sign-outs reach /login with the notice and the API returns 401; a second sign-in makes the first browser 401. Tech debt: idle time is a constant, not a school setting; mobile not run on a device.
