// Klick auf das Symbol öffnet die Seitenleiste.
export default defineBackground(() => {
  (globalThis as any).chrome?.sidePanel?.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
});
