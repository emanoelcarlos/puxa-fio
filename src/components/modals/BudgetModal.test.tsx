import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { EMPTY_PROJECT_STATE } from '../../constants/editor';
import { ProjectProvider } from '../../context/ProjectContext';
import { normalizeSymbol } from '../../utils/normalize';
import { loadProjectLibrary } from '../../utils/projectStorage';
import { BudgetModal } from './BudgetModal';

describe('BudgetModal (PF-30)', () => {
  it('allows entering unit prices, persists them in IndexedDB, and fills reference prices', async () => {
    const user = userEvent.setup();
    const showToast = vi.fn();
    const doc = {
      ...EMPTY_PROJECT_STATE,
      symbols: [
        normalizeSymbol({ id: 'l1', type: 'light_ceiling', x: 0, y: 0, circuit: 'C1', power: 100 }),
        normalizeSymbol({ id: 'o1', type: 'outlet_low', x: 60, y: 0, circuit: 'C2', power: 200 }),
      ],
    };

    render(
      <ProjectProvider initialDoc={doc}>
        <BudgetModal open onClose={vi.fn()} showToast={showToast} />
      </ProjectProvider>
    );

    expect(screen.getByText('Lista Comercial & Orçamento Estimado')).toBeInTheDocument();
    expect(screen.getByText('Caixa Octogonal de Teto 4×4"')).toBeInTheDocument();
    expect(screen.getByText('Caixa de Embutir 4×2" (PVC)')).toBeInTheDocument();

    // Enter a custom unit price for Caixa Octogonal
    const octInput = screen.getByLabelText('Preço unitário de Caixa Octogonal de Teto 4×4"');
    await user.type(octInput, '10');

    await waitFor(async () => {
      const lib = await loadProjectLibrary();
      expect(lib.projects[0].doc.unitPricesBrl?.box_octogonal_4x4).toBe(10);
    });

    // Apply reference prices updates total above R$ 100
    await user.click(screen.getByRole('button', { name: 'Preencher preços de referência' }));
    expect(showToast).toHaveBeenCalledWith('Preços médios de referência aplicados');
  });
});
