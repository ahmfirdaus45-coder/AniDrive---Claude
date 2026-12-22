// Pengganti modul Node yang tidak dipakai GramJS di browser.
module.exports = { inspect: { custom: Symbol.for('nodejs.util.inspect.custom') }, promisify: (f) => f, EventEmitter: class {}, constants: {} };
