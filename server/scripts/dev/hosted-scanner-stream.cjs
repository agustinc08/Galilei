'use strict';
// Loaded only by one isolated victim. Keep the original OS file handle, stream
// and digest. The iterator pauses when the scanner requests its second chunk.
const io = require('node:fs/promises');
const assert = require('node:assert/strict');
module.exports = function instrumentVictim() {
  const open = io.open;
  let armed;
  io.open = async function (name, ...args) {
    const handle = await open(name, ...args);
    if (armed && name === armed.name) {
      const { afterFirstChunk } = armed;
      const create = handle.createReadStream.bind(handle);
      handle.createReadStream = async function* (options) {
        const stream = create({ ...options, highWaterMark: 16 });
        for await (const chunk of stream) {
          yield chunk;
          await afterFirstChunk(chunk.length);
          throw new Error('Expected scanner interruption');
        }
      };
    }
    return handle;
  };
  return async (name, read, afterFirstChunk) => {
    assert.equal(armed, undefined);
    armed = { name, afterFirstChunk };
    try {
      return await read();
    } finally {
      armed = undefined;
      io.open = open;
    }
  };
};
