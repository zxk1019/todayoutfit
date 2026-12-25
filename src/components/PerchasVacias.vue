<script setup>
import Percha from './Percha.vue'
</script>

<template>
  <div class="perchas-vacias"><Percha v-for="n in 3" :key="n" /></div>
</template>
