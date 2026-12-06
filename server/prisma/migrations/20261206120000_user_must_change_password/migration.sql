-- Stronger password policy: existing accounts must choose a compliant password once.
-- Additive only — no data loss; sessions remain valid until the user updates.
ALTER TABLE "users" ADD COLUMN "user_must_change_password" BOOLEAN NOT NULL DEFAULT false;

UPDATE "users" SET "user_must_change_password" = true;
