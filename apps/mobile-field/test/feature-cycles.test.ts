// Huawei follow-up H8: features never import each other in a circle (FR-031, NFR-018). Metro only warns
// about it ("Require cycle"), but in development the warning covers the action bar of a mission, and a
// circle can leave an import undefined while the app starts.

// The app has no Node types (it never runs on Node), so the test declares the few functions it uses.
interface Entry {
  name: string;
  isDirectory(): boolean;
}
const { readdirSync, readFileSync } = jest.requireActual<{
  readdirSync(path: string, options: { withFileTypes: true }): Entry[];
  readFileSync(path: string, encoding: 'utf8'): string;
}>('fs');
const { dirname, join, relative, sep } = jest.requireActual<{
  dirname(path: string): string;
  join(...parts: string[]): string;
  relative(from: string, to: string): string;
  sep: string;
}>('path');

const FEATURES = join(dirname(expect.getState().testPath ?? ''), '..', 'src', 'features');

function sources(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

/** feature → the other features it imports (type-only imports are erased, so they do not count). */
function graph(): Map<string, Set<string>> {
  const names = readdirSync(FEATURES, { withFileTypes: true }).map((entry) => entry.name);
  const edges = new Map(names.map((name) => [name, new Set<string>()]));
  for (const file of sources(FEATURES)) {
    const [from = '', ...rest] = relative(FEATURES, file).split(sep);
    const up = '../'.repeat(rest.length);
    for (const [, target = ''] of readFileSync(file, 'utf8').matchAll(
      /^(?:import|export) (?!type\b)[^;]*? from '([^']+)'/gm,
    )) {
      const to = target.startsWith(up) ? target.slice(up.length).split('/')[0] : undefined;
      if (to && to !== from && names.includes(to)) edges.get(from)?.add(to);
    }
  }
  return edges;
}

function findCycle(edges: Map<string, Set<string>>): string[] | null {
  const visit = (name: string, path: string[]): string[] | null => {
    if (path.includes(name)) return [...path.slice(path.indexOf(name)), name];
    for (const next of edges.get(name) ?? []) {
      const cycle = visit(next, [...path, name]);
      if (cycle) return cycle;
    }
    return null;
  };
  for (const name of edges.keys()) {
    const cycle = visit(name, []);
    if (cycle) return cycle;
  }
  return null;
}

describe('FR-031 NFR-018 feature imports', () => {
  it('FR-031 NFR-018 H8 the check reads the real imports', () => {
    expect([...(graph().get('notifications') ?? [])]).toContain('missions');
  });

  it('FR-031 NFR-018 H8 no feature reaches itself through another one', () => {
    expect(findCycle(graph())).toBeNull();
  });
});
