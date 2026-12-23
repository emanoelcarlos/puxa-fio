import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_PROJECT_STATE } from '../../constants/editor';
import * as exportUtils from '../../utils/export';
import { createLibraryFromDoc, saveProjectLibrary } from '../../utils/projectStorage';
import { ErrorBoundary } from './ErrorBoundary';

function BrokenChild(): never {
  throw new Error('Falha simulada de renderização');
}

describe('ErrorBoundary', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders children normally when no error is thrown', () => {
    render(
      <ErrorBoundary>
        <div>Editor funcionando</div>
      </ErrorBoundary>
    );
    expect(screen.getByText('Editor funcionando')).toBeInTheDocument();
  });

  it('catches runtime errors, displays recovery UI, and downloads an IndexedDB JSON backup', async () => {
    const user = userEvent.setup();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const downloadSpy = vi.spyOn(exportUtils, 'downloadBlob').mockImplementation(() => {});

    await saveProjectLibrary(
      createLibraryFromDoc({ ...EMPTY_PROJECT_STATE, projectName: 'Projeto Seguro' })
    );

    render(
      <ErrorBoundary>
        <BrokenChild />
      </ErrorBoundary>
    );

    expect(screen.getByText('Algo deu errado no editor')).toBeInTheDocument();
    expect(screen.getByText('Falha simulada de renderização')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Exportar backup (JSON)' }));

    await waitFor(() => {
      expect(downloadSpy).toHaveBeenCalledWith(
        expect.any(Blob),
        'puxafio-backup-emergencia.json'
      );
    });
    expect(screen.getByText('Backup JSON baixado com sucesso.')).toBeInTheDocument();
  });
});
