// Generated templates retain interactive nodes across clock ticks. Explicit keys
// keep moving vehicles and repeated controls attached to their own records.
const key = node => {
  if (node.nodeType !== 1) return null;
  if (node.id) return '#' + node.id;
  if (node.hasAttribute('data-row')) return 'row:' + node.getAttribute('data-row');
  if (node.hasAttribute('data-act')) return node.getAttribute('data-act') + '/' + node.getAttribute('data-key');
  return null;
};

function compatible(a, b) {
  return a.nodeType === b.nodeType && a.nodeName === b.nodeName && key(a) === key(b);
}

function reconcile(parent, incoming) {
  const old = [...parent.childNodes];
  const keyed = new Map(old.filter(key).map(node => [key(node), node]));
  const unused = new Set(old);
  let cursor = parent.firstChild;
  for (const wanted of incoming.childNodes) {
    const identity = key(wanted);
    const existing = identity ? keyed.get(identity) :
      (cursor && compatible(cursor, wanted) ? cursor : old.find(node => unused.has(node) && compatible(node, wanted)));
    const reusable = existing && unused.has(existing) && compatible(existing, wanted);
    const node = reusable ? existing : wanted.cloneNode(true);
    if (node !== cursor) parent.insertBefore(node, cursor);
    if (reusable) {
      unused.delete(node);
      if (node.nodeType === 1) {
        for (const attr of [...node.attributes]) {
          if (!wanted.hasAttribute(attr.name) && !(attr.name === 'open' && node.localName === 'details')) {
            node.removeAttribute(attr.name);
          }
        }
        for (const attr of wanted.attributes) {
          if (node.getAttribute(attr.name) !== attr.value) node.setAttribute(attr.name, attr.value);
        }
        reconcile(node, wanted);
        if (node.localName === 'select' && node.value !== wanted.value) node.value = wanted.value;
      } else if (node.nodeValue !== wanted.nodeValue) {
        node.nodeValue = wanted.nodeValue;
      }
    }
    cursor = node.nextSibling;
  }
  for (const node of unused) node.remove();
}

export function patchMarkup(target, markup) {
  const template = document.createElement('template');
  template.innerHTML = markup;
  reconcile(target, template.content);
}
