/** height of the floor visitors stand on, in metres above the marble court */
export function groundAt(x: number, z: number): number {
  const a = Math.abs(z);
  if (a < 2.6) {
    if (x > -1 && x < 8.9) return 0.6; // the sanctum
    if (x >= 8.9 && x < 15.55) return 0.3; // the passage behind the doors
    if (x >= 15.55 && x < 17.7) return 0.125; // the porch
  }
  // the east stairs climb in two flights, with a landing between, to the plateau the town stands on
  if (x > 56.65) return x < 63.3 ? Math.min(2.5, (x - 56.65) * 0.437) : Math.min(5, 2.5 + (x - 63.3) * 0.468);
  return 0;
}
