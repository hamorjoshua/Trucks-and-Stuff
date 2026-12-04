// Both the production game and the phone compositions use the same print plates.
const plates = import.meta.glob('./art/plates/*.webp', { eager: true, import: 'default' });

export function engraving(subject, className = 'engraving') {
  const src = plates[`./art/plates/${subject}.webp`];
  return src ? `<img class="${className}" src="${src}" alt="" draggable="false">` : '';
}
