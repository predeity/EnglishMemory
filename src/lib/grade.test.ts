import { describe, it, expect } from 'vitest';
import { grade, finalScore, letter, hintFor } from './grade';

describe('grade', () => {
  it('perfect answer ignoring case and punctuation', () => {
    const r = grade("I've been trying to learn English.", 'i have been trying to learn english');
    expect(r.accuracy).toBe(100);
    expect(r.words.every(w => w.status === 'ok')).toBe(true);
  });
  it('contraction either way', () => {
    expect(grade("I didn't know it was hard.", 'I did not know it was hard').accuracy).toBe(100);
    expect(grade('She has been there.', "She's been there.").accuracy).toBe(100);
    expect(grade("We'd already left.", 'We had already left.').accuracy).toBe(100);
    expect(grade("I won't go.", 'I will not go').accuracy).toBe(100);
  });
  it('marks missing and wrong words', () => {
    const r = grade('I used to play the piano every day.', 'I used to play piano everyday day');
    const st = r.words.map(w => w.status);
    expect(st[4]).toBe('missing'); // the
    expect(r.accuracy).toBeLessThan(100);
  });
  it('wrong word records typed text', () => {
    const r = grade('I went to Paris.', 'I go to Paris.');
    expect(r.words[1]).toMatchObject({ status: 'wrong', typed: 'go' });
    expect(r.accuracy).toBe(75);
  });
  it('extra words lower accuracy', () => {
    const r = grade('I like tea.', 'I really like tea.');
    expect(r.extras.map(e => e.text)).toEqual(['really']);
    expect(r.accuracy).toBe(75);
  });
  it('empty answer', () => {
    const r = grade('Hello there.', '');
    expect(r.accuracy).toBe(0);
    expect(r.words.every(w => w.status === 'missing')).toBe(true);
  });
  it('score and letter', () => {
    expect(finalScore(100, 2)).toBe(96);
    expect(letter(95)).toBe('A');
    expect(letter(94.9)).toBe('B');
    expect(letter(70)).toBe('C');
    expect(letter(69)).toBe('D');
  });
  it('hint gives next word first letter', () => {
    expect(hintFor("I've been trying.", "I've")).toBe('b___');
    expect(hintFor("I've been trying.", "I've been")).toBe('t_____');
    expect(hintFor('Hi.', 'Hi')).toBe(null);
  });
});
