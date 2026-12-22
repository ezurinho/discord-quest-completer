'use strict';

// A DOM small enough for the panel. It parses the markup mount() and
// cardFor() build, keeps a tree, and answers the selectors those two use.
// This is test scaffolding, not a browser: no layout, no events, no network.

const VOID_TAGS = new Set(['input', 'br', 'img', 'hr', 'meta', 'link']);

class Node {
  constructor(type, name = '') {
    this.nodeType = type;
    this.nodeName = name;
    this.parentNode = null;
    this.childNodes = [];
  }

  get children() {
    return this.childNodes.filter((node) => node.nodeType === 1);
  }

  get textContent() {
    if (this.nodeType === 3) return this.text;
    return this.childNodes.map((node) => node.textContent).join('');
  }

  set textContent(value) {
    if (this.nodeType === 3) {
      this.text = String(value);
      return;
    }
    this.childNodes = [];
    if (value !== '' && value != null) this.appendChild(new Text(String(value)));
  }

  appendChild(node) {
    node.parentNode = this;
    this.childNodes.push(node);
    return node;
  }

  remove() {
    if (!this.parentNode) return;
    const index = this.parentNode.childNodes.indexOf(this);
    if (index >= 0) this.parentNode.childNodes.splice(index, 1);
    this.parentNode = null;
    // A removed node must not answer getElementById: otherwise a closed panel
    // still looks open to the next mount.
    const doc = this.ownerDocument;
    const id = typeof this.getAttribute === 'function' ? this.getAttribute('id') : null;
    if (doc && id && doc.index.get(id) === this) doc.index.delete(id);
  }
}

class Text extends Node {
  constructor(text) {
    super(3, '#text');
    this.text = text;
  }
}

class Element extends Node {
  constructor(tag, ownerDocument) {
    super(1, tag.toUpperCase());
    this.tagName = tag.toUpperCase();
    this.ownerDocument = ownerDocument;
    this.attributes = new Map();
    this.style = {};
    this.listeners = new Map();
    this.scrollTop = 0;
    this.checked = false;
    this.disabled = false;
    this.offsetLeft = 0;
    this.offsetTop = 0;
  }

  get id() { return this.getAttribute('id') || ''; }
  set id(value) { this.setAttribute('id', value); }
  get hidden() { return this.hasAttribute('hidden'); }
  set hidden(value) { if (value) this.setAttribute('hidden', 'hidden'); else this.attributes.delete('hidden'); }
  get className() { return this.getAttribute('class') || ''; }
  set className(value) { this.setAttribute('class', value); }
  get dataset() {
    const out = {};
    for (const [key, value] of this.attributes) {
      if (key.startsWith('data-')) out[key.slice(5).replace(/-(\w)/g, (m, c) => c.toUpperCase())] = value;
    }
    return out;
  }
  get classList() {
    const self = this;
    return {
      add: (...names) => self.setAttribute('class', [...new Set([...self.className.split(/\s+/).filter(Boolean), ...names])].join(' ')),
      remove: (...names) => self.setAttribute('class', self.className.split(/\s+/).filter((name) => name && !names.includes(name)).join(' ')),
      contains: (name) => self.className.split(/\s+/).includes(name),
    };
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
    if (name === 'id') this.ownerDocument.index.set(String(value), this);
  }
  getAttribute(name) { return this.attributes.has(name) ? this.attributes.get(name) : null; }
  hasAttribute(name) { return this.attributes.has(name); }

  get innerHTML() { return this.childNodes.map(serialize).join(''); }
  set innerHTML(html) {
    this.childNodes = [];
    for (const node of parse(String(html), this.ownerDocument)) this.appendChild(node);
  }
  get outerHTML() { return serialize(this); }

  appendChild(node) {
    node.parentNode = this;
    this.childNodes.push(node);
    return node;
  }

  addEventListener(type, handler) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(handler);
  }

  focus() { this.ownerDocument.activeElement = this; }
  setPointerCapture() {}
  releasePointerCapture() {}

  click() {
    const event = { target: this, preventDefault() {}, key: '' };
    for (const handler of this.listeners.get('click') || []) handler(event);
  }

  input(value) {
    this.value = String(value);
    const event = { target: this, preventDefault() {}, key: '' };
    for (const handler of this.listeners.get('input') || []) handler(event);
  }

  closest(selector) {
    let node = this;
    while (node && node.nodeType === 1) {
      if (matches(node, selector)) return node;
      node = node.parentNode;
    }
    return null;
  }

  querySelector(selector) {
    return querySelectorAll(this, selector)[0] || null;
  }

  querySelectorAll(selector) {
    return querySelectorAll(this, selector);
  }
}

function serialize(node) {
  if (node.nodeType === 3) return node.text;
  const attrs = [...node.attributes].map(([key, value]) => ` ${key}="${value}"`).join('');
  const tag = node.tagName.toLowerCase();
  if (VOID_TAGS.has(tag)) return `<${tag}${attrs}>`;
  return `<${tag}${attrs}>${node.childNodes.map(serialize).join('')}</${tag}>`;
}

function parse(html, ownerDocument) {
  const root = new Node(1, '#fragment');
  const stack = [root];
  let i = 0;
  const pushText = (text) => {
    if (text) stack[stack.length - 1].appendChild(new Text(decode(text)));
  };
  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt < 0) { pushText(html.slice(i)); break; }
    pushText(html.slice(i, lt));
    if (html.startsWith('<!--', lt)) {
      const end = html.indexOf('-->', lt + 4);
      i = end < 0 ? html.length : end + 3;
      continue;
    }
    if (html[lt + 1] === '!') {
      const end = html.indexOf('>', lt);
      i = end < 0 ? html.length : end + 1;
      continue;
    }
    const gt = findTagEnd(html, lt + 1);
    if (gt < 0) { pushText(html.slice(lt)); break; }
    const raw = html.slice(lt + 1, gt).trim();
    if (raw.startsWith('/')) {
      const name = raw.slice(1).trim().toLowerCase();
      for (let depth = stack.length - 1; depth > 0; --depth) {
        if (stack[depth].tagName.toLowerCase() === name) { stack.length = depth; break; }
      }
    } else {
      const selfClosing = raw.endsWith('/');
      const body = selfClosing ? raw.slice(0, -1).trim() : raw;
      const match = body.match(/^([a-zA-Z0-9-]+)/);
      if (match) {
        const tag = match[1].toLowerCase();
        const element = new Element(tag, ownerDocument);
        const attrText = body.slice(match[0].length);
        for (const attr of attrText.matchAll(/([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
          const name = attr[1];
          const value = attr[2] ?? attr[3] ?? attr[4] ?? '';
          element.setAttribute(name, decode(value));
        }
        stack[stack.length - 1].appendChild(element);
        if (!selfClosing && !VOID_TAGS.has(tag)) stack.push(element);
      }
    }
    i = gt + 1;
  }
  return root.childNodes;
}

function findTagEnd(html, start) {
  let quote = null;
  for (let i = start; i < html.length; ++i) {
    const ch = html[i];
    if (quote) { if (ch === quote) quote = null; }
    else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '>') return i;
  }
  return -1;
}

function decode(text) {
  return text.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
}

function parseSimple(selector) {
  const parts = { tag: '', id: '', classes: [], attrs: [], last: false };
  let text = selector.trim();
  if (text.endsWith(':last-child')) { parts.last = true; text = text.slice(0, -11); }
  const tag = text.match(/^[a-zA-Z][a-zA-Z0-9-]*/);
  if (tag) { parts.tag = tag[0].toUpperCase(); text = text.slice(tag[0].length); }
  for (const match of text.matchAll(/([#.])([A-Za-z0-9_-]+)|\[([^\]]+)\]/g)) {
    if (match[1] === '#') parts.id = match[2];
    else if (match[1] === '.') parts.classes.push(match[2]);
    else parts.attrs.push(match[3]);
  }
  return parts;
}

function matches(node, selector) {
  const parsed = parseSimple(selector);
  if (parsed.tag && node.tagName !== parsed.tag) return false;
  if (parsed.id && node.id !== parsed.id) return false;
  const classes = node.className.split(/\s+/);
  if (parsed.classes.some((name) => !classes.includes(name))) return false;
  for (const attr of parsed.attrs) {
    const [name, value] = attr.split('=').map((part) => part.trim());
    if (!node.hasAttribute(name)) return false;
    if (value && node.getAttribute(name) !== value.replace(/^"|"$/g, '')) return false;
  }
  if (parsed.last && node.parentNode) {
    const siblings = node.parentNode.children;
    if (siblings[siblings.length - 1] !== node) return false;
  }
  return true;
}

function querySelectorAll(root, selector) {
  const groups = selector.split(',').map((part) => part.trim().split(/\s+/)).filter((g) => g.length);
  const found = [];
  const visit = (node, chain, index) => {
    for (const child of node.children) {
      if (matches(child, chain[index])) {
        if (index === chain.length - 1) { if (!found.includes(child)) found.push(child); }
        else visit(child, chain, index + 1);
      }
      visit(child, chain, index);
    }
  };
  for (const chain of groups) visit(root, chain, 0);
  return found;
}

function createDocument() {
  const document = {
    index: new Map(),
    listeners: new Map(),
    createElement(tag) { return new Element(tag, document); },
    createTextNode(text) { return new Text(text); },
    getElementById(id) { return document.index.get(id) || null; },
    querySelector(selector) { return querySelectorAll(document.body, selector)[0] || null; },
    querySelectorAll(selector) { return querySelectorAll(document.body, selector); },
    addEventListener() {},
  };
  document.head = new Element('head', document);
  document.body = new Element('body', document);
  document.activeElement = document.body;
  document.documentElement = new Element('html', document);
  document.documentElement.appendChild(document.head);
  document.documentElement.appendChild(document.body);
  return document;
}

module.exports = { createDocument, Element, Text };
