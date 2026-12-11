import { renderSettled } from "@ember/renderer";
import { scheduleOnce } from "@ember/runloop";

export default {
  before: "inject-objects",

  initialize(owner) {
    const root = document.getElementById("main");
    if (!root) {
      return;
    }

    if (globalThis.discourseSerializeRoute) {
      // Allow first-page theme updates to settle before the worker saves the HTML.
      owner.lookup("service:app-events").one("page:changed", async () => {
        await renderSettled();
        root.dispatchEvent(new Event("discourse:route-rendered"));
      });
      return;
    }

    const preview = root.nextElementSibling;
    if (!preview?.matches("[data-discourse-route-preview][inert]")) {
      return;
    }

    const router = owner.lookup("service:router");
    function revealRoute() {
      preview.remove();
      root.hidden = false;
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

    function onRouteChange(transition) {
      if (transition.isAborted || transition.isIntermediate) {
        return;
      }
      router.off("routeDidChange", onRouteChange);
      scheduleOnce("afterRender", null, revealRoute);
    }
    router.on("routeDidChange", onRouteChange);
  },
};
