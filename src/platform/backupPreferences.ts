export interface BackupDirectory extends FileSystemDirectoryHandle {
  queryPermission(options: { mode: "readwrite" }): Promise<PermissionState>;
}

export interface BackupPreferences {
  intervalDays: number | null;
  directory?: BackupDirectory;
  verifiedAt?: number;
  reminderSnoozedAt?: number;
}

export interface BackupPreferencesPort {
  readBackupPreferences(): Promise<BackupPreferences | undefined>;
  writeBackupPreferences(
    updates: Partial<BackupPreferences>,
  ): Promise<BackupPreferences>;
}
