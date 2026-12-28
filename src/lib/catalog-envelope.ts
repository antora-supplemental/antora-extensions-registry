import { createHash } from 'node:crypto';
import type { ExtensionCatalogEntry } from '~/types/ui-module';

export type CatalogTarget = 'antora' | 'wiki';

export interface CatalogEnvelopePreview {
  url: string;
  caption?: string;
}

export interface CatalogEnvelopeItem {
  id: string;
  name: string;
  title: string;
  summary: string;
  ecosystem: 'antora';
  kind: string;
  version: string;
  repo: string;
  homepage: string;
  tags: string[];
  previews: CatalogEnvelopePreview[];
  targets: CatalogTarget[];
  updatedAt: string;
  facets: {
    antora: {
      layers: string[];
      antora: number[];
      colorSchemes: unknown[];
      requires: string[];
      recommends: string[];
      conflicts: string[];
      partials: ExtensionCatalogEntry['partials'] | null;
      slots: ExtensionCatalogEntry['slots'] | null;
      bundle: ExtensionCatalogEntry['bundle'] | null;
      stack: ExtensionCatalogEntry['stack'] | null;
    };
  };
}

export interface CatalogSnapshotV1 {
  schema: 'catalog-envelope/1';
  ecosystem: 'antora';
  revision: string;
  generatedAt: string;
  syncedAt: string | null;
  total: number;
  items: CatalogEnvelopeItem[];
}

const DEFAULT_REGISTRY_BASE_URL = 'https://registry.antora-supplemental.org';
const WIKI_TAGS = new Set(['wiki-template-pack', 'design-system', 'antora-wiki']);

function normalizedTags(entry: ExtensionCatalogEntry): string[] {
  return [...(entry.tags ?? []), ...(entry.githubTopics ?? [])].map((t) => String(t).toLowerCase());
}

export function inferCatalogKind(entry: ExtensionCatalogEntry): string {
  const tags = normalizedTags(entry);
  if (entry.id === 'design-system' || tags.includes('design-system')) return 'design-system';
  if (tags.includes('wiki-template-pack')) return 'wiki-template-pack';
  return entry.type;
}

export function inferTargets(entry: ExtensionCatalogEntry): CatalogTarget[] {
  const targets = new Set<CatalogTarget>(['antora']);
  const tags = normalizedTags(entry);
  if (
    entry.id === 'design-system' ||
    entry.layers?.includes('paint') ||
    (entry.colorSchemes?.length ?? 0) > 0 ||
    tags.some((t) => WIKI_TAGS.has(t))
  ) {
    targets.add('wiki');
  }
  return Array.from(targets);
}

export function toCatalogEnvelopeItem(
  entry: ExtensionCatalogEntry,
  registryBaseUrl = DEFAULT_REGISTRY_BASE_URL,
): CatalogEnvelopeItem {
  const base = registryBaseUrl.replace(/\/+$/, '');
  const previews: CatalogEnvelopePreview[] = (entry.previews ?? [])
    .map((p) => {
      if (typeof p === 'string') return { url: p };
      if (!p.url) return null;
      return p.caption ? { url: p.url, caption: p.caption } : { url: p.url };
    })
    .filter((p): p is CatalogEnvelopePreview => Boolean(p));

  return {
    id: entry.catalogId,
    name: entry.name,
    title: entry.title || entry.name,
    summary: entry.description || '',
    ecosystem: 'antora',
    kind: inferCatalogKind(entry),
    version: entry.version,
    repo: entry.repository,
    homepage: `${base}/extensions/${encodeURIComponent(entry.catalogId)}`,
    tags: entry.tags ?? [],
    previews,
    targets: inferTargets(entry),
    updatedAt: entry.pushedAt || entry.lastUpdated || '',
    facets: {
      antora: {
        layers: entry.layers ?? [],
        antora: entry.antora ?? [],
        colorSchemes: entry.colorSchemes ?? [],
        requires: entry.requires ?? [],
        recommends: entry.recommends ?? [],
        conflicts: entry.conflicts ?? [],
        partials: entry.partials ?? null,
        slots: entry.slots ?? null,
        bundle: entry.bundle ?? null,
        stack: entry.stack ?? null,
      },
    },
  };
}

export function computeCatalogRevision(items: CatalogEnvelopeItem[]): string {
  const basis = items
    .map((item) => `${item.id}@${item.version}`)
    .sort()
    .join('\n');
  return createHash('sha256').update(basis).digest('hex').slice(0, 16);
}

export function buildCatalogSnapshotV1(
  entries: ExtensionCatalogEntry[],
  opts: {
    target?: string;
    kind?: string;
    registryBaseUrl?: string;
    syncedAt?: string | null;
    generatedAt?: string;
  } = {},
): CatalogSnapshotV1 {
  const targetFilter = opts.target?.trim().toLowerCase();
  const kindFilter = opts.kind?.trim().toLowerCase();
  let items = entries.map((entry) => toCatalogEnvelopeItem(entry, opts.registryBaseUrl));

  if (targetFilter) {
    items = items.filter((item) => item.targets.includes(targetFilter as CatalogTarget));
  }
  if (kindFilter) {
    items = items.filter((item) => item.kind.toLowerCase() === kindFilter);
  }

  items.sort((a, b) => a.id.localeCompare(b.id));

  return {
    schema: 'catalog-envelope/1',
    ecosystem: 'antora',
    revision: computeCatalogRevision(items),
    generatedAt: opts.generatedAt ?? new Date().toISOString(),
    syncedAt: opts.syncedAt ?? null,
    total: items.length,
    items,
  };
}
