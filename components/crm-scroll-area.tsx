"use client";

import { useEffect, useRef, useState, type ComponentPropsWithoutRef } from "react";

type ScrollAreaProps = Omit<ComponentPropsWithoutRef<"div">, "tabIndex" | "onScroll">;

export function CrmScrollArea({
  children,
  className,
  role = "region",
  "aria-label": label = "CRM register",
  ...props
}: ScrollAreaProps) {
  const topRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, contentWidth: 0, vertical: false });

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    function measure() {
      if (!viewport) return;
      const width = viewport.clientWidth;
      const contentWidth = viewport.scrollWidth;
      const vertical = viewport.scrollHeight > viewport.clientHeight;
      setSize(previous =>
        previous.width === width && previous.contentWidth === contentWidth && previous.vertical === vertical
          ? previous
          : { width, contentWidth, vertical },
      );
    }

    const resize = new ResizeObserver(measure);
    function observeContent() {
      if (!viewport) return;
      resize.disconnect();
      resize.observe(viewport);
      for (const child of viewport.children) resize.observe(child);
      measure();
    }

    const changes = new MutationObserver(observeContent);
    changes.observe(viewport, { childList: true });
    observeContent();
    return () => {
      changes.disconnect();
      resize.disconnect();
    };
  }, []);

  useEffect(() => {
    const top = topRef.current;
    const viewport = viewportRef.current;
    if (top && viewport) top.scrollLeft = viewport.scrollLeft;
  }, [size]);

  const horizontal = size.contentWidth > size.width;
  return (
    <div className="crm-scroll-area">
      <div
        ref={topRef}
        className="crm-scroll-top"
        role="region"
        aria-label={label + " top horizontal scrollbar"}
        tabIndex={horizontal ? 0 : undefined}
        hidden={!horizontal}
        style={{ width: size.width }}
        onScroll={event => {
          const viewport = viewportRef.current;
          if (viewport && viewport.scrollLeft !== event.currentTarget.scrollLeft) {
            viewport.scrollLeft = event.currentTarget.scrollLeft;
          }
        }}
      >
        <div aria-hidden="true" style={{ width: size.contentWidth }} />
      </div>
      <div
        {...props}
        ref={viewportRef}
        className={className ? "crm-scroll-viewport " + className : "crm-scroll-viewport"}
        role={role}
        aria-label={label}
        tabIndex={horizontal || size.vertical ? 0 : undefined}
        onScroll={event => {
          const top = topRef.current;
          if (top && !top.hidden && top.scrollLeft !== event.currentTarget.scrollLeft) {
            top.scrollLeft = event.currentTarget.scrollLeft;
          }
        }}
      >
        {children}
      </div>
    </div>
  );
}
