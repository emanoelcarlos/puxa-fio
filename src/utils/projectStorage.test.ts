import { describe, expect, it } from 'vitest';
import { EMPTY_PROJECT_STATE } from '../constants/editor';
import {
  clearProjectLibraryStorage,
  createLibraryFromDoc,
  createProjectRecord,
  loadProjectLibrary,
  saveProjectLibrary,
} from './projectStorage';

describe('projectStorage (IndexedDB)', () => {
  it('returns the default example library when IndexedDB is empty', async () => {
    const library = await loadProjectLibrary();
    expect(library.projects).toHaveLength(1);
    expect(library.activeId).toBe(library.projects[0].id);
    expect(localStorage.length).toBe(0);
  });

  it('persists multiple projects, preserves order and activeId, and never writes to localStorage', async () => {
    const first = createProjectRecord('Residência Silva', { ...EMPTY_PROJECT_STATE });
    const second = createProjectRecord('Apartamento 402', { ...EMPTY_PROJECT_STATE });

    await saveProjectLibrary({
      activeId: second.id,
      projects: [second, first],
    });

    expect(localStorage.length).toBe(0);

    const loaded = await loadProjectLibrary();
    expect(loaded.activeId).toBe(second.id);
    expect(loaded.projects.map((p) => p.id)).toEqual([second.id, first.id]);
    expect(loaded.projects.map((p) => p.name)).toEqual(['Apartamento 402', 'Residência Silva']);
  });

  it('removes deleted projects from IndexedDB so no stale records remain', async () => {
    const p1 = createProjectRecord('Projeto A');
    const p2 = createProjectRecord('Projeto B');

    await saveProjectLibrary({ activeId: p1.id, projects: [p1, p2] });
    await saveProjectLibrary({ activeId: p1.id, projects: [p1] });

    const loaded = await loadProjectLibrary();
    expect(loaded.projects).toHaveLength(1);
    expect(loaded.projects[0].id).toBe(p1.id);
  });

  it('stores large reference image payloads in IndexedDB and clears cleanly', async () => {
    const largeDataUrl = `data:image/png;base64,${'A'.repeat(250_000)}`;
    const lib = createLibraryFromDoc({
      ...EMPTY_PROJECT_STATE,
      projectName: 'Planta Grande',
      images: [
        {
          id: 'img_large',
          src: largeDataUrl,
          x: 0,
          y: 0,
          width: 400,
          height: 300,
          opacity: 0.7,
          locked: false,
          zIndex: 0,
        },
      ],
    });

    await saveProjectLibrary(lib);
    expect(localStorage.length).toBe(0);

    const loaded = await loadProjectLibrary();
    expect(loaded.projects[0].doc.images[0].src.length).toBe(largeDataUrl.length);

    await clearProjectLibraryStorage();
    const afterClear = await loadProjectLibrary();
    expect(afterClear.projects[0].doc.images).toHaveLength(0);
  });
});
