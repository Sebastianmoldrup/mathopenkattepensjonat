"use client"

import * as React from "react"

/**
 * Hides its PARENT element while the page it belongs to is hidden by a
 * Next.js navigation.
 *
 * With `cacheComponents: true`, a page you navigate away from is kept but
 * hidden with React's <Activity> (display: none). Dialog/sheet content and
 * overlays are portalled to <body>, outside that hidden page, so they stay
 * visible on top of the next page. State updates inside a hidden page are
 * also deferred until it's shown again, so closing the dialog via state
 * (useCloseOnHide) only takes effect on return -- not while you're away.
 *
 * Activity does run layout-effect cleanups synchronously when it hides a
 * subtree (portalled children included), so this hides the parent DOM node
 * right then, and un-hides it when the page is shown again. Render it as a
 * DIRECT child of the element to hide. Verified in the browser 2026-12-13.
 */
function HideWhileInactive() {
  const ref = React.useRef<HTMLSpanElement>(null)
  React.useLayoutEffect(() => {
    const host = ref.current?.parentElement
    host?.style.removeProperty("display")
    return () => {
      if (host) host.style.display = "none"
    }
  }, [])
  return <span ref={ref} hidden aria-hidden data-slot="hide-while-inactive" />
}

export { HideWhileInactive }
