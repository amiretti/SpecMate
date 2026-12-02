// The virtual module of scripts/sections-plugin.mjs (US-20): the composition's variants, in order.
declare module 'virtual:specmate/sections' {
  const sections: ReadonlyArray<readonly [string, (props: { site: import('./lib/site.ts').Site }) => unknown]>;
  export default sections;
}
