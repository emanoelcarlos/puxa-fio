import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { EMPTY_PROJECT_STATE, STORAGE_KEY } from '../../constants/editor';
import { ProjectProvider } from '../../context/ProjectContext';
import { ProjectsModal } from './ProjectsModal';

describe('ProjectsModal', () => {
  it('supports search, click-to-open, inline rename, duplicate, and 2-step inline delete confirmation', async () => {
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
    expect(screen.getByText('Aberto')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Excluir Apartamento 101' })).toBeDisabled();

    // Duplicate project via icon button
    await user.click(screen.getByRole('button', { name: 'Duplicar Apartamento 101' }));
    expect(screen.getByText('Apartamento 101 (Cópia)')).toBeInTheDocument();
    expect(showToast).toHaveBeenCalledWith('Projeto duplicado');

    // Rename the duplicated project inline
    await user.click(screen.getByRole('button', { name: 'Renomear Apartamento 101 (Cópia)' }));
    const input = screen.getByLabelText('Novo nome do projeto');
    await user.clear(input);
    await user.type(input, 'Casa Praia{Enter}');
    expect(screen.getByText('Casa Praia')).toBeInTheDocument();

    // Search filters the list cleanly
    const search = screen.getByLabelText('Buscar projeto');
    await user.type(search, 'Praia');
    expect(screen.getByText('Casa Praia')).toBeInTheDocument();
    expect(screen.queryByText('Apartamento 101')).not.toBeInTheDocument();
    await user.clear(search);

    // Click inactive row directly to open Apartamento 101
    await user.click(screen.getByText('Apartamento 101'));
    expect(onProjectActivated).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();

    // 2-step inline delete confirmation for Casa Praia
    await user.click(screen.getByRole('button', { name: 'Excluir Casa Praia' }));
    expect(screen.getByText('Casa Praia')).toBeInTheDocument(); // not deleted before confirming
    await user.click(screen.getByRole('button', { name: 'Excluir' }));
    expect(screen.queryByText('Casa Praia')).not.toBeInTheDocument();
  });
});
