import React from 'react';
import { renderWithProviders, screen } from '@/test/renderWithProviders';
import { HeadTurnGuide, type HeadTurnMode } from '../HeadTurnGuide';

describe('HeadTurnGuide', () => {
  it.each<HeadTurnMode>(['front', 'left', 'right', 'demo'])('%s: exposes an image with the step text', async (mode) => {
    await renderWithProviders(<HeadTurnGuide mode={mode} label={`label-${mode}`} />);
    const node = screen.getByLabelText(`label-${mode}`);
    expect(node.props.accessibilityRole).toBe('image');
  });

  it('renders the reached state without crashing', async () => {
    await renderWithProviders(<HeadTurnGuide mode="left" label="done" reached />);
    expect(screen.getByLabelText('done')).toBeTruthy();
  });
});
