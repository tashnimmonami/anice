import { Component, type ReactNode } from "react";

export class ErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed)
      return (
        <section className="error-panel" role="alert">
          <h1>This page couldn’t open</h1>
          <p>Return to the overview to reload the workspace.</p>
          <a className="action" href="/">
            Return to overview
          </a>
        </section>
      );
    return this.props.children;
  }
}
