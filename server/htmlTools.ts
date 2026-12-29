import { parse, type DefaultTreeAdapterTypes } from 'parse5';

type Node = DefaultTreeAdapterTypes.Node;
export type Element = DefaultTreeAdapterTypes.Element;

export const pageElements = (html: string) => elements(parse(html));

export const attr = (node: Element, name: string) => node.attrs.find(entry => entry.name === name)?.value ?? '';
export const has = (node: Element, name: string) => attr(node, 'class').split(/\s+/).includes(name);

export function elements(root: Node): Element[] {
  const result: Element[] = [];
  const stack: Node[] = [root];
  while (stack.length) {
    const node = stack.pop()!;
    if (node !== root && 'tagName' in node) result.push(node);
    if ('childNodes' in node) stack.push(...node.childNodes.slice().reverse());
  }
  return result;
}

export function text(node: Node | undefined): string {
  if (!node) return '';
  const parts: string[] = [];
  const stack: Node[] = [node];
  while (stack.length) {
    const item = stack.pop()!;
    if ('value' in item) parts.push(item.value);
    else if ('childNodes' in item && !('tagName' in item && ['script', 'style'].includes(item.tagName))) {
      stack.push(...item.childNodes.slice().reverse());
    }
  }
  return parts.join('').replace(/\s+/g, ' ').trim();
}

export const slug = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').replace(/\u0153/g, 'oe').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
