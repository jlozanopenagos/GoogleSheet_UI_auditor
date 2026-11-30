import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { CopyButton } from '../components/CopyButton';

const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');

afterEach(() => {
  if (originalClipboard) Object.defineProperty(navigator, 'clipboard', originalClipboard);
  else Reflect.deleteProperty(navigator, 'clipboard');
});

it('announces successful copies and lets the user retry after an error', async () => {
  const writeText = vi.fn().mockRejectedValueOnce(new Error('Denied')).mockResolvedValueOnce(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  const onError = vi.fn();
  render(<CopyButton text="A sample title" label="Copy title" subject="title" onError={onError} />);
  const button = screen.getByRole('button', { name: 'Copy title' });

  fireEvent.click(button);
  await vi.waitFor(() => expect(onError).toHaveBeenCalledWith('Couldn’t copy title. Try again.'));
  expect(button).toHaveAttribute('data-copied', 'false');
  fireEvent.click(button);

  expect(await screen.findByText('Copied title to clipboard.')).toBeInTheDocument();
  expect(button).toHaveAttribute('data-copied', 'true');
  expect(button).toHaveAccessibleName('Copy title');
  expect(writeText).toHaveBeenLastCalledWith('A sample title');
});
