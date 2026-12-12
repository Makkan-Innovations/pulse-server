CREATE TABLE "password_reset_codes" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "code_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "failed_attempts" INTEGER NOT NULL DEFAULT 0,
    "reset_token_hash" TEXT,
    "reset_token_expires_at" TIMESTAMP(3),
    "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_reset_codes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "password_reset_codes_user_id_key" ON "password_reset_codes"("user_id");
CREATE INDEX "password_reset_codes_expires_at_idx" ON "password_reset_codes"("expires_at");
CREATE INDEX "password_reset_codes_reset_token_expires_at_idx" ON "password_reset_codes"("reset_token_expires_at");

ALTER TABLE "password_reset_codes"
ADD CONSTRAINT "password_reset_codes_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
