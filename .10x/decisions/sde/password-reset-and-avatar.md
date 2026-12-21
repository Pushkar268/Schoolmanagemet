# SDE — password-reset-and-avatar

Built: auth/mail-sender.ts (Dev/Unconfigured), reset options in auth.ts, prisma/reset-password.ts + script, validation (profileImageSchema, resetPasswordSchema), PATCH /me image, web forgot-password and reset-password pages, components/avatar.tsx, lib/use-me.ts store, photo card, headers use ProfileLink; mobile components/profile-button.tsx, Sign out moved to profile. Tech debt: no email provider; no photo upload on mobile (needs expo-image-picker).
