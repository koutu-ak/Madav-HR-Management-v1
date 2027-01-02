import { useEffect, useRef, useState } from 'react';
import './preview.css';

/**
 * Another document, shown as it is in a frame of its own: nothing of the page reaches into it, and no program in it runs.
 * `name` says what it is, for whoever does not see it. A link in it opens beside the page.
 */
export function Preview({ name, html }: { name: string; html: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(0);
  // As tall as what stands in it, also when the window gets narrower, so that nobody has to go down in two places.
  useEffect(() => {
    const look = () => {
      const inside = frame.current?.contentDocument?.body;
      // Its own edge comes on top.
      if (inside && frame.current) setHeight(inside.scrollHeight + frame.current.offsetHeight - frame.current.clientHeight);
    };
    const watch = new ResizeObserver(look);
    const one = frame.current;
    if (one) watch.observe(one);
    one?.addEventListener('load', look);
    look();
    return () => { watch.disconnect(); one?.removeEventListener('load', look); };
  }, [html]);
  return <iframe ref={frame} className="preview" title={name} srcDoc={html} sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" style={{ height }} />;
}

/** Text that stands as it was written, each line where it is. */
export function PlainText({ children }: { children: string }) {
  return <pre className="plain-text">{children}</pre>;
}
