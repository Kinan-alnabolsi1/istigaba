# RBAC recovery runbook

Use this when the System Administrator role has lost `role.manage` or `user.manage` and no administrator can restore it from the console.

## Why this can happen

- D-08 allows an administrator to remove any permission from any role, including `role.manage`, `user.manage` and `identity.reveal` on the System Administrator role. Each removal is audited as `role.permissions_replace`.
- Removing `role.manage` from the System Administrator role removes it from every administrator. No screen can then give it back.
- Re-running the seeders does **not** restore it. `IdentitySeeder` only grants a pair when it creates the permission code, so that it never undoes an administrator's decision. This is by design (S2 accepted risk, `docs/plans/S2.md` §11).

## Before you start

1. Find the change in the audit log: action `role.permissions_replace` on `entity_type = role`. Note who removed what and when.
2. Get written approval from the project owner for the restore. Note a reference (ticket or message) for the audit row below.
3. Use a database account that can write to `role_permissions` and `audit_logs`. Run everything in one transaction.

## Restore (PostgreSQL)

Replace the codes in the `IN (...)` list (both places) with the ones you are restoring. Replace `<reference>` with your approval reference. Run it once: the grant is safe to repeat, but each run adds another audit row.

```sql
BEGIN;

-- 1. Re-grant the pairs. ON CONFLICT keeps this safe to run twice.
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN ('role.manage', 'user.manage')
WHERE r.name = 'System Administrator'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- 2. Record the manual fix. audit_logs is append-only: insert, never update or delete.
INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, old_value, new_value, reason, created_at)
SELECT NULL,
       'role.permissions_replace',
       'role',
       r.id::text,
       NULL,
       jsonb_build_object('restored', jsonb_build_array('role.manage', 'user.manage'), 'manual', true),
       'Manual RBAC recovery: <reference>',
       now()
FROM roles r
WHERE r.name = 'System Administrator';

COMMIT;
```

## Check

1. Sign in as an administrator. The change applies on the next request, because permissions are read from the database on every request; there is no cache to clear.
2. Open **Roles & permissions**: the System Administrator role lists the restored codes.
3. In the audit log, filter by action `role.permissions_replace`. The manual row is there with your reference and no actor.

## Do not

- Do not edit or delete existing `audit_logs` rows.
- Do not change `IdentitySeeder` so that it re-grants removed pairs. That would silently undo administrator decisions on every deploy.
- Do not add permission codes. The list is fixed by D-34.
