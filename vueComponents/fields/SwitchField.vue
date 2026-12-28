<template>
  <button
    type="button"
    class="switch-field"
    :class="{ on: Number(modelValue) === 1 }"
    :disabled="disabled"
    @click="toggle"
  >
    {{ Number(modelValue) === 1 ? "1" : "0" }}
  </button>
</template>

<script setup lang="ts">
const props = defineProps<{
  modelValue: number | string | null;
  disabled?: boolean;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: number): void;
}>();

function toggle() {
  if (props.disabled) return;
  emit("update:modelValue", Number(props.modelValue) === 1 ? 0 : 1);
}
</script>

<style scoped>
.switch-field {
  min-width: 36px;
  padding: 2px 8px;
  border: 1px solid #888;
  border-radius: 10px;
  background-color: #ececec;
  color: #444;
  font-family: monospace;
  font-size: 13px;
  cursor: pointer;
}

.switch-field.on {
  background-color: #2ecc71;
  border-color: #1e8f4e;
  color: #fff;
}

.switch-field:disabled {
  cursor: not-allowed;
  opacity: 0.75;
}
</style>
