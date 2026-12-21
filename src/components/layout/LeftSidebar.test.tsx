import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { LeftSidebar } from './LeftSidebar';

describe('LeftSidebar', () => {
  it('renders NBR vector previews, filters symbols, places on click, and confirms clear inline', async () => {
    const user = userEvent.setup();
    const onAddSymbol = vi.fn();
    const onClear = vi.fn();

    const { container } = render(
      <LeftSidebar
        openMobile={false}
        hiddenDesktop={false}
        onCloseMobile={vi.fn()}
        onAddSymbol={onAddSymbol}
        onClear={onClear}
      />
    );

    expect(screen.getByText('Ponto de Luz no Teto')).toBeInTheDocument();
    // Vector SVG previews are rendered for symbols
    expect(container.querySelectorAll('svg').length).toBeGreaterThan(5);

    const searchInput = screen.getByPlaceholderText(/Buscar símbolo/i);
    await user.type(searchInput, '3-Way');

    expect(screen.getByText('Interruptor Paralelo (3-Way)')).toBeInTheDocument();
    expect(screen.queryByText('Ponto de Luz no Teto')).not.toBeInTheDocument();

    await user.click(screen.getByText('Interruptor Paralelo (3-Way)'));
    expect(onAddSymbol).toHaveBeenCalledWith('switch_parallel');

    // 2-step inline confirmation for Limpar planta
    await user.click(screen.getByRole('button', { name: 'Limpar planta' }));
    expect(onClear).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('shows an empty state when no symbols match the filter and allows clearing it', async () => {
    const user = userEvent.setup();

    render(
      <LeftSidebar
        openMobile={false}
        hiddenDesktop={false}
        onCloseMobile={vi.fn()}
        onAddSymbol={vi.fn()}
        onClear={vi.fn()}
      />
    );

    const searchInput = screen.getByPlaceholderText(/Buscar símbolo/i);
    await user.type(searchInput, 'nonexistent-xyz');

    expect(screen.getByText(/Nenhum símbolo encontrado/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Limpar filtro' }));
    expect(screen.getByText('Ponto de Luz no Teto')).toBeInTheDocument();
  });
});
