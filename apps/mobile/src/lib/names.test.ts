/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialsOf } from './names.ts';

test('initials from names', () => {
  assert.equal(initialsOf('Saad Abdulgafar'), 'SA');
  assert.equal(initialsOf('  adeola  '), 'A');
  assert.equal(initialsOf('Mary Jane Okafor'), 'MO');
  assert.equal(initialsOf('saad@example.com'), 'S');
  assert.equal(initialsOf(''), '?');
  assert.equal(initialsOf('Ọlá Bẹ̀llọ'), 'ỌB');
});
