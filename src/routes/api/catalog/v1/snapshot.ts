import { buildCatalogSnapshotV1 } from '~/lib/catalog-envelope';
import { buildFullExtensionCatalog } from '~/lib/extension-catalog';

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'If-None-Match, Content-Type',
  'Access-Control-Expose-Headers': 'ETag',
  'Access-Control-Max-Age': '86400',
};

async function etagFor(body: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body));
  const hex = [...new Uint8Array(digest)]
    .slice(0, 16)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `"${hex}"`;
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

async function handleRead(request: Request) {
  const url = new URL(request.url);
  const includeTopics = url.searchParams.get('topics') !== 'false';
  const target = url.searchParams.get('target') || undefined;
  const kind = url.searchParams.get('kind') || undefined;

  try {
    const catalog = await buildFullExtensionCatalog({ includeTopicDiscovery: includeTopics });
    const entries = [...catalog.modules, ...catalog.recipes];
    const snapshot = buildCatalogSnapshotV1(entries, {
      target,
      kind,
      registryBaseUrl: url.origin,
      syncedAt: catalog.syncedAt ?? null,
    });
    const body = JSON.stringify(snapshot);
    const etag = await etagFor(JSON.stringify({ revision: snapshot.revision, items: snapshot.items }));
    const headers: Record<string, string> = {
      'Content-Type': 'application/json; charset=utf-8',
      ETag: etag,
      'Cache-Control': 'public, max-age=300',
      ...CORS,
    };

    const inm = request.headers.get('If-None-Match');
    if (inm && inm.split(',').map((s) => s.trim().replace(/^W\//, '')).includes(etag)) {
      return new Response(null, { status: 304, headers });
    }

    return new Response(request.method === 'HEAD' ? null : body, { status: 200, headers });
  } catch (error) {
    console.error('Catalog snapshot v1 error:', error);
    return new Response(
      JSON.stringify({ error: { code: 'internal-error', message: 'Failed to build catalog snapshot' } }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS },
      },
    );
  }
}

export async function GET({ request }: { request: Request }) {
  return handleRead(request);
}

export async function HEAD({ request }: { request: Request }) {
  return handleRead(request);
}
