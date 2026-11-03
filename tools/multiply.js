/**
 * Functions as Tools
 * Pure JavaScript implementations of multiplication tools.
 */

/**
 * Multiplies two numbers.
 * @param {{ a: number, b: number }} params 
 * @returns {number}
 */
export function multiply({ a, b }) {
    return a * b;
}

/**
 * Multiplies an array of multiple numbers together.
 * @param {{ numbers: number[] }} params 
 * @returns {number}
 */
export function multiplyMany({ numbers }) {
    return numbers.reduce((acc, n) => acc * n, 1);
}
