export default {
  perm: { caps: { createBackup: 'Create and verify backups', restoreBackup: 'Restore a backup (Owner only, cannot be delegated)' } },
  err: {
    not_delegable: 'This permission belongs to the Owner and cannot be granted.', pin_invalid: 'The PIN is not correct.', confirm_required: 'Type RESTORE to confirm.', pre_backup_required: 'A verified backup of the current data is required first.',
    pre_backup_stale: 'The safety backup is too old. Create a new one and try again.', backup_incomplete: 'The backup does not contain all required data.', schema_mismatch: 'The backup was not brought to the current version.',
    would_lock_out: 'This backup would remove your Owner access. Restore stopped.', no_owner: 'The backup has no active Owner.',
  },
  audit: { backup: { created: 'Backup created: {file} ({status})', verified: 'Backup checked: {file} ({status})', restored: 'Data restored from {file}: {added} added, {changed} changed, {removed} removed', retention: 'Backup retention set to {keep} copies' } },
};
