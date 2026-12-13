CREATE TABLE IF NOT EXISTS "revoked_tokens" (
	"token_key" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
CREATE INDEX IF NOT EXISTS "idx_revoked_tokens_expires" ON "revoked_tokens" ("expires_at");
