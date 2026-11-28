-- CreateIndex
CREATE INDEX "tree_member_user_id_idx" ON "tree_member"("user_id");

-- CreateIndex
CREATE INDEX "node_tree_id_idx" ON "node"("tree_id");

-- CreateIndex
CREATE INDEX "custom_field_value_field_id_idx" ON "custom_field_value"("field_id");

-- CreateIndex
CREATE INDEX "edge_target_id_idx" ON "edge"("target_id");
