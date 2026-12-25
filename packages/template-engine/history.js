// packages/template-engine/history.js
// Undo/Redo command history stack with bounded memory usage.

export class HistoryStack {
  constructor(initialState, maxDepth = 40) {
    this.maxDepth = maxDepth;
    this.stack = [JSON.stringify(initialState)];
    this.index = 0;
  }

  push(state) {
    const serialized = JSON.stringify(state);
    if (serialized === this.stack[this.index]) return;
    if (this.index < this.stack.length - 1) {
      this.stack = this.stack.slice(0, this.index + 1);
    }
    this.stack.push(serialized);
    if (this.stack.length > this.maxDepth) {
      this.stack.shift();
    } else {
      this.index++;
    }
  }

  canUndo() {
    return this.index > 0;
  }

  canRedo() {
    return this.index < this.stack.length - 1;
  }

  undo() {
    if (!this.canUndo()) return null;
    this.index--;
    return JSON.parse(this.stack[this.index]);
  }

  redo() {
    if (!this.canRedo()) return null;
    this.index++;
    return JSON.parse(this.stack[this.index]);
  }

  reset(state) {
    this.stack = [JSON.stringify(state)];
    this.index = 0;
  }

  getInfo() {
    return {
      depth: this.stack.length,
      index: this.index,
      canUndo: this.canUndo(),
      canRedo: this.canRedo()
    };
  }
}
