<script setup lang="ts">
import { ref } from 'vue';

const title = ref('VibeSpire');
</script>

<template>
  <div class="app">
    <h1>{{ title }}</h1>
    <p>Card Battle Engine — Vue 3 UI</p>
  </div>
</template>

<style scoped>
.app {
  font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
  text-align: center;
  padding: 2rem;
  color: #e0e0e0;
  background: #1a1a2e;
  min-height: 100vh;
}
h1 {
  color: #e94560;
}
</style>
