'use strict';

// The panel harness runs the real mount() against this small DOM. These tests
// cover the selectors, parsing and element helpers that the panel uses.

const assert = require('node:assert/strict');
const test = require('node:test');

const { createDocument } = require('./panel-dom');
const { loadPanel } = require('./panel-harness');

test('text nodes keep their text and detach from a parent', () => {
  const document = createDocument();
  const text = document.createTextNode('old');
  text.textContent = 7;
  assert.equal(text.textContent, '7');
  document.body.appendChild(text);
  text.remove();
  assert.equal(text.parentNode, null);
  assert.deepEqual(document.body.childNodes, []);
  text.remove();
});

test('class, id and data attributes are readable', () => {
  const document = createDocument();
  const element = document.createElement('div');
  element.id = 'panel';
  element.className = 'one two';
  element.setAttribute('data-quest-id', 'daily');
  assert.equal(element.id, 'panel');
  assert.equal(document.getElementById('panel'), element);
  assert.equal(element.classList.contains('two'), true);
  element.classList.add('three', 'one');
  assert.equal(element.className, 'one two three');
  element.classList.remove('two');
  assert.equal(element.className, 'one three');
  assert.deepEqual(element.dataset, { questId: 'daily' });
});

test('an element click runs its listener and can cancel the event', () => {
  const document = createDocument();
  const button = document.createElement('button');
  let cancelled = false;
  button.addEventListener('click', (event) => { event.preventDefault(); cancelled = true; });
  button.click();
  assert.equal(cancelled, true);
});

test('closest walks to an ancestor and stops at the edge', () => {
  const document = createDocument();
  const root = document.createElement('section');
  root.className = 'outer';
  root.innerHTML = '<div><p id="leaf">text</p></div>';
  const leaf = root.querySelector('#leaf');
  assert.equal(leaf.closest('.outer'), root);
  assert.equal(leaf.closest('.missing'), null);
  leaf.remove();
  assert.equal(root.querySelector('#leaf'), null);
});

test('querySelectorAll reads descendant chains and lists', () => {
  const document = createDocument();
  const root = document.createElement('main');
  root.innerHTML = '<section class="card"><b class="name">one</b></section>' +
    '<section class="card"><b class="name">two</b></section>';
  assert.equal(root.querySelectorAll('.card').length, 2);
  assert.equal(root.querySelectorAll('.card .name').length, 2);
  assert.equal(root.querySelectorAll('.card, .name').length, 4);
  assert.equal(root.querySelector('.missing'), null);
  assert.equal(root.querySelectorAll('.missing').length, 0);
});

test('the parser handles comments, declarations and quoted brackets', () => {
  const document = createDocument();
  const root = document.createElement('div');
  root.innerHTML = '<!-- <b>hidden</b> --><!doctype html>' +
    '<a title="1 > 0" href=/home>a &amp; b</a><input disabled><br/>';
  assert.equal(root.children.length, 3);
  const link = root.querySelector('a');
  assert.equal(link.getAttribute('title'), '1 > 0');
  assert.equal(link.getAttribute('href'), '/home');
  assert.equal(link.textContent, 'a & b');
  assert.equal(root.querySelector('input').hasAttribute('disabled'), true);
  assert.equal(root.querySelector('br').outerHTML, '<br>');
  assert.equal(link.outerHTML, '<a title="1 > 0" href="/home">a & b</a>');
});

test('an incomplete tag stays text and an unclosed comment is dropped', () => {
  const document = createDocument();
  const root = document.createElement('div');
  root.innerHTML = 'before <span';
  assert.equal(root.textContent, 'before <span');
  root.innerHTML = '<!-- never closed';
  assert.equal(root.textContent, '');
});

test('the harness storage and console stubs are callable', () => {
  const { context } = loadPanel();
  context.localStorage.setItem('key', 1);
  assert.equal(context.localStorage.getItem('key'), '1');
  context.localStorage.removeItem('key');
  assert.equal(context.localStorage.getItem('key'), null);
  context.console.log('ignored');
  context.console.error('ignored');
  context.console.warn('ignored');
  context.addEventListener('load', () => {});
});

test('a last-child selector checks the final sibling', () => {
  const document = createDocument();
  const root = document.createElement('div');
  root.innerHTML = '<i>first</i><i>last</i>';
  const items = root.querySelectorAll('i');
  assert.deepEqual(root.querySelectorAll('i:last-child'), [items[1]]);
  assert.equal(root.querySelectorAll('i:last-child')[0].textContent, 'last');
});
