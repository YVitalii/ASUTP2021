<template lang="pug" src="./TRP08_Full.pug"></template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref } from "vue";
import { usePostJson } from "../../../vueComponents/composables/usePostJson";
import { fieldLabelText, type FieldLabel } from "../../../vueComponents/fields/fieldLabel";
import NumberField from "../../../vueComponents/fields/NumberField.vue";
import TimeField from "../../../vueComponents/fields/TimeField.vue";
import TextField from "../../../vueComponents/fields/TextField.vue";
import Button from "../../../vueComponents/fields/Button.vue";
import { isRunningState, stateNote } from "./stateNotes";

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
  headers: FieldLabel;
  comment: FieldLabel;
  addr: number;
  children: Record<string, RegInfo>;
};

type FullState = {
  offLine: boolean;
  [key: string]: number | boolean | null;
};

type ApiResponse<T> = { err: unknown; data: T | null };

const props = defineProps<{
  deviceId: string;
  baseUrl?: string;
}>();

const headers = ref<HeadersData | null>(null);
const state = reactive<FullState>({ offLine: true });
const draft = reactive<Record<string, number>>({});
const error = ref("");
const busy = ref(false);
let timer: ReturnType<typeof setTimeout> | null = null;

const headerText = computed(() => fieldLabelText(headers.value?.headers) || "ТРП-08");
const commentText = computed(() => fieldLabelText(headers.value?.comment));
const headerLine = computed(() => {
  const addr = headers.value?.addr;
  return addr == null ? headerText.value : `${headerText.value} [#${addr}]`;
});
const fieldRegs = computed(() => {
  if (!headers.value) return [];
  return Object.values(headers.value.children).filter((reg) => reg.id !== "state");
});
const stateNoteText = computed(() => stateNote(state.state));
const cardTitle = computed(() => {
  const note = stateNoteText.value;
  return note ? `${commentText.value ? commentText.value + " — " : ""}${note}` : commentText.value;
});
const running = computed(() => isRunningState(state.state));
const stopped = computed(() => !state.offLine && !running.value);
const rootClass = computed(() => ({
  device_offLine: state.offLine,
  device_running: !state.offLine && running.value,
  device_waiting: stopped.value,
}));
const dirty = computed(() =>
  fieldRegs.value.some(
    (reg) => !isReadonly(reg) && Number(draft[reg.id]) !== Number(stateValue(reg.id)),
  ),
);

function deviceUrl(path: string) {
  const root = (props.baseUrl || `/entity/devices/${props.deviceId}`).replace(/\/$/, "");
  return `${root}/${path}`;
}

function stateValue(id: string) {
  const value = state[id];
  return value == null ? 0 : Number(value);
}

function numberValue(id: string) {
  if (draft[id] !== undefined) return Number(draft[id]);
  return stateValue(id);
}

function isReadonly(reg: RegInfo) {
  if (reg.readonly === true) return true;
  return !stopped.value || busy.value;
}

function fieldClass(reg: RegInfo) {
  const readonly = isReadonly(reg);
  if (reg.id === "T") {
    return { device_currentValue: true, readOnly: true };
  }
  if (reg.id === "tT") {
    return {
      device_goal: true,
      device_goal_readOnly: readonly,
      readOnly: readonly,
    };
  }
  return { readOnly: readonly };
}

function regTitle(reg: RegInfo) {
  return fieldLabelText(reg.header) || fieldLabelText(reg.comment) || reg.id;
}

function unitsText(reg: RegInfo) {
  return fieldLabelText(reg.units);
}

function setDraft(id: string, value: number | string) {
  draft[id] = Number(value);
}

function minutesFromTime(value: string | number) {
  if (typeof value === "number") return value;
  const text = String(value);
  if (!text.includes(":")) return Number(text) || 0;
  const [hours, minutes] = text.split(":");
  return (parseInt(hours, 10) || 0) * 60 + (parseInt(minutes, 10) || 0);
}

function setTimer(id: string, value: string | number) {
  draft[id] = minutesFromTime(value);
}

function copyStateToDraft() {
  for (const reg of fieldRegs.value) {
    draft[reg.id] = stateValue(reg.id);
  }
}

function applyState(next: FullState) {
  state.offLine = next.offLine === true;
  state.state = next.state == null ? null : Number(next.state);
  for (const reg of fieldRegs.value) {
    const value = next[reg.id];
    const numeric = value == null ? null : Number(value);
    if (draft[reg.id] === undefined || Number(draft[reg.id]) === Number(state[reg.id] ?? 0)) {
      draft[reg.id] = numeric == null ? 0 : numeric;
    }
    state[reg.id] = numeric;
  }
}

function pollPeriod() {
  return 30000;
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
    { fullComponent: true },
    {},
    { timeout: 30000 },
  );
  if (res.err || !res.data) {
    throw new Error(String(res.err || "Немає даних headers"));
  }
  headers.value = res.data;
}

async function loadState() {
  try {
    const res = await usePostJson<ApiResponse<FullState>>(
      deviceUrl("get/state/full"),
      {},
      {},
      { timeout: 30000 },
    );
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
  if (state.offLine || !dirty.value || !stopped.value) return;
  const body: Record<string, number> = {};
  for (const reg of fieldRegs.value) {
    if (isReadonly(reg)) continue;
    if (Number(draft[reg.id]) !== Number(stateValue(reg.id))) {
      body[reg.id] = Number(draft[reg.id]);
    }
  }
  busy.value = true;
  try {
    const res = await usePostJson<ApiResponse<Record<string, number>>>(
      deviceUrl("set"),
      body,
      {},
      { timeout: 30000 },
    );
    if (res.err) throw new Error(String(res.err));
    await loadState();
    copyStateToDraft();
    error.value = "";
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
  } finally {
    busy.value = false;
  }
}

async function toggleRun() {
  if (state.offLine || busy.value) return;
  busy.value = true;
  try {
    const res = await usePostJson<ApiResponse<Record<string, number>>>(
      deviceUrl("set"),
      { state: running.value ? 1 : 17 },
      {},
      { timeout: 30000 },
    );
    if (res.err) throw new Error(String(res.err));
    if (res.data && res.data.state != null) {
      state.state = Number(res.data.state);
      state.offLine = res.data.offLine === true;
    }
    await loadState();
    copyStateToDraft();
    error.value = "";
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
  } finally {
    busy.value = false;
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
.trp08.full {
  border: 1px solid #d7d1c4;
  border-radius: 8px;
  padding: 10px;
}

.trp08__header {
  font-weight: 600;
  margin-bottom: 8px;
  text-align: center;
}

.trp08__fields {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
}

.trp08__field {
  display: flex;
  align-items: center;
  gap: 6px;
}

.trp08__label {
  min-width: 4.2em;
  font-weight: 600;
  font-family: monospace;
}

.trp08__units {
  color: #6e756f;
  font-size: 0.85em;
}

.trp08__actions {
  display: flex;
  gap: 8px;
  margin-top: 10px;
}

.trp08__error {
  margin: 6px 0 0;
  color: #c2410c;
  font-size: 0.85em;
}
</style>
