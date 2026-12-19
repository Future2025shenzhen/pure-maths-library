import {shuffle} from './core.js?v=15';

export const validAnswer = value => typeof value === 'string' && /^[A-D]$/.test(value);

// A round takes a snapshot of the filters. Saving a result must not remove the
// current question halfway through a session in the "undone" view.
export class Session {
  constructor(pool, count, instant) {
    if (!pool.length || (count === null ? !instant :
        !Number.isInteger(count) || count < 1 || count > pool.length)) {
      throw new RangeError('题量超出可用范围');
    }
    this.pool = pool;
    this.instant = instant;
    this.count = count;
    this.deck = shuffle(pool);
    this.items = [];
    this.answered = 0;
    this.finished = false;
    for (let i = 0; i < (count ?? 1); i++) this.append();
  }

  append() {
    if (!this.deck.length) {
      this.deck = shuffle(this.pool);
      if (this.deck.length > 1 && this.deck.at(-1).id === this.items.at(-1).question.id) {
        this.deck.unshift(this.deck.pop());
      }
    }
    this.items.push({question: this.deck.pop(), choice: null});
  }

  choose(index, choice) {
    const item = this.items[index];
    if (this.finished || !validAnswer(choice) || (this.instant && item.choice)) return false;
    if (!item.choice) this.answered++;
    item.choice = choice;
    return true;
  }

  finish() {
    if (this.finished || !this.answered || (!this.instant && this.answered !== this.count)) return false;
    this.finished = true;
    this.items = this.items.filter(item => item.choice);
    return true;
  }

  get wrong() {
    return this.items.filter(item => item.choice && item.choice !== item.question.answer);
  }
}
