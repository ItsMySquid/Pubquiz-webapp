<script setup lang="ts">
import { computed } from 'vue';
import Card from '../../components/base/Card.vue';
import Button from '../../components/base/Button.vue';
const props = defineProps<{ host: any; act: (a: string, b?: any) => void; busy: boolean }>();
const meme = computed(() => props.host?.state?.meme);
const caps = computed(() => meme.value?.captions || []);
const stage = computed(() => meme.value?.stage);
</script>

<template>
  <Card v-if="meme" class="stack">
    <h2>Meme ronde</h2>
    <template v-if="stage === 'caption'">
      <p>Caption-fase loopt (of klaar). Klik <b>Onthullen</b> en loop daarna hier de captions door.</p>
      <Button :disabled="busy" @click="act('mode/review', { idx: 0 })">Start caption-review →</Button>
    </template>
    <template v-else-if="stage === 'review'">
      <div class="row">
        <Button :disabled="busy" @click="act('mode/review', { dir: -1 })">◀ Vorige</Button>
        <strong>Caption {{ (meme.idx ?? 0) + 1 }} / {{ caps.length }}</strong>
        <Button :disabled="busy" @click="act('mode/review', { dir: 1 })">Volgende ▶</Button>
      </div>
      <Button primary :disabled="busy" @click="act('mode/openvote')">🗳️ Start stemming</Button>
    </template>
    <template v-else-if="stage === 'vote'">
      <p>{{ meme.voters?.length || 0 }} van {{ host.players.length }} gestemd. Klik de winnaar aan:</p>
      <div class="stack">
        <Button v-for="(c, i) in caps" :key="i" :disabled="busy" @click="act('mode/pick', { idx: i })">
          {{ meme.tally?.[i] || 0 }}× — “{{ c.caption }}”
        </Button>
      </div>
    </template>
    <template v-else-if="stage === 'done'">
      <p>🏆 Winnaar: “{{ caps[meme.winner]?.caption }}” — {{ caps[meme.winner]?.name }} ({{ meme.tally?.[meme.winner] || 0 }} stemmen)</p>
    </template>
  </Card>
</template>
