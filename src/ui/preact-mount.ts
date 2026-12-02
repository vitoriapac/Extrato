import { render as preactRender, type ComponentChild } from 'preact';
import { render as renderToString } from 'preact-render-to-string';

const mountedContainers = new WeakSet<object>();

/**
 * Mounts or reconciles a Preact virtual DOM tree into a container element.
 * Falls back to SSR string rendering for Node test mock containers when `document` is absent.
 *
 * @param vnode The Preact component or virtual node to render.
 * @param container The DOM container element.
 */
export function mountPreact(vnode: ComponentChild, container: Element): void {
  if (!container) return;
  if (typeof document !== 'undefined') {
    if (!mountedContainers.has(container) && container.childNodes?.length > 0) {
      container.replaceChildren();
    }
    mountedContainers.add(container);
    preactRender(vnode, container);
    return;
  }
  if (typeof container === 'object') {
    (container as unknown as { innerHTML: string }).innerHTML = renderToString(
      vnode as Parameters<typeof renderToString>[0]
    );
  }
}

/**
 * Unmounts any active Preact component tree from a container element.
 *
 * @param container The DOM container element to unmount.
 */
export function unmountPreact(container: Element): void {
  if (typeof document === 'undefined' || !container) return;
  mountedContainers.delete(container);
  preactRender(null, container);
}
