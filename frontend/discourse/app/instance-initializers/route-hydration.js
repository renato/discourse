import { renderSettled } from "@ember/renderer";
import { scheduleOnce } from "@ember/runloop";

export default {
  before: "inject-objects",

  initialize(owner) {
    const root = document.getElementById("main");
    function finishClientRender() {
      const service = owner.lookup("service:element-classes");
      for (const element of [document.documentElement, document.body]) {
        const classes = element.dataset.renderedLayoutClasses;
        if (classes) {
          service.removeUnusedClasses(element, classes.split(" "));
          delete element.dataset.renderedLayoutClasses;
        }
      }
      root.dispatchEvent(new Event("discourse:route-rendered"));
    }

    const preview = document.querySelector("[data-discourse-route-preview]");
    if (root && preview) {
      // Ember owns the empty application root. The public preview stays visible
      // until the authenticated route has committed its first render.
      owner.lookup("service:app-events").one("page:changed", async () => {
        await renderSettled();
        preview.remove();
        root.hidden = false;
        finishClientRender();
      });
      return;
    }

    if (
      !globalThis.discourseSerializeRoute &&
      !root?.hasAttribute("data-hydrate")
    ) {
      return;
    }
    performance.mark("discourse-instance-initializing");
    if (globalThis.discourseSerializeRoute) {
      owner.lookup("service:router").one("routeDidChange", () => {
        performance.mark("discourse-first-transition");
      });
      // Themes may schedule first-view updates from Discourse's page-change event.
      owner.lookup("service:app-events").one("page:changed", async () => {
        await renderSettled();
        root.dispatchEvent(new Event("discourse:route-rendered"));
      });
      return;
    }
    // Reattaching an existing subtree can blur its active link in Chromium.
    const focused = root.contains(document.activeElement)
      ? document.activeElement
      : null;
    const url = location.href;
    const cancelFocus = new AbortController();
    let userMovedFocus = false;
    const recordFocusChange = () => {
      userMovedFocus = true;
    };
    if (focused) {
      for (const event of ["pointerdown", "keydown", "focusin"]) {
        document.addEventListener(event, recordFocusChange, {
          capture: true,
          signal: cancelFocus.signal,
        });
      }
    }
    function finishHydration() {
      cancelFocus.abort();
      if (
        focused?.isConnected &&
        !userMovedFocus &&
        location.href === url &&
        document.activeElement === document.body
      ) {
        focused.focus({ preventScroll: true });
      }
      finishClientRender();
    }
    owner.lookup("service:router").one("routeDidChange", () => {
      performance.mark("discourse-first-transition");
      scheduleOnce("afterRender", null, finishHydration);
    });
  },
};
