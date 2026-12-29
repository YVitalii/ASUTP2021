import { createApp } from "vue";
import "../../../deviceStyles.css";
import Trp08Compact from "./TRP08_Compact.vue";
import Trp08Full from "./TRP08_Full.vue";

const containers = document.querySelectorAll(".TRP08");
containers.forEach((container) => {
  if (container.dataset.vueMounted === "true") return;
  const deviceId = container.getAttribute("data-device-id") || container.id;
  const baseUrl = container.getAttribute("data-base-url") || "";
  const fullComponent = container.getAttribute("data-full") === "true";
  if (!deviceId) return;
  container.dataset.vueMounted = "true";
  createApp(fullComponent ? Trp08Full : Trp08Compact, {
    deviceId,
    baseUrl: baseUrl || undefined,
  }).mount(container);
});
