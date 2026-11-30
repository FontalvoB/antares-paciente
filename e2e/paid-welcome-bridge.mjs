// Only the OS-to-Capacitor boundary is simulated. Browser and app code are real.
export function installWelcomeBridge({ launchUrl, duplicateLaunchEvent = false }) {
  const listeners = new Map();
  let next = 0;
  window.__deliverPaidWelcomeLink = (url) => {
    for (const listener of listeners.values()) listener({ url });
  };
  window.Capacitor = {
    PluginHeaders: [{ name: "App", methods: [
      { name: "getLaunchUrl", rtype: "promise" },
      { name: "addListener", rtype: "callback" },
      { name: "removeListener", rtype: "promise" },
    ] }],
    nativeCallback(_plugin, _method, { eventName }, listener) {
      const id = String(++next);
      if (eventName === "appUrlOpen") listeners.set(id, listener);
      return id;
    },
    async nativePromise(_plugin, method, options) {
      if (method === "removeListener") return listeners.delete(options.callbackId);
      if (launchUrl && duplicateLaunchEvent) window.__deliverPaidWelcomeLink(launchUrl);
      return launchUrl ? { url: launchUrl } : undefined;
    },
  };
}
