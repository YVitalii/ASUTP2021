<template lang="pug" src="./MAXPro-645_Full.pug"></template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref } from "vue";
import { usePostJson } from "../../../vueComponents/composables/usePostJson";
import { fieldLabelText, type FieldLabel } from "../../../vueComponents/fields/fieldLabel";
import NumberField from "../../../vueComponents/fields/NumberField.vue";
import LampField from "../../../vueComponents/fields/LampField.vue";
import SwitchField from "../../../vueComponents/fields/SwitchField.vue";
import TextField from "../../../vueComponents/fields/TextField.vue";
import Button from "../../../vueComponents/fields/Button.vue";

type RegInfo = {
  id: string;
  header?: FieldLabel;
  comment?: FieldLabel;
  type?: string;
  readonly?: boolean;
  min?: number;
  max?: number;
  units?: FieldLabel;
};

type HeadersData = {
  id: string;
  emulation: boolean;
  fullComponent: boolean;
  headers: FieldLabel;
  comment: FieldLabel;
  addr: number;
  SN: number;
  children: Record<string, RegInfo>;
};

type StateData = {
  AI: number;
  AO: number;
  DI: number;
  DO: number;
  offLine: boolean;
};

type ApiResponse<T> = { err: unknown; data: T | null };

const props = defineProps<{
  deviceId: string;
  fullComponent?: boolean;
  baseUrl?: string;
}>();

const headers = ref<HeadersData | null>(null);
const state = reactive<StateData>({
  AI: 0,
  AO: 0,
  DI: 0,
  DO: 0,
  offLine: true,
});
const draft = reactive<Record<string, number>>({});
const error = ref("");
let timer: ReturnType<typeof setTimeout> | null = null;

const full = computed(() => headers.value?.fullComponent === true);
const headerText = computed(() => fieldLabelText(headers.value?.headers));
const commentText = computed(() => fieldLabelText(headers.value?.comment));
const fieldRegs = computed(() => {
  if (!headers.value) return [];
  return Object.values(headers.value.children).filter((reg) => reg.id !== "SN");
});
const dirty = computed(() =>
  fieldRegs.value.some(
    (reg) => !isReadonly(reg) && Number(draft[reg.id]) !== Number(stateValue(reg.id)),
  ),
);
const rootClass = computed(() => ({
  compact: !full.value,
  full: full.value,
  device_offLine: state.offLine,
  device_onLine: !state.offLine,
}));

function deviceUrl(path: string) {
  const root = (props.baseUrl || `/entity/devices/${props.deviceId}`).replace(
    /\/$/,
    "",
  );
  return `${root}/${path}`;
}

function stateValue(id: string) {
  return (state as Record<string, number | boolean>)[id];
}

function fieldValue(id: string) {
  if (full.value && draft[id] !== undefined) return Number(draft[id]);
  return Number(stateValue(id) ?? 0);
}

function isReadonly(reg: RegInfo) {
  if (!full.value || state.offLine) return true;
  return reg.readonly === true;
}

function fieldClass(reg: RegInfo) {
  const readonly = isReadonly(reg);
  if (reg.id === "AI") {
    return {
      device_currentValue: true,
      readOnly: readonly,
    };
  }
  if (reg.id === "AO") {
    return {
      device_goal: true,
      device_goal_readOnly: readonly,
      readOnly: readonly,
    };
  }
  return { readOnly: readonly };
}

function regLabel(reg: RegInfo) {
  return fieldLabelText(reg.header) || reg.id;
}

function regTitle(reg: RegInfo) {
  return fieldLabelText(reg.comment);
}

function unitsText(reg: RegInfo) {
  return fieldLabelText(reg.units);
}

function setDraft(id: string, value: number | string) {
  draft[id] = Number(value);
}

function copyStateToDraft() {
  for (const reg of fieldRegs.value) {
    draft[reg.id] = Number(stateValue(reg.id) ?? 0);
  }
}

function applyState(next: StateData) {
  const ids = ["AI", "AO", "DI", "DO"] as const;
  for (const id of ids) {
    if (draft[id] === undefined || Number(draft[id]) === Number(state[id])) {
      draft[id] = Number(next[id] ?? 0);
    }
    state[id] = Number(next[id] ?? 0);
  }
  state.offLine = next.offLine === true;
}

function pollPeriod() {
  return 20000;
}

function stopPoll() {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
}

async function loadHeaders() {
  const res = await usePostJson<ApiResponse<HeadersData>>(
    deviceUrl("get/headers"),
    { fullComponent: props.fullComponent === true },
  );
  if (res.err || !res.data) {
    throw new Error(String(res.err || "Немає даних headers"));
  }
  headers.value = res.data;
}

async function loadState() {
  try {
    const res = await usePostJson<ApiResponse<StateData>>(deviceUrl("get/state"));
    if (res.err || !res.data) {
      throw new Error(String(res.err || "Немає даних state"));
    }
    applyState(res.data);
    error.value = "";
  } catch (err) {
    state.offLine = true;
    error.value = err instanceof Error ? err.message : String(err);
  }
}

function schedulePoll() {
  stopPoll();
  timer = setTimeout(async () => {
    await loadState();
    schedulePoll();
  }, pollPeriod());
}

function cancel() {
  if (state.offLine) return;
  copyStateToDraft();
}

async function ok() {
  if (state.offLine || !dirty.value) return;
  const body: Record<string, number> = {};
  for (const reg of fieldRegs.value) {
    if (isReadonly(reg)) continue;
    if (Number(draft[reg.id]) !== Number(stateValue(reg.id))) {
      body[reg.id] = Number(draft[reg.id]);
    }
  }
  try {
    const res = await usePostJson<ApiResponse<Record<string, number>>>(
      deviceUrl("set"),
      body,
    );
    if (res.err) {
      throw new Error(String(res.err));
    }
    await loadState();
    copyStateToDraft();
    error.value = "";
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
  }
}

onMounted(async () => {
  try {
    await loadHeaders();
    await loadState();
    copyStateToDraft();
    schedulePoll();
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
    state.offLine = true;
  }
});

onUnmounted(() => {
  stopPoll();
});
</script>

<style scoped>
.maxpro-645 {
  border: 1px solid #d7d1c4;
  border-radius: 8px;
  padding: 10px;
}

.maxpro-645.compact {
  padding: 6px 8px;
  font-size: 12px;
}

.maxpro-645__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}

.maxpro-645__title {
  margin: 0;
  font-size: 1em;
}

.maxpro-645__sn {
  font-family: monospace;
  font-size: 0.9em;
}

.maxpro-645__fields {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
}

.maxpro-645.compact .maxpro-645__fields {
  gap: 4px 8px;
}

.maxpro-645__field {
  display: flex;
  align-items: center;
  gap: 4px;
}

.maxpro-645__label {
  min-width: 2.2em;
  font-weight: 600;
}

.maxpro-645__units {
  color: #666;
  font-size: 0.85em;
}

.maxpro-645__actions {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}

.maxpro-645__error {
  margin: 6px 0 0;
  color: #b84252;
  font-size: 0.85em;
}
</style>
