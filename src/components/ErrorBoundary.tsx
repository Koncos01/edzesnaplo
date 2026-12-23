import { Component, type ReactNode } from 'react'

type Props = { fallback: ReactNode; children: ReactNode }

/** Ha a benne lévő képernyő összeomlik, a fallback jelenik meg üres képernyő helyett. */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: unknown) {
    console.error('Az app hibába futott:', error)
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
