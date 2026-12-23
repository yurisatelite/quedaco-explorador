import test from 'node:test';
import assert from 'node:assert/strict';
import {ID} from '../src/core.mjs';
import {createApi} from '../src/api.mjs';
import {createExplorerLayer} from '../src/layer.mjs';
import {mockGame} from '../tools/fixture.mjs';

class Container {
  children = [];
  addChild(child) {this.children.push(child); return child;}
  removeChildren() {const children = this.children; this.children = []; return children;}
  destroy() {this.destroyed = true;}
}
class Graphics extends Container {
  commands = [];
  lineStyle(...args) {this.commands.push(['line', ...args]); return this;}
  beginFill(...args) {this.commands.push(['fill', ...args]); return this;}
  drawPolygon(...args) {this.commands.push(['polygon', ...args]); return this;}
  drawRect(...args) {this.commands.push(['rect', ...args]); return this;}
  drawRoundedRect(...args) {this.commands.push(['pill', ...args]); return this;}
  clear() {this.commands = []; return this;}
  endFill() {return this;}
}
class Text extends Container {
  anchor = {set() {}}; position = {set() {}};
  constructor(text, style) {super(); this.text = text; this.style = style;}
}
class InteractionLayer extends Container {
  static get layerOptions() {return {baseClass: InteractionLayer};}
  async _draw() {}
  async _tearDown() {}
}
async function setup() {
  globalThis.PIXI = {Container, Graphics, Text};
  globalThis.foundry = {canvas: {layers: {InteractionLayer}}};
  const game = globalThis.game = mockGame(), scene = game.scenes.get('sceneA');
  const points = () => Array.from({length: 8}, (_, i) => Array.from({length: 9}, (_, j) => ({i, j, center: scene.grid.getCenterPoint({i, j})}))).flat();
  scene.grid.getOffset = point => points().sort((a,b) => Math.hypot(a.center.x-point.x,a.center.y-point.y)-Math.hypot(b.center.x-point.x,b.center.y-point.y))[0];
  globalThis.canvas = {scene, stage: {listeners: new Set(), on(name, fn) {this.listeners.add(fn);}, off(name, fn) {this.listeners.delete(fn);}}, dimensions: {rect: scene.dimensions.sceneRect}};
  globalThis.ui = {controls: {tool: {name: 'toggle'}}};
  globalThis.window = new EventTarget();
  const jobs = [], errors = [], opened = [], notes = []; let selected;
  const api = createApi(game, {select: hex => {selected = hex.id;}});
  await api.configureScene(scene.id, {enabled: true});
  const Layer = createExplorerLayer({getApi: () => api, getSelection: () => selected, open: () => opened.push(1), openNotes: id => notes.push(id), report: fn => {const job = Promise.resolve().then(fn).catch(e => errors.push(e.message)); jobs.push(job); return job;}});
  const layer = new Layer(); await layer._draw({});
  const at = (i, j, extra = {}) => ({getLocalPosition: () => scene.grid.getCenterPoint({i, j}), ...extra});
  const state = (i, j) => api.getHex(`sceneA:${i}:${j}`).state, settle = () => Promise.all(jobs);
  return {game, scene, api, Layer, layer, jobs, errors, opened, notes, at, state, settle};
}
const pointer = (type, x, y, button = 2) => Object.assign(new Event(type), {clientX: x, clientY: y, button});
test('right releases, left blocks, at once, with no window opened', async () => {
  const f = await setup(), controls = f.Layer.prepareSceneControls();
  assert.equal(controls.layer, ID); assert.equal(controls.activeTool, 'toggle');
  assert.deepEqual(Object.keys(controls.tools), ['toggle', 'explored', 'partial', 'hidden', 'opacity', 'panel']);
  f.layer._onClickRight(f.at(1, 1)); await f.settle();
  assert.equal(f.state(1, 1), 'explored');
  f.layer.refresh();
  assert.deepEqual(f.layer.display.children.filter(c => c instanceof Text).map(t => t.text), [f.api.getHex('sceneA:1:1').shortCode]);
  await f.api.updateHex('sceneA:1:1', {name: 'Ponte', gmNotes: 'Emboscada'});
  f.layer._onClickLeft(f.at(1, 1)); await f.settle();
  assert.equal(f.state(1, 1), 'hidden');
  assert.equal(f.api.getHex('sceneA:1:1').name, 'Ponte'); assert.equal(f.api.getHex('sceneA:1:1').gmNotes, 'Emboscada');
  await f.api.setState('sceneA:1:1', 'partial');
  f.layer._onClickRight(f.at(1, 1)); await f.settle(); assert.equal(f.state(1, 1), 'explored');
  assert.deepEqual(f.opened, []); assert.deepEqual(f.errors, []);
});
test('quick opposite clicks on one area keep the last one', async () => {
  const f = await setup();
  f.layer._onClickRight(f.at(1, 1)); f.layer._onClickLeft(f.at(1, 1)); f.layer._onClickRight2(f.at(1, 2)); await f.settle();
  assert.equal(f.state(1, 1), 'hidden'); assert.equal(f.state(1, 2), 'explored');
});
test('right press releases only when let go without panning the map', async () => {
  const f = await setup(), press = () => f.layer._onClickRight(f.at(1, 1, {buttons: 2, clientX: 100, clientY: 100}));
  press(); window.dispatchEvent(pointer('pointermove', 160, 100)); window.dispatchEvent(pointer('pointerup', 100, 100));
  await f.settle(); assert.equal(f.state(1, 1), 'hidden');
  press(); window.dispatchEvent(pointer('pointercancel', 100, 100)); window.dispatchEvent(pointer('pointerup', 100, 100));
  await f.settle(); assert.equal(f.state(1, 1), 'hidden');
  press(); window.dispatchEvent(pointer('pointermove', 102, 101)); window.dispatchEvent(pointer('pointerup', 102, 101));
  await f.settle(); assert.equal(f.state(1, 1), 'explored');
});
test('the number opens the notes without blocking the area, for the GM and for players', async () => {
  const f = await setup();
  await f.api.setState('sceneA:1:1', 'explored'); f.layer.refresh();
  const {x, y} = f.layer.badges[0], click = {getLocalPosition: () => ({x, y})};
  f.layer._onClickLeft(click); await f.settle();
  assert.deepEqual(f.notes, ['sceneA:1:1']); assert.equal(f.state(1, 1), 'explored');
  f.game.user.isGM = false; f.layer.refresh(); f.layer._onClickLeft(click); await f.settle();
  assert.equal(f.notes.length, 2);
  f.game.user.isGM = true; ui.controls.tool.name = 'hidden'; f.layer._onClickLeft(click); await f.settle();
  assert.equal(f.notes.length, 2); assert.equal(f.state(1, 1), 'hidden');
});
test('players cannot change exploration with either button', async () => {
  const f = await setup(); f.game.user.isGM = false;
  f.layer._onClickRight(f.at(1, 1)); f.layer._onClickLeft(f.at(1, 1)); await f.settle();
  assert.equal(f.state(1, 1), 'hidden'); assert.equal(f.Layer.prepareSceneControls().tools.panel.visible, false);
});
test('shift selects instead of blocking, and shift-drag selects a box', async () => {
  const f = await setup(); await f.api.setState('sceneA:1:1', 'explored');
  f.layer._onClickLeft(f.at(1, 1, {shiftKey: true})); await f.settle(); assert.equal(f.state(1, 1), 'explored');
  assert.equal(f.layer._canDragLeftStart(null, {}), false); assert.equal(f.layer._canDragLeftStart(null, {shiftKey: true}), true);
  let picked; f.api.selectHexes = ids => {picked = ids;};
  f.layer._onDragLeftStart({interactionData: {origin: f.scene.grid.getCenterPoint({i: 1, j: 1})}});
  f.layer._onDragLeftDrop({interactionData: {destination: f.scene.grid.getCenterPoint({i: 1, j: 3})}});
  await f.settle(); assert.deepEqual(picked, ['sceneA:1:1', 'sceneA:1:2', 'sceneA:1:3']);
});
test('hover follows the pointer and the listener leaves with the layer', async () => {
  const f = await setup(); f.layer.hover(f.scene.grid.getCenterPoint({i: 1, j: 1}));
  assert.equal(f.layer.highlight.commands.some(c => c[0] === 'polygon'), true);
  f.layer.hover(null); assert.equal(f.layer.highlight.commands.length, 0);
  assert.equal(canvas.stage.listeners.size, 1); await f.layer._tearDown({}); assert.equal(canvas.stage.listeners.size, 0);
});
test('disabled border cells use dark coverage on canvas for both users and never participate in painting', async () => {
  const f = await setup();
  await f.api.setActive(['sceneA:0:0','sceneA:0:1'],false); f.layer.refresh();
  const graphics = f.layer.display.children[0];
  assert.equal(graphics.commands.filter(c => c[0] === 'polygon').length,72);
  assert.equal(graphics.commands.some(c => c[0] === 'fill' && c[1] === 0xef4444),false);
  ui.controls.tool.name = 'partial';
  f.layer._onDragLeftStart({interactionData:{origin:f.scene.grid.getCenterPoint({i:0,j:0})}});
  assert.equal(f.layer.paint.size,0);
  f.game.user.isGM = false; f.layer.refresh();
  const fills = f.layer.display.children[0].commands.filter(c => c[0] === 'fill');
  assert.deepEqual(fills[0], ['fill',0x111827,1]);
  assert.deepEqual(fills[1], ['fill',0x111827,1]);
  assert.equal(f.Layer.prepareSceneControls().tools.panel.visible,false);
});
test('drag records one batch and cancellation never persists it', async () => {
  const f = await setup(); ui.controls.tool.name = 'partial';
  assert.equal(f.layer._canDragLeftStart(), true);
  f.layer._onDragLeftStart({interactionData: {origin: f.scene.grid.getCenterPoint({i: 1, j: 1})}});
  f.layer._onDragLeftDrop({interactionData: {destination: f.scene.grid.getCenterPoint({i: 1, j: 2})}});
  await Promise.all(f.jobs);
  assert.equal(f.api.getHex('sceneA:1:1').state, 'partial');
  assert.equal(f.api.getHex('sceneA:1:2').state, 'partial');
  f.layer._onDragLeftStart({interactionData: {origin: f.scene.grid.getCenterPoint({i: 1, j: 3})}});
  f.layer._onDragLeftCancel(); assert.equal(f.layer.paint.size, 0);
  assert.equal(f.api.getHex('sceneA:1:3').state, 'hidden');
});
test('player coverage has no hidden labels, no paint controls, and closes on invalid geometry', async () => {
  const f = await setup(); f.game.user.isGM = false; f.layer.refresh();
  assert.equal(f.layer.display.children.filter(c => c instanceof Text).length, 0);
  assert.equal(f.Layer.prepareSceneControls().tools.explored.visible, false);
  assert.equal(f.layer._canDragLeftStart(), false);
  const log = console.error; console.error = () => {};
  try {f.scene.grid.size++; f.layer.refresh();} finally {console.error = log;}
  assert.equal(f.layer.display.children.length, 1);
  assert.deepEqual(f.layer.display.children[0].commands[0], ['fill', 0x111827]);
  assert.equal(f.layer.display.children[0].commands[1][0], 'rect');
});
