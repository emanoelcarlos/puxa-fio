import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CanvasContextMenu } from './CanvasContextMenu';

describe('CanvasContextMenu', () => {
  it('closes when clicking outside the menu (even outside the canvas) and stays open on inside pointerdown until action runs', () => {
    const onClose = vi.fn();
    const onCopy = vi.fn();

    render(
      <div>
        <header data-testid="outside-header">Header</header>
        <CanvasContextMenu
          position={{ x: 100, y: 120 }}
          hasSelection={true}
          hasSelectedSymbols={true}
          canPaste={false}
          canGroup={false}
          canUngroup={false}
          onClose={onClose}
          onCopy={onCopy}
          onPaste={vi.fn()}
          onDuplicate={vi.fn()}
          onRotate={vi.fn()}
          onFlip={vi.fn()}
          onGroup={vi.fn()}
          onUngroup={vi.fn()}
          onToggleLock={vi.fn()}
          onChangeLayer={vi.fn()}
          onFitToScreen={vi.fn()}
          onDelete={vi.fn()}
        />
      </div>
    );

    // Pointer down inside menu does not prematurely close before click executes
    const copyBtn = screen.getByRole('button', { name: /Copiar/i });
    fireEvent.mouseDown(copyBtn);
    expect(onClose).not.toHaveBeenCalled();

    // Pointer down outside (e.g., on the Header outside the canvas) closes the menu
    fireEvent.mouseDown(screen.getByTestId('outside-header'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
