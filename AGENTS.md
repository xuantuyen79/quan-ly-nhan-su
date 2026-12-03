# QLNS-KSB — upstream CORE updates

Follow this workflow for every upstream update:
**Check upstream version → Compare with KSB → Integrate missing changes → Protect KSB customizations → Test → Report for acceptance.**

- Continue existing work and reuse the recorded upstream comparison; do not restart research unnecessarily.
- Check Git status, HEAD and origin/main before editing. Preserve all unfinished work. Ignore macOS .DS_Store; never delete or commit it.
- Fetch upstream for comparison only. Use a separate branch based on current KSB main when starting an integration; reuse a suitable current integration branch.
- Prefer upstream implementations and small, selective patches. Keep equivalent KSB functionality rather than creating duplicates.
- Never replace customized files or the repository wholesale. Do not use destructive synchronization, reset --hard, or force-push.
- Preserve KSB companies, departments, job titles, employee identifiers/accounts, Wi-Fi/GPS attendance and shift rules, personnel records/contracts/templates, reports, QLTS assets/documents, UI customizations, and CSS/IndexedDB fixes.
- Stop only the affected item for a genuine business conflict, schema change, or risk to existing data/permissions; explain the decision needed and continue independent safe items.
- Evaluate existing allowed/denied access and compatibility before integrating authorization. Do not change real accounts or their rights to make tests pass.
- Use isolated local/DEV synthetic data. Never test with or change Production D1, run migrations, or create Cloudflare resources without explicit authorization.
- Keep deferred features out of the current approved scope. Do not import upstream asset/recruitment UI, payroll/leave changes, automatic HR transfers or update workflows by default.
- Run syntax checks and relevant regression/DEV tests; disclose unverified browser/device/Production behavior. Review and provide Git diff and a concise acceptance report.
- Do not commit, push, merge or deploy unless the user explicitly authorizes those actions.

## Admin feature authorization
- Every new/integrated admin feature must declare its permission in the existing QLNS permission editor, gate menus/actions, and enforce the same permission and company/department scope in backend APIs.
- Preserve assigned rights; never auto-grant new permissions or create a second authorization system. Test both allowed and denied accounts. A feature is complete only when business behavior and authorization both pass.
