// A render error in one part of the classroom must not blank the page or lose the student's work.
// - Around a board: the board shows a short message and the lesson carries on. A new turn or step (`reset`) tries again.
// - Around the whole classroom: the open work is kept for this tab, and a reload brings it back.
import { Component, type ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';
import { rescue } from './store';

type Props = {
  children: ReactNode;
  /** What failed, for the console and the message. */
  label: string;
  /** Any change here (a new turn, another step) clears the failure and renders the children again. */
  reset?: unknown;
  /** The whole classroom: keep the open work and offer a reload. */
  whole?: boolean;
};
export class Boundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.warn('Canvas Atlas: the ' + this.props.label + ' could not be shown.', error);
    if (this.props.whole) rescue();
  }
  componentDidUpdate(prior: Props) {
    if (this.state.failed && !Object.is(prior.reset, this.props.reset)) this.setState({ failed: false });
  }
  render() {
    if (!this.state.failed) return this.props.children;
    if (this.props.whole)
      return (
        <main className="crashed" role="alert">
          <h1>Something went wrong</h1>
          <p>Your open work was kept in this tab. Reload to carry on where you were.</p>
          <button type="button" className="primary large" onClick={() => location.reload()}>
            Reload <RotateCcw />
          </button>
        </main>
      );
    return (
      <div className="board-failed" role="alert">
        <p>This {this.props.label} could not be shown. The lesson carries on.</p>
        <button type="button" className="outline" onClick={() => this.setState({ failed: false })}>
          Try again <RotateCcw />
        </button>
      </div>
    );
  }
}
