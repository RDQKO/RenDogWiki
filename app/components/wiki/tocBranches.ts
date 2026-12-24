type Entry = { level: 1 | 2 | 3 };

// A child row can have its own connector and a continuing parent line.
// Look ahead once, so the last sibling always ends in an elbow, even
// if there are more descendants or a new chapter below it.
export function tocBranches(entries: Entry[]) {
  let laterSecond = false;
  let laterThird = false;
  const branches: { through: boolean; parent: boolean }[] = [];
  for (let i = entries.length - 1; i >= 0; i--) {
    const { level } = entries[i];
    branches[i] = {
      through: level === 3 ? laterThird : level === 2 && laterSecond,
      parent: level === 3 && laterSecond,
    };
    if (level !== 3) laterSecond = level === 2;
    laterThird = level === 3;
  }
  return branches;
}
