// Reusable D1-compatible plan; no credentials, network or automatic Production execution.
export async function branchMigrationPlan(db) {
  const plan=[];
  for(const table of ['dk_ca','lich']) {
    const {results}=await db.prepare('PRAGMA table_info('+table+')').all();
    if(!results.length)throw new Error('Missing existing table '+table);
    if(!results.some(c=>c.name==='cn'))plan.push('ALTER TABLE '+table+' ADD COLUMN cn TEXT');
  }
  return plan;
}
export async function applyBranchMigration(db) {
  const plan=await branchMigrationPlan(db);
  if(plan.length)await db.batch(plan.map(sql=>db.prepare(sql)));
  return plan;
}
