<script lang="ts">
  // Shows a translated sentence with the person's name in bold, without `{@html}`:
  // names are user input and must never be parsed as markup.
  let { message, name }: { message: (params: { name: string }) => string; name: string } = $props();

  const marker = "\u0000";
  const parts = $derived(message({ name: marker }).split(marker));
</script>

{parts[0]}<strong>{name}</strong>{parts[1] ?? ""}
