// The virtual modules of scripts/sections-plugin.mjs: the composition's variants, in order (US-20); the drawing it
// names, if any, and the heading font of the site (US-27).
declare module 'virtual:specmate/sections' {
  const sections: ReadonlyArray<readonly [string, (props: { site: import('./lib/site.ts').Site }) => unknown]>;
  export default sections;
}
declare module 'virtual:specmate/drawing' {
  const drawing: ((props: Record<string, unknown>) => unknown) | undefined;
  export default drawing;
}
declare module 'virtual:specmate/fonts';
