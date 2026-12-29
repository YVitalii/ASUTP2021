<template>
  <span
    class="lamp-field"
    :class="lit ? 'on' : 'off'"
    :title="lit ? '1' : '0'"
  ></span>
</template>

<script setup lang="ts">
import { computed } from "vue";

const props = defineProps<{
  modelValue: number | string | null;
}>();

const lit = computed(() => Number(props.modelValue) === 1);
</script>

<style scoped>
.lamp-field {
  display: inline-block;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 1px solid #888;
  background-color: #d0d0d0;
  box-shadow: inset 0 0 2px rgba(0, 0, 0, 0.25);
}

.lamp-field.off {
  background-color: #d0d0d0;
  border-color: #888;
  box-shadow: inset 0 0 2px rgba(0, 0, 0, 0.25);
}

.lamp-field.on {
  background-color: #2ecc71;
  border-color: #1e8f4e;
  box-shadow: 0 0 6px rgba(46, 204, 113, 0.8);
}
</style>
