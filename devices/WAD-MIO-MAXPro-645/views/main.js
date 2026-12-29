import { createApp } from "vue";
import "../../../deviceStyles.css";
import MaxPro645Full from "./MAXPro-645_Full.vue";

const containers = document.querySelectorAll(".MAXPro645");
containers.forEach((container) => {
  if (container.dataset.vueMounted === "true") return;
  const deviceId = container.getAttribute("data-device-id") || container.id;
  const fullComponent = container.getAttribute("data-full") === "true";
  const baseUrl = container.getAttribute("data-base-url") || "";
  if (!deviceId) return;
  container.dataset.vueMounted = "true";
  createApp(MaxPro645Full, {
    deviceId,
    fullComponent,
    baseUrl: baseUrl || undefined,
  }).mount(container);
});
