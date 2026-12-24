import {shuffle} from './core.js?v=15';

export const validAnswer = value => typeof value === 'string' && /^[A-D]$/.test(value);

// A round takes a snapshot of the filters. Saving a result must not remove the
// current question halfway through a session in the "undone" view.
export class Session {
  constructor(pool, count, instant) {
    if (!pool.length || (count !== null &&
        (!Number.isInteger(count) || count < 1 || count > pool.length))) {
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
    if (this.finished || (this.count!==null && this.items.length>=this.count)) return false;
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
    if (!item || this.finished || !validAnswer(choice) || (this.instant && item.choice)) return false;
    if (!item.choice) this.answered++;
    item.choice = choice;
    return true;
  }

  finish(allowBlanks=false) {
    if (this.finished || !allowBlanks && (!this.answered || !this.instant && this.answered!==this.items.length)) return false;
    this.finished = true;
    return true;
  }

  get skipped() {
    return this.items.filter(item => !item.choice);
  }

  get wrong() {
    return this.items.filter(item => item.choice && item.choice !== item.question.answer);
  }

  // Store question IDs only. Rebuild the round against the subject catalogue,
  // regardless of subsequent changes to the filters or saved/done flags.
  snapshot(at,settings) {
    return {
      ids:this.items.map(item=>item.question.id), choices:this.items.map(item=>item.choice),
      deck:this.count===null?this.deck.map(q=>q.id):[],
      pool:this.count===null?this.pool.map(q=>q.id):null,
      count:this.count,instant:this.instant,at,settings
    };
  }

  static restore(data,catalogue) {
    const index=new Map(catalogue.map(q=>[q.id,q]));
    const get=id=>{
      if(!index.has(id))throw Error('部分原题暂不可用，请刷新题库后重试。');
      return index.get(id);
    };
    const {ids,choices,deck,pool,count,instant,at}=data;
    if(!ids?.length||!Number.isInteger(at)||at<0||at>=ids.length||
        choices?.length!==ids.length||choices.some(v=>v!==null&&!validAnswer(v))||
        (count!==null&&ids.length!==count)||typeof instant!=='boolean'||
        (count===null&&!pool?.length)||!Array.isArray(deck))throw Error('无法读取本次进度。');
    const round=Object.create(Session.prototype);
    Object.assign(round,{count,instant,answered:choices.filter(Boolean).length,finished:false,
      pool:(pool||ids).map(get),deck:deck.map(get),
      items:ids.map((id,i)=>({question:get(id),choice:choices[i]}))});
    return round;
  }
}
