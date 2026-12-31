import { wording } from '@madav-hr-management-v1/shared';
import { Button, Page, WentWrong } from '@madav-hr-management-v1/ui';
import { Component, type ReactNode } from 'react';
import { reportFault } from './faults.ts';

interface GuardProps {
  /** The name of the screen in the menu, or "app" for what stands around the screens. */
  screen: string;
  children: ReactNode;
}

/** Holds a screen that breaks: it says so in plain words with the number of the fault, and everything around it works on. */
export class Guard extends Component<GuardProps, { broken: boolean; number?: string }> {
  override state: { broken: boolean; number?: string } = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  override componentDidCatch() {
    this.setState({ number: reportFault('screen-broken', this.props.screen) });
  }

  override render() {
    const { broken, number } = this.state;
    if (!broken) return this.props.children;
    const again = <Button onClick={() => this.setState({ broken: false })}>{wording.broken.again}</Button>;
    return <Page title={wording.broken.title}><WentWrong action={again} more={number && wording.fault.number(number)}>{wording.broken.line}</WentWrong></Page>;
  }
}
