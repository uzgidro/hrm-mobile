// A native Modal is its own window, so it stays above LockOverlay (a plain View):
// a sheet left open would keep showing its content over the PIN screen. Every
// Modal of the signed-in app therefore hides while the lock gate is up and comes
// back after unlocking. ConfirmSheet keeps the plain Modal: lock() closes its
// questions, and the PIN screen itself asks through it.
import { Modal as NativeModal, type ModalProps } from 'react-native';
import { useLockStore } from '@/store/lockStore';
import { ActionCapture } from '@/services/actionLog/ActionCapture';

export function Modal({ visible = true, children, ...rest }: ModalProps) {
  const locked = useLockStore((s) => s.status === 'locked' || s.status === 'setup-required');
  return (
    <NativeModal visible={visible && !locked} {...rest}>
      <ActionCapture>{children}</ActionCapture>
    </NativeModal>
  );
}
