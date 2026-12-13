/**
 * Catches a render error in the MODM solution view, so it shows a message instead of unmounting the
 * whole app. `resetKey` (the problem and the options) clears the error once the user changes something.
 */
import { Component, type ReactNode } from 'react';

interface Props { fallback: ReactNode; resetKey: unknown; children: ReactNode }

export class ModmErrorBoundary extends Component<Props, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: unknown) {
    console.error(error);
  }

  override componentDidUpdate(prev: Props) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
