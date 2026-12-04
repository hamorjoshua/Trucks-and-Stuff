const folders = [...document.querySelectorAll(".file-drawer a")];
function current() {
  const active =
    folders
      .filter(
        (link) =>
          document.querySelector(link.hash)?.getBoundingClientRect().top <
          innerHeight * 0.36,
      )
      .at(-1) ?? folders[0];
  for (const link of folders) {
    if (link === active) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
}
addEventListener("scroll", current, { passive: true });
addEventListener("resize", current);
addEventListener("load", current);
