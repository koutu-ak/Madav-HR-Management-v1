import { wording } from '@madav-hr-management-v1/shared';
import { Button, Page, WentWrong } from '@madav-hr-management-v1/ui';
import { Component, type ReactNode } from 'react';

/** Holds a screen that breaks: it says so in plain words, and everything around it works on. */
export class Guard extends Component<{ children: ReactNode }, { broken: boolean }> {
  override state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  override render() {
    if (!this.state.broken) return this.props.children;
    const again = <Button onClick={() => this.setState({ broken: false })}>{wording.broken.again}</Button>;
    return <Page title={wording.broken.title}><WentWrong action={again}>{wording.broken.line}</WentWrong></Page>;
  }
}
