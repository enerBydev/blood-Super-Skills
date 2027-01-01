export function add(a, b) {
  return a + b;
}

export function classify(n) {
  if (n > 0) return 'positive';
  if (n < 0) return 'negative';
  return 'zero';
}

export function neverCalled(value) {
  return value ? 1 : 0;
}
