import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { EMPTY_PROJECT_STATE, STORAGE_KEY } from '../../constants/editor';
import { ProjectProvider } from '../../context/ProjectContext';
import { FloorTabsBar } from './FloorTabsBar';

describe('FloorTabsBar', () => {
  it('adds, switches, renames, and deletes floors via tabs', async () => {
    const user = userEvent.setup();
    const onFloorChanged = vi.fn();
    const showToast = vi.fn();

    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...EMPTY_PROJECT_STATE }));

    render(
      <ProjectProvider>
        <FloorTabsBar onFloorChanged={onFloorChanged} showToast={showToast} />
      </ProjectProvider>
    );

    expect(screen.getByText('Térreo')).toBeInTheDocument();

    // Add a new floor
    await user.click(screen.getByRole('button', { name: '+ Pavimento' }));
    expect(screen.getByText('1º Pavimento')).toBeInTheDocument();
    expect(onFloorChanged).toHaveBeenCalledTimes(1);

    // Rename active floor by double-clicking its label
    await user.dblClick(screen.getByText('1º Pavimento'));
    const input = screen.getByLabelText('Nome do pavimento');
    await user.clear(input);
    await user.type(input, 'Superior{Enter}');
    expect(screen.getByText('Superior')).toBeInTheDocument();

    // Switch back to Térreo
    await user.click(screen.getByText('Térreo'));
    expect(onFloorChanged).toHaveBeenCalledTimes(2);

    // Remove Superior floor
    await user.click(screen.getByRole('button', { name: 'Remover pavimento Superior' }));
    expect(screen.queryByText('Superior')).not.toBeInTheDocument();
    expect(showToast).toHaveBeenCalledWith('Pavimento removido');
  });
});
