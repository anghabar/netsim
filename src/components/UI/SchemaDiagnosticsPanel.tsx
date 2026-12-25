import { useState, useEffect, useCallback } from 'react';
import {
  Database,
  Download,
  Upload,
  Trash2,
  RefreshCw,
  AlertTriangle,
  ArrowUp,
  Clock
} from 'lucide-react';
import { PersistenceManager, StorageVersion } from '../../utils/persistenceManager';
import { SCHEMA_VERSION, MIN_SUPPORTED_VERSION } from '../../utils/schemaVersioning';
import { useAuthStore } from '../../store/useAuthStore';
import { cn } from '../../utils/cn';
import { Tooltip } from './Tooltip';
import { Button } from '../shadcn-ui/button';

interface SchemaDiagnosticsPanelProps {
  onNotification?: (message: string, type: 'success' | 'error' | 'info') => void;
}

/**
 * Technical Diagnostics Panel - Pure Tailwind implementation.
 * Manages local storage versions, backups, and schema migrations.
 */
export function SchemaDiagnosticsPanel({ onNotification }: SchemaDiagnosticsPanelProps) {
  const [versions, setVersions] = useState<StorageVersion[]>([]);
  const [backups, setBackups] = useState<StorageVersion[]>([]);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [storageStats, setStorageStats] = useState<{ totalKeys: number; totalSize: number; usagePercent: number } | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const notify = useCallback((message: string, type: 'success' | 'error' | 'info' = 'info') => {
    if (onNotification) onNotification(message, type);
    else console.log(`[${type}] ${message}`);
  }, [onNotification]);

  const { activeUser } = useAuthStore();
  const sessionPrefix = activeUser ? `netsim-session-${activeUser}` : null;

  const loadStorageData = useCallback(() => {
    setIsLoading(true);
    try {
      if (!sessionPrefix) {
        setVersions([]);
        setBackups([]);
        setStorageStats(null);
        return;
      }
      const allVersions = PersistenceManager.listVersions(sessionPrefix);
      const stats = PersistenceManager.getStorageStats();

      setVersions(allVersions.filter(v => !v.key.includes('-backup-')));
      setBackups(allVersions.filter(v => v.key.includes('-backup-')));
      setStorageStats(stats);
    } catch (error) {
      notify('Error loading data', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [notify, sessionPrefix]);

  useEffect(() => {
    loadStorageData();
  }, [loadStorageData]);

  const handleCreateBackup = useCallback(() => {
    if (!selectedKey) return;
    const backupKey = PersistenceManager.createBackup(selectedKey, 'manual');
    if (backupKey) {
      notify(`Backup successful`, 'success');
      loadStorageData();
    }
  }, [selectedKey, notify, loadStorageData]);

  const handleRestoreFromBackup = useCallback((backupKey: string) => {
    if (!selectedKey) return;
    const success = PersistenceManager.recoverFromBackup(selectedKey, backupKey);
    if (success) {
      notify('Restored!', 'success');
      loadStorageData();
    }
  }, [selectedKey, notify, loadStorageData]);

  const handleMigrateToLatest = useCallback(() => {
    if (!selectedKey) return;
    const selectedVersion = versions.find(v => v.key === selectedKey);
    if (!selectedVersion || selectedVersion.version >= SCHEMA_VERSION) return;

    try {
      PersistenceManager.createBackup(selectedKey, 'pre-migration');
      const data = PersistenceManager.loadFromLocalStorage(selectedKey);
      if (data) {
        PersistenceManager.saveToLocalStorage(selectedKey, data.data, SCHEMA_VERSION);
        notify(`Migrated to v${SCHEMA_VERSION}`, 'success');
        loadStorageData();
      }
    } catch (error) {
      notify('Migration failed', 'error');
    }
  }, [selectedKey, versions, notify, loadStorageData]);

  const handleExportData = () => {
    try {
      const exportData = PersistenceManager.exportData();
      const blob = new Blob([exportData], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `netsim-export.json`;
      a.click();
      notify('Export ready', 'success');
    } catch { notify('Error export', 'error'); }
  };

  const selectedVersionData = versions.find(v => v.key === selectedKey);

  return (
    <div className="p-4 flex flex-col gap-5">
      {/* Header Stat */}
      <div>
        <div className="flex justify-between items-center mb-3">
          <div className="flex items-center gap-2">
            <Database size={18} className="text-link" />
            <span className="text-sm font-bold text-fg">Schema & Storage</span>
          </div>
          <button
            onClick={loadStorageData}
            className={cn('p-1.5 rounded-lg transition-colors', isLoading ? 'text-link' : 'text-dim hover:text-fg')}
          >
            <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
          </button>
        </div>

        <div className="p-4 bg-raised border border-line rounded-xl">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <span className="text-[13px] text-dim block">Current Schema</span>
              <span className="text-sm font-bold font-mono text-fg">v{SCHEMA_VERSION}</span>
            </div>
            <div>
              <span className="text-[13px] text-dim block">Minimum</span>
              <span className="text-sm font-bold font-mono text-fg">v{MIN_SUPPORTED_VERSION}</span>
            </div>
          </div>
          {storageStats && (
            <div className="mt-4">
              <div className="flex justify-between mb-1">
                <span className="text-[13px] font-bold text-dim">LOCALSTORAGE USAGE</span>
                <span className={cn('text-[13px]', storageStats.usagePercent > 80 ? 'text-bad' : 'text-dim')}>
                  {storageStats.usagePercent.toFixed(1)}%
                </span>
              </div>
              <div className="h-1 bg-raised rounded-full overflow-hidden">
                <div
                  className={cn('h-full rounded-full transition-all', storageStats.usagePercent > 80 ? 'bg-red' : 'bg-straw text-ink')}
                  style={{ width: `${Math.min(storageStats.usagePercent, 100)}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Saved Versions List */}
      <div>
        <span className="text-[13px] font-bold text-dim block mb-2">SAVED SESSIONS</span>
        <div className="bg-raised rounded-xl border border-line overflow-hidden">
          {versions.length === 0 ? (
            <p className="p-4 text-center text-[14px] text-dim italic">No local sessions found</p>
          ) : (
            versions.map((v, i) => (
              <button
                key={v.key}
                onClick={() => setSelectedKey(v.key)}
                className={cn(
                  'w-full py-3 px-4 flex items-center gap-3 text-left transition-colors',
                  i < versions.length - 1 && 'border-b border-line',
                  selectedKey === v.key ? 'bg-raised' : 'hover:bg-raised'
                )}
              >
                <div className={cn('w-2 h-2 rounded-full', v.version === SCHEMA_VERSION ? 'bg-green' : 'bg-orange')} />
                <div className="flex-1 min-w-0">
                  <p className="text-[14px] font-bold text-fg truncate">{v.key.split('-').pop()}</p>
                  <p className="text-[13px] font-mono text-dim">v{v.version} • {(v.size / 1024).toFixed(1)} KB</p>
                </div>
                {v.version < SCHEMA_VERSION && <AlertTriangle size={12} className="text-warn flex-shrink-0" />}
              </button>
            ))
          )}
        </div>
      </div>

      {/* Contextual Actions */}
      {selectedKey && selectedVersionData && (
        <div className="p-4 bg-raised border border-line rounded-xl">
          <span className="text-[14px] font-bold text-link block mb-3">VERSION MANAGEMENT</span>
          <div className="flex flex-col gap-2">
            {selectedVersionData.version < SCHEMA_VERSION && (
              <Button size="sm" variant="default" onClick={handleMigrateToLatest} className="w-full">
                <ArrowUp size={14} className="mr-2" />
                Migrate to v{SCHEMA_VERSION}
              </Button>
            )}
            <Button size="sm" variant="secondary" onClick={handleCreateBackup} className="w-full">
              <Download size={14} className="mr-2" />
              Create Manual Backup
            </Button>
          </div>
        </div>
      )}

      {/* Backups Section */}
      {backups.length > 0 && (
        <div>
          <span className="text-[13px] font-bold text-dim block mb-2">AVAILABLE BACKUPS</span>
          <div className="flex flex-col gap-2">
            {backups.map(b => (
              <div
                key={b.key}
                className="p-3 flex items-center justify-between bg-raised border border-warn rounded-xl"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Clock size={12} className="text-warn flex-shrink-0" />
                  <span className="text-[13px] font-semibold text-fg truncate max-w-[120px]">
                    {b.key.split('-backup-')[1]}
                  </span>
                </div>
                <div className="flex gap-1">
                  <Tooltip content="Restore">
                    <button onClick={() => handleRestoreFromBackup(b.key)} className="p-1.5 rounded hover:bg-raised text-warn transition-colors">
                      <Upload size={12} />
                    </button>
                  </Tooltip>
                  <button onClick={() => notify('Confirm delete!', 'info')} className="p-1.5 rounded hover:bg-raised text-bad transition-colors">
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Action Footer */}
      <Button variant="ghost" onClick={handleExportData} className="w-full py-3 bg-raised hover:bg-raised">
        <Download size={16} className="mr-2" />
        Export Security JSON
      </Button>
    </div>
  );
}
