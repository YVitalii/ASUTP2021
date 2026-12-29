<template lang="pug" src="./TRP08_Compact.pug"></template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref } from "vue";
import { usePostJson } from "../../../vueComponents/composables/usePostJson";
import { fieldLabelText, type FieldLabel } from "../../../vueComponents/fields/fieldLabel";
import { isRunningState, stateNote } from "./stateNotes";

type HeadersData = {
  id: string;
  emulation: boolean;
  fullComponent: boolean;
  headers: FieldLabel;
  comment: FieldLabel;
  addr: number;
};

type CompactState = {
  offLine: boolean;
  state: number | null;
  tT: number | null;
  T: number | null;
};

type ApiResponse<T> = { err: unknown; data: T | null };

const props = defineProps<{
  deviceId: string;
  baseUrl?: string;
}>();

const headers = ref<HeadersData | null>(null);
const state = reactive<CompactState>({
  offLine: false,
  state: null,
  tT: null,
  T: null,
});
const error = ref("");
let timer: ReturnType<typeof setTimeout> | null = null;

const headerText = computed(() => fieldLabelText(headers.value?.headers) || "ТРП-08");
const commentText = computed(() => fieldLabelText(headers.value?.comment));
const headerLine = computed(() => {
  const addr = headers.value?.addr;
  return addr == null ? headerText.value : `${headerText.value} [#${addr}]`;
});
const stateNoteText = computed(() => stateNote(state.state));
const cardTitle = computed(() => {
  const note = stateNoteText.value;
  return note ? `${commentText.value ? commentText.value + " — " : ""}${note}` : commentText.value;
});
const running = computed(() => isRunningState(state.state));
const rootClass = computed(() => ({
  device_offLine: state.offLine,
  device_running: !state.offLine && running.value,
  device_waiting: !state.offLine && !running.value,
}));
const tText = computed(() => displayValue(state.T));
const tTText = computed(() => displayValue(state.tT));

function displayValue(value: number | null) {
  if (state.offLine || value == null || !Number.isFinite(Number(value))) {
    return "???";
  }
  return String(value);
}

function deviceUrl(path: string) {
  const root = (props.baseUrl || `/entity/devices/${props.deviceId}`).replace(
    /\/$/,
    "",
  );
  return `${root}/${path}`;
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

function applyState(next: CompactState) {
  state.offLine = next.offLine === true;
  state.state = next.state == null ? null : Number(next.state);
  state.T = next.T == null ? null : Number(next.T);
  state.tT = next.tT == null ? null : Number(next.tT);
}

async function loadHeaders() {
  const res = await usePostJson<ApiResponse<HeadersData>>(
    deviceUrl("get/headers"),
    { fullComponent: false },
  );
  if (res.err || !res.data) {
    throw new Error(String(res.err || "Немає даних headers"));
  }
  headers.value = res.data;
}

async function loadState() {
  try {
    const res = await usePostJson<ApiResponse<CompactState>>(
      deviceUrl("get/state/compact"),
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

onMounted(async () => {
  try {
    await loadHeaders();
    await loadState();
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
.trp08 {
  border: 1px solid #d7d1c4;
  border-radius: 8px;
  padding: 8px 10px;
  text-align: center;
}

.trp08__header {
  font-weight: 600;
  margin-bottom: 4px;
}

.trp08__T {
  font-size: 1.4em;
  font-weight: 700;
}

.trp08__tT {
  font-size: 1.1em;
  font-weight: 600;
}
</style>
