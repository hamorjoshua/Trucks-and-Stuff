// Decode once after the first gesture. A shared gain also silences in-flight clicks.
const samples = new Map();
let context,
  output,
  loading,
  enabled = false;
export async function setSound(on) {
  enabled = on;
  if (!on && !context) return;
  context ??= new (window.AudioContext || window.webkitAudioContext)();
  if (!output) {
    output = context.createGain();
    output.connect(context.destination);
  }
  output.gain.value = on ? 0.72 : 0;
  if (!on) return;
  await context.resume();
  loading ??= Promise.all(
    ["punch", "stamp", "click", "slide", "ratchet"].map(async (name) => {
      const response = await fetch(
        new URL("../../../public/office/" + name + ".wav", import.meta.url),
      );
      if (!response.ok) throw new Error("Could not load " + name);
      samples.set(
        name,
        await context.decodeAudioData(await response.arrayBuffer()),
      );
    }),
  ).catch((error) => {
    loading = undefined;
    throw error;
  });
  await loading;
}
export function play(name, delay = 0) {
  if (!enabled || !samples.has(name) || context.state !== "running") return;
  const source = context.createBufferSource();
  source.buffer = samples.get(name);
  source.connect(output);
  source.start(context.currentTime + delay);
  source.onended = () => source.disconnect();
}
