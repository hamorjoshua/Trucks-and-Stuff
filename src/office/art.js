// Static review pages can also be served directly from the repository.
const root = import.meta.env?.BASE_URL === undefined
  ? new URL('../../public/office/', import.meta.url)
  : new URL(import.meta.env.BASE_URL + 'office/', document.baseURI);
export const art = name => new URL(name, root).href;
