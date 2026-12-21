import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { EMPTY_PROJECT_STATE, STORAGE_KEY } from '../../constants/editor';
import { ProjectProvider } from '../../context/ProjectContext';
import { SettingsModal } from './SettingsModal';

describe('SettingsModal', () => {
  it('toggles layer visibility and restores all layers', async () => {
    const user = userEvent.setup();
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...EMPTY_PROJECT_STATE }));

    render(
      <ProjectProvider>
        <SettingsModal open onClose={vi.fn()} isDark={false} onToggleTheme={vi.fn()} />
      </ProjectProvider>
    );

    const conduitsToggle = screen.getByLabelText('Eletrodutos') as HTMLInputElement;
    expect(conduitsToggle.checked).toBe(true);

    await user.click(conduitsToggle);
    expect(conduitsToggle.checked).toBe(false);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}').layerVisibility.conduits).toBe(false);

    await user.click(screen.getByRole('button', { name: 'Mostrar todas' }));
    expect(conduitsToggle.checked).toBe(true);
  });

  it('switches interface theme explicitly via Claro / Escuro segmented buttons', async () => {
    const user = userEvent.setup();
    const onToggleTheme = vi.fn();

    render(
      <ProjectProvider>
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
});
