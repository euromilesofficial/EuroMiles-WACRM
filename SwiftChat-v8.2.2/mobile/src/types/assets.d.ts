// Static image imports (Metro resolves these to an asset id).
declare module '*.png' {
  const value: number;
  export default value;
}
