import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Handlebars from 'handlebars';
import {JSDOM} from 'jsdom';
import {uiFixture} from '../tools/fixture.mjs';
import {createNotesApp, noteTitle} from '../src/notes.mjs';
const template = Handlebars.compile(await readFile(new URL('../templates/notes.hbs', import.meta.url), 'utf8'));

async function setup() {
  const f = await uiFixture(), jobs = [];
  const app = new (createNotesApp({getApi: () => f.api, report: fn => {const job = Promise.resolve().then(fn).catch(e => f.errors.push(e.message)); jobs.push(job); return job;}}))();
  let renders = 0; app.render = () => {renders++; app.rendered = true; return app;}; app.close = () => {app.rendered = false;};
  const draw = async () => {
    const context = await app._prepareContext(), dom = new JSDOM(template(context));
    app.element = dom.window.document.body; app._onRender(context, {});
    return {root: app.element, type(name, value) {const el = app.element.querySelector(`[name="${name}"]`); el.value = value; el.dispatchEvent(new dom.window.Event('input', {bubbles: true}));},
      submit() {app.element.querySelector('form').dispatchEvent(new dom.window.Event('submit', {bubbles: true, cancelable: true}));}};
  };
  return {...f, app, jobs, draw, renders: () => renders};
}
test('a note is saved on its area with a title taken from the first line', async () => {
  const f = await setup(); f.app.show('sceneA:3:3');
  let view = await f.draw(); assert.equal(view.root.querySelector('[name="year"]'), null);
  view.type('text', 'Fogueira ainda quente\nPegadas para o norte'); view.type('visibility', 'public');
  view.submit(); view.submit(); await Promise.all(f.jobs);
  assert.deepEqual(f.errors, []); assert.equal(f.calls.saved.length, 1);
  assert.equal(f.calls.saved[0].title, 'Fogueira ainda quente'); assert.equal(f.calls.saved[0].place.ref, 'sceneA:3:3'); assert.equal(f.calls.saved[0].visibility, 'public');
  view = await f.draw(); assert.equal(view.root.querySelectorAll('[data-note]').length, 1);
  assert.equal(view.root.querySelector('textarea').value, '');
});
test('typing survives unrelated map changes, and a failed save keeps the text', async () => {
  const f = await setup(); f.app.show('sceneA:3:3'); let view = await f.draw();
  view.type('text', 'Rascunho'); const before = f.renders();
  await f.api.setState('sceneA:5:5', 'explored'); f.app.sync(); assert.equal(f.renders(), before);
  f.game.modules.get('quedaco-calendario').api.saveLocationRecord = async () => {throw Error('Sem permissão.');};
  view.submit(); await Promise.all(f.jobs); assert.deepEqual(f.errors, ['Sem permissão.']);
  view = await f.draw(); assert.equal(view.root.querySelector('textarea').value, 'Rascunho');
});
test('players write only where the group is; blocked areas take no notes; no calendar asks the date', async () => {
  const f = await setup(); await f.api.setCurrentLocation('sceneA:2:3');
  f.game.user.isGM = false;
  f.app.show('sceneA:3:3'); assert.equal((await f.draw()).root.querySelector('form'), null);
  f.app.show('sceneA:2:3'); assert.ok((await f.draw()).root.querySelector('form'));
  f.game.user.isGM = true; f.app.show('sceneA:5:5'); assert.match((await f.draw()).root.textContent, /Libere a área/);
  f.game.modules.delete('quedaco-calendario'); f.app.show('sceneA:2:3'); assert.ok((await f.draw()).root.querySelector('[name="cycle"]'));
});
test('titles stay short', () => {assert.equal(noteTitle('  \n Olá\nmundo'), 'Olá'); assert.equal(noteTitle('a'.repeat(90)).length, 60);});
