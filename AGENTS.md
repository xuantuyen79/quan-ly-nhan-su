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

## Upstream exclusion list (do not integrate)
Apply this exclusion list automatically to all future upstream CORE updates unless the Product Owner explicitly reverses an item:

### Previously excluded upstream areas
- Upstream asset management / QLTS UI (keep KSB QLTS, asset lifecycle tracking, handovers, and Excel exports).
- Upstream recruitment UI (keep KSB scope).
- Upstream payroll/leave calculation or formula changes that alter KSB payroll/leave rules without explicit PO approval.
- Automatic HR transfer / auto-mutation workflows by default.
- Standalone upstream auth/department structures that conflict with KSB multi-company and permission scoping.

### Excluded from upstream v1.0.12 onward (PO confirmed)
1. **Tạm ứng lương** (app advance request, approval flow, auto-fill into payroll).
2. **Kỷ luật lao động** (violation records, minutes, hearing notices, disciplinary decisions, profile discipline tab).
3. **Chi phí hành chính, ngân sách và đề xuất mua sắm** (Hành chính menu group, expense ledger, annual budget, app purchase requests).
4. **Chấm công 2 buổi – 4 lượt/ngày** (2-session / 4-punch daily attendance rule).
5. **File Excel ví dụ bảng lương và trang giải thích công thức** (sample payroll workbook and formula guide page).

### Protection rule
- Never remove, overwrite, or regress equivalent KSB features when skipping excluded upstream items—especially GPS/Wi-Fi attendance & 2nd checkout, KSB payroll formulas, KSB Excel exports, QLTS (including asset lifecycle management), periodic health checkup & HR health exports, and multi-company department hierarchy.
