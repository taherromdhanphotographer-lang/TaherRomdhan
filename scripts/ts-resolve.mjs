// A resolve hook for Node's module loader: the app's files import each other without an extension (`./content`), as the bundler lets
// them; Node needs the real name (`./content.ts`). With this, a script can load them as they are. Used by scripts/seed.mjs.
export async function resolve(specifier, context, nextResolve) {
  if ((specifier.startsWith("./") || specifier.startsWith("../")) && !/\.[cm]?[jt]sx?$|\.json$/.test(specifier)) {
    try {
      return await nextResolve(`${specifier}.ts`, context);
    } catch {
      // Not a .ts file: let the loader say what is wrong.
    }
  }
  return nextResolve(specifier, context);
}
