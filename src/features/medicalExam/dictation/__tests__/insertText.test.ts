import { asName, insertSpoken, spokenNumbers } from '../insertText';

describe('insertSpoken', () => {
  it('adds the spaces speech does not carry, and none before punctuation', () => {
    expect(insertSpoken('Bosh og‘rig‘i', 13, 13, 'uch kun.')).toEqual({ value: 'Bosh og‘rig‘i uch kun.', caret: 22 });
    expect(insertSpoken('a, b', 1, 1, 'x').value).toBe('a x, b');
    expect(insertSpoken('', 0, 0, 'Sog‘lom.').value).toBe('Sog‘lom.');
  });
  it('replaces the selection and respects the limit', () => {
    expect(insertSpoken('eski matn', 0, 4, 'yangi').value).toBe('yangi matn');
    expect(insertSpoken('abc', 3, 3, 'defgh', 6).value).toBe('abc de');
    expect(insertSpoken('abc', 3, 3, 'x', 3).value).toBe('abc');
  });
});

it('a diagnosis name is one line without a final dot', () => {
  expect(asName(' Gastrit,\n surunkali. ')).toBe('Gastrit, surunkali');
});

it('numbers to check: doses, pressure, dates — each once', () => {
  expect(spokenNumbers('150/90, 500 mg, 2 marta, 500 mg')).toEqual(['150/90', '500', '2']);
});
