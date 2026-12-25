<script setup>
// pinzas: la de los pantalones y las faldas
defineProps({ pinzas: { type: Boolean, default: false } })
</script>

<template>
  <svg class="percha" viewBox="0 0 88 40" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M39 8.5A5 5 0 1 1 47.5 11C45 13 44 14 44 17V20" />
    <path v-if="pinzas" d="M44 20V23M20 23H68M25 23V31M63 23V31" />
    <path v-else d="M44 20C38 24 26 29 17 35M44 20C50 24 62 29 71 35" />
  </svg>
</template>
