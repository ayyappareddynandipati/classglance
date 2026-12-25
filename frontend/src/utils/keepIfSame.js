/**
 * `prev` when `next` has the same content, else `next`. React skips drawing when the state is the same
 * object, and every answer from the server is a new object. Only for plain data, like JSON.
 */
export const keepIfSame = (prev, next) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next);
