import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditableCollectionController } from '../../src/ui/controllers/editable-collection-controller.js';
function fixture() {
  const items = [{ id: 'one', value: 1 }],
    renders = [],
    saved = [];
  const service = {
    find: id => items.find(item => item.id === id) || null,
    remove: id => {
      const index = items.findIndex(item => item.id === id);
      return index < 0 ? null : items.splice(index, 1)[0];
    },
    update: (id, value) => {
      const item = items.find(entry => entry.id === id);
      Object.assign(item, value);
      return item;
    },
  };
  return {
    items,
    renders,
    saved,
    controller: createEditableCollectionController({
      service,
      clone: value => ({ ...value }),
      render: () => renders.push(true),
      normalize: value => ({ ...value, value: Math.max(0, value.value) }),
      onSaved: value => saved.push(value),
    }),
  };
}
test('edita por rascunho sem alterar o registro antes de salvar', () => {
  const { items, controller, saved } = fixture();
  controller.begin('one');
  controller.update('value', 4);
  assert.equal(items[0].value, 1);
  controller.save();
  assert.equal(items[0].value, 4);
  assert.equal(saved.length, 1);
});
test('cancelar uma inclusão temporária remove somente o novo registro', () => {
  const { items, controller } = fixture();
  items.push({ id: 'new', value: 0 });
  controller.begin('new', { isNew: true });
  controller.cancel();
  assert.deepEqual(items, [{ id: 'one', value: 1 }]);
});

test('salvar uma linha nova tira a marca unsaved', () => {
  const { items, controller } = fixture();
  items.push({ id: 'new', value: 0, unsaved: true });
  controller.begin('new', { isNew: true });
  controller.save();
  assert.equal(items.find(item => item.id === 'new').unsaved, undefined);
});
