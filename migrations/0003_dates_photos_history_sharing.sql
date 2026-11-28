-- Birth and death become partial calendar dates ("YYYY", "YYYY-MM", "YYYY-MM-DD").
-- Columns are added, copied and swapped rather than rebuilding the table, because
-- dropping "node" would cascade-delete every relationship.
ALTER TABLE "node" ADD COLUMN "born" TEXT;
ALTER TABLE "node" ADD COLUMN "died" TEXT;
ALTER TABLE "node" ADD COLUMN "deceased" BOOLEAN NOT NULL DEFAULT false;

-- Old values are millisecond timestamps. Adding 12 hours rounds to the nearest day,
-- so dates saved at local midnight do not slip to the day before.
UPDATE "node" SET
  "born" = CASE
    WHEN typeof("birth_date") IN ('integer', 'real') THEN date("birth_date" / 1000 + 43200, 'unixepoch')
    ELSE substr("birth_date", 1, 10)
  END,
  "died" = CASE
    WHEN "death_date" IS NULL THEN NULL
    WHEN typeof("death_date") IN ('integer', 'real') THEN date("death_date" / 1000 + 43200, 'unixepoch')
    ELSE substr("death_date", 1, 10)
  END,
  "deceased" = ("death_date" IS NOT NULL OR "lunar_death_date" IS NOT NULL);

ALTER TABLE "node" DROP COLUMN "birth_date";
ALTER TABLE "node" DROP COLUMN "death_date";
ALTER TABLE "node" RENAME COLUMN "born" TO "birth_date";
ALTER TABLE "node" RENAME COLUMN "died" TO "death_date";

ALTER TABLE "node" ADD COLUMN "biography" TEXT;
ALTER TABLE "node" ADD COLUMN "burial_place" TEXT;
ALTER TABLE "node" ADD COLUMN "deleted_at" DATETIME;

ALTER TABLE "tree" ADD COLUMN "share_token" TEXT;
CREATE UNIQUE INDEX "tree_share_token_key" ON "tree"("share_token");

ALTER TABLE "tree_member" ADD COLUMN "remind_memorials" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "node_photo" (
    "node_id" TEXT NOT NULL PRIMARY KEY,
    "content_type" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "node_photo_node_id_fkey" FOREIGN KEY ("node_id") REFERENCES "node" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "activity" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tree_id" TEXT NOT NULL,
    "user_name" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "node_id" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "activity_tree_id_fkey" FOREIGN KEY ("tree_id") REFERENCES "tree" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "activity_tree_id_created_at_idx" ON "activity"("tree_id", "created_at");
