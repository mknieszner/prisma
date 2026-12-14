// Create one search handler for each independent input.
export function createSearch(find, show) {
  let latest = 0;
  return async query => {
    const id = ++latest;
    const result = await find(query);
    if (id !== latest) return;
    show(result);
  };
}
