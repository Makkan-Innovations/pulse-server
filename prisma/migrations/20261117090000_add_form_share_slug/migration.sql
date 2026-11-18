ALTER TABLE "forms" ADD COLUMN "share_slug" TEXT;
CREATE UNIQUE INDEX "forms_share_slug_key" ON "forms"("share_slug");