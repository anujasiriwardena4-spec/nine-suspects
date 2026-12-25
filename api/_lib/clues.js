'use strict';
/* Nine Suspects: the clues a player can ask for. Each clue is a true fact about the case, worked out from the server's
 * answer, in a fixed order per case (asking twice gives the same clue). A clue never names the culprit.
 *   with liars:    1 a witness who is lying, 2 a witness who is honest, 3 which row the culprit is in
 *   with no liars: 1 which row, 2 the coat colour, 3 glasses or not */
const Engine = require('./engine');

const META = /telling the truth|lying|liar|honest/i; // statements about other witnesses help less as a clue
const ROW = ['back', 'middle', 'front'];

function list(found) {
  const c = found.case;
  const pub = Engine.publicCase(c);
  const rv = Engine.reveal(c);
  const W = pub.witnesses, cul = pub.suspects[rv.culprit], word = pub.word;
  const liars = rv.liars;
  const honest = W.map(w => w.i).filter(i => !liars.includes(i));
  const pick = arr => { const plain = arr.find(i => !META.test(W[i].text)); return plain !== undefined ? plain : arr[0]; };
  const row = { kind: 'row', text: `The ${word} is standing in the ${ROW[Math.floor(rv.culprit / 3)]} row of the photograph.` };
  if (liars.length) {
    const l = pick(liars);
    const h = pick(honest);
    return [
      { kind: 'liar', text: `${W[l].name} is lying. Their statement is false.` },
      { kind: 'honest', text: `${W[h].name} is telling the truth. Their statement is true.` },
      row,
    ];
  }
  return [
    row,
    { kind: 'coat', text: `The ${word} is wearing a ${cul.coat} coat.` },
    { kind: 'glasses', text: cul.glasses === 'yes' ? `The ${word} is wearing glasses.` : `The ${word} is not wearing glasses.` },
  ];
}

module.exports = { list, MAX: 3 };
