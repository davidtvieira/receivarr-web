// Does this Dispatcharr version fit the one the build is made for? `supported` is a series ("0.35.x": any patch of it) or one exact version.
export function supportsVersion(running, supported) {
  if (!running || !supported) return true;   // nothing to compare: no gate
  return supported.endsWith(".x") ? running.startsWith(supported.slice(0, -1)) : running === supported;
}
