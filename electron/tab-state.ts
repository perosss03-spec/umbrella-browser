export function hasTabPatchChanged<T extends object>(
  current: T,
  patch: Partial<T>
): boolean {
  const keys = Object.keys(patch) as Array<keyof T>;
  return keys.some((key) => !Object.is(current[key], patch[key]));
}
