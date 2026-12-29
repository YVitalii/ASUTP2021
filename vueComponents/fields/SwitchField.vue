<template>
  <button
    type="button"
    class="switch-field"
    :class="on ? 'on' : 'off'"
    role="switch"
    :aria-checked="on"
    :aria-label="on ? 'On' : 'Off'"
    :disabled="disabled"
    @click="toggle"
  >
    <span class="switch-field__label">{{ on ? "On" : "Off" }}</span>
    <span class="switch-field__knob"></span>
  </button>
</template>

<script setup lang="ts">
import { computed } from "vue";

const props = defineProps<{
  modelValue: number | string | null;
  disabled?: boolean;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: number): void;
}>();

const on = computed(() => Number(props.modelValue) === 1);

function toggle() {
  if (props.disabled) return;
  emit("update:modelValue", on.value ? 0 : 1);
}
</script>

<style scoped>
.switch-field {
  position: relative;
  display: inline-block;
  width: 64px;
  height: 26px;
  padding: 0;
  border: 1px solid #888;
  border-radius: 13px;
  background-color: #d0d0d0;
  color: #444;
  cursor: pointer;
  vertical-align: middle;
}

.switch-field.on {
  background-color: #2ecc71;
  border-color: #1e8f4e;
  color: #fff;
}

.switch-field__label {
  position: absolute;
  top: 0;
  font-size: 11px;
  font-weight: 700;
  line-height: 24px;
  letter-spacing: 0.02em;
  user-select: none;
}

.switch-field.off .switch-field__label {
  right: 8px;
}

.switch-field.on .switch-field__label {
  left: 8px;
}

.switch-field__knob {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background-color: #fff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.35);
  transition: left 0.15s ease;
}

.switch-field.on .switch-field__knob {
  left: 40px;
}

.switch-field:disabled {
  cursor: not-allowed;
  opacity: 0.75;
}
</style>
