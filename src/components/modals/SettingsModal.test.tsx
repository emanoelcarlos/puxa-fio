import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { EMPTY_PROJECT_STATE } from '../../constants/editor';
import { ProjectProvider } from '../../context/ProjectContext';
import { loadProjectLibrary } from '../../utils/projectStorage';
import { SettingsModal } from './SettingsModal';

describe('SettingsModal', () => {
  it('toggles layer visibility and restores all layers', async () => {
    const user = userEvent.setup();

    render(
      <ProjectProvider initialDoc={{ ...EMPTY_PROJECT_STATE }}>
        <SettingsModal open onClose={vi.fn()} isDark={false} onToggleTheme={vi.fn()} />
      </ProjectProvider>
    );

    const conduitsToggle = screen.getByLabelText('Eletrodutos') as HTMLInputElement;
    expect(conduitsToggle.checked).toBe(true);

    await user.click(conduitsToggle);
    expect(conduitsToggle.checked).toBe(false);
    await waitFor(async () => {
      const lib = await loadProjectLibrary();
      expect(lib.projects[0].doc.layerVisibility.conduits).toBe(false);
    });

    await user.click(screen.getByRole('button', { name: 'Mostrar todas' }));
    expect(conduitsToggle.checked).toBe(true);
  });

  it('switches interface theme explicitly via Claro / Escuro segmented buttons', async () => {
    const user = userEvent.setup();
    const onToggleTheme = vi.fn();

    render(
      <ProjectProvider initialDoc={{ ...EMPTY_PROJECT_STATE }}>
        <SettingsModal open onClose={vi.fn()} isDark={false} onToggleTheme={onToggleTheme} />
      </ProjectProvider>
    );

    // Clicking already-active Claro does not toggle
    await user.click(screen.getByRole('button', { name: 'Claro' }));
    expect(onToggleTheme).not.toHaveBeenCalled();

    // Clicking Escuro invokes onToggleTheme
    await user.click(screen.getByRole('button', { name: 'Escuro' }));
    expect(onToggleTheme).toHaveBeenCalledTimes(1);
  });

  it('updates ceiling height and cable technical margin settings (PF-21)', async () => {
    const user = userEvent.setup();

    render(
      <ProjectProvider initialDoc={{ ...EMPTY_PROJECT_STATE }}>
        <SettingsModal open onClose={vi.fn()} isDark={false} onToggleTheme={vi.fn()} />
      </ProjectProvider>
    );

    const ceilingInput = screen.getByLabelText('Pé-direito (m)') as HTMLInputElement;
    expect(ceilingInput.value).toBe('2.80');
    await user.clear(ceilingInput);
    await user.type(ceilingInput, '3.2');

    const marginSelect = screen.getByLabelText('Margem Técnica (%)') as HTMLSelectElement;
    expect(marginSelect.value).toBe('10');
    await user.selectOptions(marginSelect, '15');

    await waitFor(async () => {
      const lib = await loadProjectLibrary();
      expect(lib.projects[0].doc.ceilingHeightMeters).toBe(3.2);
      expect(lib.projects[0].doc.cableMarginPercent).toBe(15);
    });
  });
});
