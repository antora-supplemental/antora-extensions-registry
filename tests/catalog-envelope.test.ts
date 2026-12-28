import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildCatalogSnapshotV1,
  inferTargets,
  toCatalogEnvelopeItem,
} from '../src/lib/catalog-envelope';
import type { ExtensionCatalogEntry } from '../src/types/ui-module';

function makeEntry(overrides: Partial<ExtensionCatalogEntry>): ExtensionCatalogEntry {
  return {
    catalogId: 'antora-supplemental/example/pkg',
    id: 'pkg',
    name: '@antora-supplemental/pkg',
    version: '1.0.0',
    type: 'antora-extension',
    description: 'Example package',
    repository: 'https://github.com/antora-supplemental/example',
    repositoryOwner: 'antora-supplemental',
    repositoryName: 'example',
    manifestPath: 'package.json',
    requires: [],
    recommends: [],
    conflicts: [],
    tags: [],
    stars: 0,
    author: 'antora-supplemental',
    lastUpdated: '2026-12-28T00:00:00.000Z',
    ...overrides,
  };
}

test('inferTargets marks design-system, paint, color-scheme, and wiki-template-pack entries for wiki', () => {
  const ds = makeEntry({ id: 'design-system', catalogId: 'antora-supplemental/antora-ui-chassis/design-system' });
  const paint = makeEntry({ id: 'default-paint', layers: ['paint'] });
  const schemed = makeEntry({
    id: 'custom-theme',
    colorSchemes: [{ id: 'light', label: 'Light', mode: 'light', swatches: [] }],
  });
  const tpl = makeEntry({ id: 'rfc-pack', tags: ['wiki-template-pack'] });
  const buildOnly = makeEntry({ id: 'link-validator', layers: ['bolt-on'] });

  assert.deepEqual(inferTargets(ds), ['antora', 'wiki']);
  assert.deepEqual(inferTargets(paint), ['antora', 'wiki']);
  assert.deepEqual(inferTargets(schemed), ['antora', 'wiki']);
  assert.deepEqual(inferTargets(tpl), ['antora', 'wiki']);
  assert.deepEqual(inferTargets(buildOnly), ['antora']);
});

test('toCatalogEnvelopeItem preserves opaque facets.antora and builds registry homepage', () => {
  const entry = makeEntry({
    catalogId: 'antora-supplemental/antora-ui-chassis/design-system',
    id: 'design-system',
    title: 'Design System',
    layers: ['paint'],
    antora: [3],
    requires: ['color-scheme'],
  });
  const item = toCatalogEnvelopeItem(entry, 'https://registry.example');
  assert.equal(item.ecosystem, 'antora');
  assert.equal(item.kind, 'design-system');
  assert.equal(item.title, 'Design System');
  assert.equal(
    item.homepage,
    'https://registry.example/extensions/antora-supplemental%2Fantora-ui-chassis%2Fdesign-system',
  );
  assert.deepEqual(item.facets.antora.layers, ['paint']);
  assert.deepEqual(item.facets.antora.antora, [3]);
  assert.deepEqual(item.facets.antora.requires, ['color-scheme']);
});

test('buildCatalogSnapshotV1 filters by target and kind with deterministic revision', () => {
  const entries = [
    makeEntry({ catalogId: 'org/repo/build-ext', id: 'build-ext', version: '2.0.0' }),
    makeEntry({ catalogId: 'org/repo/design-system', id: 'design-system', version: '0.1.0', layers: ['paint'] }),
    makeEntry({ catalogId: 'org/repo/rfc-pack', id: 'rfc-pack', version: '0.2.0', tags: ['wiki-template-pack'] }),
  ];

  const wikiOnly = buildCatalogSnapshotV1(entries, { target: 'wiki', generatedAt: '2026-12-28T00:00:00.000Z' });
  assert.equal(wikiOnly.schema, 'catalog-envelope/1');
  assert.equal(wikiOnly.total, 2);
  assert.deepEqual(
    wikiOnly.items.map((i) => i.id),
    ['org/repo/design-system', 'org/repo/rfc-pack'],
  );

  const wikiReordered = buildCatalogSnapshotV1([...entries].reverse(), {
    target: 'wiki',
    generatedAt: '2026-12-29T00:00:00.000Z',
  });
  assert.equal(wikiOnly.revision, wikiReordered.revision);

  const dsOnly = buildCatalogSnapshotV1(entries, { kind: 'design-system' });
  assert.equal(dsOnly.total, 1);
  assert.equal(dsOnly.items[0].id, 'org/repo/design-system');
});
