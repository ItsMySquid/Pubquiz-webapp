<script setup lang="ts">
import { computed } from 'vue';
import Button from '../../components/base/Button.vue';
const props = defineProps<{ host: any; act: (action: string, body?: any) => Promise<void>; busy: boolean }>();
const game = computed(() => props.host.state.top10);
</script>
<template>
  <section v-if="game" class="card stack"><h2>Beoordeling Top 10</h2><p>Gedeelde levens: {{ game.lives }}</p><p v-if="game.pending"><strong>{{ game.pending.name }}</strong> gokt: {{ game.pending.guess }}</p><p v-else>Wachten op een gok van {{ game.order.find((p: any) => p.id === game.turn_player_id)?.name }}.</p>
    <div v-if="game.pending" class="host-top10"><Button v-for="item in host.question?.answer?.items || []" :key="item.rank" :disabled="busy || game.found.some((f: any) => f.rank === item.rank)" @click="act('mode/judge', { action: 'approve', rank: item.rank })">Goed: plek {{ item.rank }} — {{ item.text }}</Button><Button danger class="wide" :disabled="busy" @click="act('mode/judge', { action: 'reject' })">Fout: leven eraf</Button></div>
  </section>
</template>
