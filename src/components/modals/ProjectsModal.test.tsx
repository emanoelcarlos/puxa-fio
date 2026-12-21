import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { EMPTY_PROJECT_STATE, STORAGE_KEY } from '../../constants/editor';
import { ProjectProvider } from '../../context/ProjectContext';
import { ProjectsModal } from './ProjectsModal';

describe('ProjectsModal', () => {
  it('allows creating, duplicating, renaming, switching, and deleting local projects', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onProjectActivated = vi.fn();
    const showToast = vi.fn();

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...EMPTY_PROJECT_STATE, projectName: 'Apartamento 101' })
    );

    render(
      <ProjectProvider>
        <ProjectsModal
          open={true}
          onClose={onClose}
          onProjectActivated={onProjectActivated}
          showToast={showToast}
        />
      </ProjectProvider>
    );

    expect(screen.getByText('Apartamento 101')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Excluir' })).toBeDisabled();

    // Duplicate project
    await user.click(screen.getByRole('button', { name: 'Duplicar' }));
    expect(screen.getByText('Apartamento 101 (Cópia)')).toBeInTheDocument();
    expect(showToast).toHaveBeenCalledWith('Projeto duplicado');

    // Rename the duplicated (top) project
    const renameButtons = screen.getAllByRole('button', { name: 'Renomear' });
    await user.click(renameButtons[0]);
    const input = screen.getByLabelText('Novo nome do projeto');
    await user.clear(input);
    await user.type(input, 'Casa Praia{Enter}');
    expect(screen.getByText('Casa Praia')).toBeInTheDocument();

    // Switch back to original project via Abrir
    await user.click(screen.getByRole('button', { name: 'Abrir' }));
    expect(onProjectActivated).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();

    // Delete button is now enabled when > 1 project exists
    const deleteButtons = screen.getAllByRole('button', { name: 'Excluir' });
    expect(deleteButtons[0]).not.toBeDisabled();
    await user.click(deleteButtons[0]);
    expect(screen.queryByText('Casa Praia')).not.toBeInTheDocument();
  });
});
