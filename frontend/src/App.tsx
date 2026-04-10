import { useEffect, useState, useCallback } from 'react';
import { fetchSeaports, syncSeaports, Seaport, SyncResult } from './graphql.ts';

export default function App() {
  const [seaports, setSeaports] = useState<Seaport[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [syncResult, setSyncResult] = useState<SyncResult | null>(null);

  const loadSeaports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchSeaports();
      setSeaports(data.seaports);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load seaports');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSeaports();
  }, [loadSeaports]);

  const handleSync = async () => {
    setSyncing(true);
    setSyncResult(null);
    setError(null);
    try {
      const data = await syncSeaports();
      setSyncResult(data.syncSeaports);
      await loadSeaports();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sync failed');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="container">
      <header>
        <h1>Seaport Dashboard</h1>
        <div className="actions">
          <button onClick={handleSync} disabled={syncing}>
            {syncing ? 'Syncing...' : 'Sync from Azure'}
          </button>
          <span className="count">{seaports.length} seaport(s)</span>
        </div>
      </header>

      {syncResult && (
        <div className={`banner ${syncResult.success ? 'banner-success' : 'banner-error'}`}>
          <strong>{syncResult.success ? 'Sync complete' : 'Sync failed'}</strong>
          <span>{syncResult.message}</span>
        </div>
      )}

      {error && <div className="banner banner-error">{error}</div>}

      {loading ? (
        <p className="status">Loading seaports...</p>
      ) : seaports.length === 0 ? (
        <p className="status">
          No seaports found. Click <strong>Sync from Azure</strong> to import data.
        </p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Port Name</th>
              <th>LOCODE</th>
              <th>Latitude</th>
              <th>Longitude</th>
              <th>Timezone</th>
              <th>Country</th>
            </tr>
          </thead>
          <tbody>
            {seaports.map((port) => (
              <tr key={port.id}>
                <td>{port.portName}</td>
                <td className="mono">{port.locode}</td>
                <td className="num">{port.latitude.toFixed(4)}</td>
                <td className="num">{port.longitude.toFixed(4)}</td>
                <td>{port.timezoneOlson ?? '—'}</td>
                <td>{port.countryIso ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
