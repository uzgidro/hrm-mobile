import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { Modal } from '@/components/LockAwareModal';
import { useLockStore } from '@/store/lockStore';

describe('LockAwareModal', () => {
  it('hides its content while the app is locked and shows it again after', async () => {
    useLockStore.setState({ status: 'unlocked' });
    await render(<Modal visible><Text>private</Text></Modal>);
    expect(screen.queryByText('private')).toBeTruthy();
    await act(async () => useLockStore.setState({ status: 'locked' }));
    expect(screen.queryByText('private')).toBeNull();
    await act(async () => useLockStore.setState({ status: 'unlocked' }));
    expect(screen.queryByText('private')).toBeTruthy();
  });
});
