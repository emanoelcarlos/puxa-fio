import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { LeftSidebar } from './LeftSidebar';

describe('LeftSidebar', () => {
  it('filters symbols by search query and triggers symbol placement on click', async () => {
    const user = userEvent.setup();
    const onAddSymbol = vi.fn();
    const onClear = vi.fn();
    const onLoadExample = vi.fn();

    render(
      <LeftSidebar
        openMobile={false}
        hiddenDesktop={false}
        onCloseMobile={vi.fn()}
        onAddSymbol={onAddSymbol}
        onClear={onClear}
        onLoadExample={onLoadExample}
      />
    );

    expect(screen.getByText('Ceiling Light Point')).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText(/Filter symbols/i);
    await user.type(searchInput, '3-Way');

    expect(screen.getByText('3-Way Switch (Parallel)')).toBeInTheDocument();
    expect(screen.queryByText('Ceiling Light Point')).not.toBeInTheDocument();

    await user.click(screen.getByText('3-Way Switch (Parallel)'));
    expect(onAddSymbol).toHaveBeenCalledWith('switch_parallel');

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onClear).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Load Sample' }));
    expect(onLoadExample).toHaveBeenCalledTimes(1);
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
        onLoadExample={vi.fn()}
      />
    );

    const searchInput = screen.getByPlaceholderText(/Filter symbols/i);
    await user.type(searchInput, 'nonexistent-xyz');

    expect(screen.getByText(/No symbols match/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear filter' }));
    expect(screen.getByText('Ceiling Light Point')).toBeInTheDocument();
  });
});
