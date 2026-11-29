ALTER TABLE "tree_member" ADD COLUMN "calendar_token" TEXT;
CREATE UNIQUE INDEX "tree_member_calendar_token_key" ON "tree_member"("calendar_token");
