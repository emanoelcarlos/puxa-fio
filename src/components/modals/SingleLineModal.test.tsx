import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EMPTY_PROJECT_STATE } from '../../constants/editor';
import { ProjectProvider } from '../../context/ProjectContext';
import { normalizeSymbol } from '../../utils/normalize';
import { SingleLineModal } from './SingleLineModal';

describe('SingleLineModal (PF-29)', () => {
  it('renders automatic QDC single-line diagram preview and full load schedule table', () => {
    const doc = {
      ...EMPTY_PROJECT_STATE,
      projectName: 'Apartamento Solar',
      circuitMeta: {
        C1: { description: 'Iluminação Geral', drProtected: false },
        C2: { description: 'Banheiro', drProtected: true },
      },
      symbols: [
        normalizeSymbol({ id: 'l1', type: 'light_ceiling', x: 0, y: 0, circuit: 'C1', power: 300 }),
        normalizeSymbol({ id: 'o1', type: 'outlet_mid', x: 60, y: 0, circuit: 'C2', power: 1200 }),
      ],
    };

    render(
      <ProjectProvider initialDoc={doc}>
        <SingleLineModal open onClose={vi.fn()} showToast={vi.fn()} />
      </ProjectProvider>
    );

    expect(screen.getByText('Diagrama Unifilar & Quadro de Cargas (QDC)')).toBeInTheDocument();
    expect(screen.getByLabelText('Visualização do Diagrama Unifilar')).toBeInTheDocument();
    expect(screen.getAllByText('Iluminação Geral').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Banheiro').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Exportar SVG' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Exportar PNG' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Exportar PDF' })).toBeInTheDocument();
  });
});
