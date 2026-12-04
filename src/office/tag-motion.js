export function flyTag(key, old, next = key.getBoundingClientRect()) {
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    key.style.zIndex = "8";
    const flight = key.animate(
      [
        {
          transform: `translate(${old.left - next.left}px,${old.top - next.top}px)`,
        },
        {
          transform: `translate(${(old.left - next.left) * 0.6}px,${(old.top - next.top) * 0.6 - 20}px) rotate(-7deg)`,
        },
        { transform: "rotate(4deg)", offset: 0.84 },
        { transform: "rotate(0deg)" },
      ],
      { duration: 670, easing: "ease-in-out" },
    );
    flight.onfinish = () => (key.style.zIndex = "");
  }
  if (old.bottom > 0 && old.top < innerHeight)
    key.focus({ preventScroll: true });
}
