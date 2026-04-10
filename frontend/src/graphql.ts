const GRAPHQL_URL = '/graphql';

export async function gqlRequest<T>(query: string): Promise<T> {
  const res = await fetch(GRAPHQL_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  });

  if (!res.ok) {
    throw new Error(`GraphQL request failed: ${res.status} ${res.statusText}`);
  }

  const json = await res.json();

  if (json.errors?.length) {
    throw new Error(json.errors[0].message);
  }

  return json.data as T;
}

export interface Seaport {
  id: number;
  portName: string;
  locode: string;
  latitude: number;
  longitude: number;
  timezoneOlson: string | null;
  countryIso: string | null;
}

export interface SyncResult {
  success: boolean;
  processedCount: number;
  insertedCount: number;
  updatedCount: number;
  skippedCount: number;
  message: string;
}

export function fetchSeaports() {
  return gqlRequest<{ seaports: Seaport[] }>(`
    query {
      seaports {
        id
        portName
        locode
        latitude
        longitude
        timezoneOlson
        countryIso
      }
    }
  `);
}

export function syncSeaports() {
  return gqlRequest<{ syncSeaports: SyncResult }>(`
    mutation {
      syncSeaports {
        success
        processedCount
        insertedCount
        updatedCount
        skippedCount
        message
      }
    }
  `);
}
