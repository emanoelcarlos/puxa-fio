import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { EMPTY_PROJECT_STATE, STORAGE_KEY } from '../../constants/editor';
import { ProjectProvider } from '../../context/ProjectContext';
import { Header } from './Header';

describe('Header', () => {
  it('allows inline project renaming and switching drawing tools', async () => {
    const user = userEvent.setup();
    const setTool = vi.fn();

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...EMPTY_PROJECT_STATE, projectName: 'My Floor Plan' })
    );

    render(
      <ProjectProvider>
        <Header
          tool="select"
          setTool={setTool}
          onToggleLeft={vi.fn()}
          onToggleRight={vi.fn()}
          onFitToScreen={vi.fn()}
          onOpenExport={vi.fn()}
          onOpenSettings={vi.fn()}
          onTriggerImage={vi.fn()}
          onImportJson={vi.fn()}
        />
      </ProjectProvider>
    );

    await user.click(screen.getByText('My Floor Plan'));
    const input = screen.getByLabelText('Project name');
    await user.clear(input);
    await user.type(input, 'Updated Office{Enter}');

    expect(screen.getByText('Updated Office')).toBeInTheDocument();

    await user.click(screen.getByTitle(/Draw walls/i));
    expect(setTool).toHaveBeenCalledWith('wall');
  });
});
